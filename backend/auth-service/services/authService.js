const crypto = require("crypto");
const User = require("../models/User");
const { hashPassword, comparePassword } = require("./passwordService");
const {
  generateAccessToken,
  generateRefreshToken,
  verifyRefreshToken,
  REFRESH_TOKEN_EXPIRY,
} = require("./jwtService");
const otpService = require("./otpService");
const { sendWelcomeEmail, sendOtpEmail } = require("./emailService");

function hashToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

function parseExpiryToMs(expiry) {
  const match = /^(\d+)([smhd])$/.exec(expiry || "");
  if (!match) return 7 * 24 * 60 * 60 * 1000; // default: 7 days
  const value = parseInt(match[1], 10);
  const unitMs = { s: 1000, m: 60000, h: 3600000, d: 86400000 };
  return value * unitMs[match[2]];
}

function httpError(message, statusCode) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

// Generates an OTP in-process and asks the Email Service to send it.
async function requestOtp(email, purpose) {
  const code = await otpService.generateOtp(email, purpose);
  await sendOtpEmail(email, code, purpose);
}

async function register({
    first_name,
    middle_name,
    last_name,
    email,
    password,
    phone_number,
    nationality
}) {
  const existing = await User.findOne({ where: { email } });
  if (existing) {
    throw httpError("An account with this email already exists.", 409);
  }

  const password_hash = await hashPassword(password);

  const user = await User.create({
      first_name,
      middle_name: middle_name || null,
      last_name,
      email,
      password: password_hash,
      phone_number: phone_number || null,
      nationality: nationality || null,
  });

  // The account row is already committed by this point, and that is
  // deliberate rather than something to wrap in a transaction.
  //
  // requestOtp writes an otps row AND makes an HTTP call to Email Service. A
  // transaction spanning both would hold database locks open for the whole
  // duration of an external call, and — the real problem — a sent email
  // cannot be rolled back. If the message goes out but the response is lost,
  // rolling back would delete the account while its code sits in the user's
  // inbox.
  //
  // It also wouldn't help the more common failure at all: the email sends
  // perfectly and the user simply loses it. So the state is made RECOVERABLE
  // instead of prevented — resendVerification below re-issues a code for any
  // unverified account, which covers both cases.
  //
  // Failing here used to throw, which left the account created but the
  // request looking like a total failure; every retry then hit "email already
  // exists" with no way to get a code. Reporting it instead lets the caller
  // tell the user their account exists and the code needs resending.
  let emailSent = true;
  try {
    await requestOtp(email, "signup");
  } catch (err) {
    emailSent = false;
  }

  return { user, emailSent };
}

// Re-issues a signup code for an account that exists but hasn't verified.
//
// Fixes two situations that were both dead ends: the Email Service being
// down during registration, and the far more likely case of the user losing
// the email. Neither had any route back — /verify-email consumes a code
// rather than issuing one, and /forgot-password issues a password_reset
// code, which won't verify an account.
//
// Silent about whether the account exists, matching forgotPassword: the
// controller returns the same message either way, so this can't be used to
// discover which emails are registered. Resend abuse is already bounded by
// generateOtp's own per-window limit.
async function resendVerification(email) {
  const user = await User.findOne({ where: { email } });
  if (!user) return;
  // Already verified: nothing to send, and issuing a signup code for a live
  // account would be a needless thing to leave lying around.
  if (user.is_verified) return;

  await requestOtp(email, "signup");
}

async function verifyEmail({ email, otp_code }) {
  const user = await User.findOne({ where: { email } });
  if (!user) {
    throw httpError("No account found for this email.", 404);
  }

  const isValid = await otpService.verifyOtp(email, otp_code, "signup");
  if (!isValid) {
    throw httpError("Invalid or expired verification code.", 400);
  }

  user.is_verified = true;
  await user.save();

  await sendWelcomeEmail(user);

  return user;
}

async function login({ email, password }) {
  const user = await User.findOne({ where: { email } });
  if (!user) {
    throw httpError("Invalid email or password.", 401);
  }

  const passwordMatches = await comparePassword(password, user.password);
  if (!passwordMatches) {
    throw httpError("Invalid email or password.", 401);
  }

  if (!user.is_verified) {
    throw httpError("Please verify your email before logging in.", 403);
  }

  const accessToken = generateAccessToken(user);
  const refreshToken = generateRefreshToken(user);

  // Logging in issues a new refresh token and overwrites the stored hash, so only the most recently issued refresh token works (single active session per user)
  user.refresh_token_hash = hashToken(refreshToken);
  user.refresh_token_expires_at = new Date(Date.now() + parseExpiryToMs(REFRESH_TOKEN_EXPIRY));
  await user.save();

  return { user, accessToken, refreshToken };
}

async function refreshAccessToken(oldRefreshToken) {
  let payload;
  try {
    payload = verifyRefreshToken(oldRefreshToken);
  } catch (err) {
    throw httpError("Invalid or expired refresh token.", 401);
  }

  const user = await User.findByPk(payload.id);
  if (!user || !user.refresh_token_hash) {
    throw httpError("Refresh token is no longer valid.", 401);
  }

  if (user.refresh_token_expires_at && new Date(user.refresh_token_expires_at) < new Date()) {
    throw httpError("Refresh token has expired.", 401);
  }

  if (hashToken(oldRefreshToken) !== user.refresh_token_hash) {
    throw httpError("Refresh token is no longer valid.", 401);
  }

  const accessToken = generateAccessToken(user);
  return { user, accessToken };
}

async function logout(userId) {
  const user = await User.findByPk(userId);
  if (!user) return;
  user.refresh_token_hash = null;
  user.refresh_token_expires_at = null;
  await user.save();
}

async function forgotPassword(email) {
  const user = await User.findOne({ where: { email } });
  // Deliberately silent if no account exists — the controller always
  // returns the same generic message either way.
  if (!user) return;

  await requestOtp(email, "password_reset");
}

async function resetPassword({ email, otp_code, newPassword }) {
  const user = await User.findOne({ where: { email } });
  if (!user) {
    throw httpError("Invalid or expired reset code.", 400);
  }

  const isValid = await otpService.verifyOtp(email, otp_code, "password_reset");
  if (!isValid) {
    throw httpError("Invalid or expired reset code.", 400);
  }

  user.password = await hashPassword(newPassword);
  // Force re-login everywhere after a password reset.
  user.refresh_token_hash = null;
  user.refresh_token_expires_at = null;
  await user.save();
}

module.exports = {
  register,
  resendVerification,
  verifyEmail,
  login,
  refreshAccessToken,
  logout,
  forgotPassword,
  resetPassword,
};
