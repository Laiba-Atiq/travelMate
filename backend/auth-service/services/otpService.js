const crypto = require("crypto");
const { Op } = require("sequelize");
const Otp = require("../models/Otp");

const OTP_LENGTH = 6;
const OTP_EXPIRY_MINUTES = Number(process.env.OTP_EXPIRY_MINUTES) || 10;
const OTP_RESEND_WINDOW_MINUTES = Number(process.env.OTP_RESEND_WINDOW_MINUTES) || 15;  //Only resend requests made within this 15-minute period count toward the resend limit
const OTP_MAX_RESENDS_PER_WINDOW = Number(process.env.OTP_MAX_RESENDS_PER_WINDOW) || 3;  //Since the limit is 3, the fourth resend request within the 15-minute window is rejected
const OTP_MAX_ATTEMPTS = Number(process.env.OTP_MAX_ATTEMPTS) || 5;  //Limits how many incorrect OTP entries a user can make.

//an otp will expire in 10 minutes but after that 15 minutes if you already have sent 3 times, 
// you will be able to send the new otp after 15 minutes but if after those 10 minutes you haven't 
// hit the resend limit then you can immediately send a new otp

function hashCode(code) {
  return crypto
  .createHash("sha256")  //sha256 is an algorithmfor hashing
  .update(code)
  .digest("hex");   //Finishes the hashing process and returns the hash in hexadecimal (readable string) format.
}

function generateCode() {
  const max = 10 ** OTP_LENGTH;   //1000000
  return crypto 
  .randomInt(0, max)
  .toString()
  .padStart(OTP_LENGTH, "0");
}

function httpError(message, statusCode) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

// Generates a new OTP for (email, purpose), enforcing the resend rate limit.
// Returns the PLAIN code so the caller can email it — only the hash is stored.
async function generateOtp(email, purpose) {
  const windowStart = new Date(Date.now() - OTP_RESEND_WINDOW_MINUTES * 60 * 1000);   //date.now returns the current time in milliseconds.

  const recentCount = await Otp.count({
    where: {
      email,
      created_at: { [Op.gt]: windowStart },   //Find rows where created_at is greater than (>) windowStart.
    },
  });

  if (recentCount >= OTP_MAX_RESENDS_PER_WINDOW) {
    throw httpError(
      `Too many verification codes requested. Please wait a few minutes and try again.`,
      429
    );
  }

  const code = generateCode();

  await Otp.create({
    email,
    otp_code: hashCode(code),
    purpose,
    expires_at: new Date(Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000),
  });

  return code;
}

// Verifies a submitted code against the most recent unused OTP for (email, purpose). 
async function verifyOtp(email, submittedCode, purpose) {
  const otpRow = await Otp.findOne({
    where: { email, purpose, is_used: false },
    order: [["created_at", "DESC"]],
  });

  if (!otpRow) return false;

  if (new Date(otpRow.expires_at) < new Date()) {
    otpRow.is_expired = true;
    await otpRow.save();   //updates the database
    return false;
  }

  if (otpRow.attempt_count >= OTP_MAX_ATTEMPTS) {
    return false;
  }

  const matches = hashCode(submittedCode) === otpRow.otp_code;

  if (!matches) {
    otpRow.attempt_count += 1;
    await otpRow.save();
    return false;
  }

  otpRow.is_used = true;
  await otpRow.save();
  return true;
}

module.exports = { generateOtp, verifyOtp };
