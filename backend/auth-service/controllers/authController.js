const authService = require("../services/authService");
const userService = require("../services/userService");
const {
  validateRegisterInput,
  validateLoginInput,
  validateProfileInput,
  isStrongPassword,
} = require("../utils/validators");
const { success, error } = require("../utils/apiResonse");

const register = async (req, res) => {
  const {
      first_name,
      middle_name,
      last_name,
      email,
      password,
      phone_number,
      nationality
  } = req.body;

  const validationErrors = validateRegisterInput({
    first_name,
    middle_name,
    last_name,
    email,
    password
});
  if (validationErrors.length > 0) {
    return error(res, 400, "Validation failed.", validationErrors);
  }

  try {
    const { emailSent } = await authService.register({
      first_name,
      middle_name,
      last_name,
      email,
      password,
      phone_number,
      nationality
  });
    // The account exists either way. Saying so plainly when the code didn't
    // go out is what stops the old dead end, where a failed send produced a
    // 500 that looked like nothing had happened, and every retry then hit
    // "email already exists" with no way to get a code.
    return success(
      res,
      201,
      emailSent
        ? "Account created. Check your email for a verification code."
        : "Account created, but we couldn't send your verification code. Use 'Resend code' to try again.",
      { email_sent: emailSent }
    );
  } catch (err) {
    return error(res, err.statusCode || 500, err.message || "Registration failed.");
  }
};

// Re-sends a signup code for an account that exists but isn't verified.
// Always the same response, whether or not that account exists, so this
// can't be used to find out which emails are registered.
const resendVerification = async (req, res) => {
  const { email } = req.body;
  if (!email) {
    return error(res, 400, "Validation failed.", ["Email is required."]);
  }

  try {
    await authService.resendVerification(email);
    return success(res, 200, "If that account exists and isn't verified yet, a new code is on its way.");
  } catch (err) {
    return error(res, err.statusCode || 500, err.message || "Could not resend the code.");
  }
};

const verifyEmail = async (req, res) => {
  const { email, otp_code } = req.body;
  if (!email || !otp_code) {
    return error(res, 400, "Email and verification code are required.");
  }

  try {
    await authService.verifyEmail({ email, otp_code });
    return success(res, 200, "Email verified successfully. You can now log in.");
  } catch (err) {
    return error(res, err.statusCode || 500, err.message || "Verification failed.");
  }
};

const login = async (req, res) => {
  const { email, password } = req.body;

  const validationErrors = validateLoginInput({ email, password });
  if (validationErrors.length > 0) {
    return error(res, 400, "Validation failed.", validationErrors);
  }

  try {
    const { user, accessToken, refreshToken } = await authService.login({ email, password });
    return success(res, 200, "Login successful.", {
      accessToken,
      refreshToken,
      user: {
        id: user.id,
        first_name: user.first_name,
        middle_name: user.middle_name,
        last_name: user.last_name,
        email: user.email,
        role: user.role,
      },
    });
  } catch (err) {
    return error(res, err.statusCode || 500, err.message || "Login failed.");
  }
};

const refreshToken = async (req, res) => {
  const { refreshToken: token } = req.body;
  if (!token) {
    return error(res, 400, "Refresh token is required.");
  }

  try {
    const { accessToken } = await authService.refreshAccessToken(token);
    return success(res, 200, "Token refreshed.", { accessToken });
  } catch (err) {
    return error(res, err.statusCode || 500, err.message || "Could not refresh token.");
  }
};

// Requires authenticate middleware — needs req.user.id
const logout = async (req, res) => {
  try {
    await authService.logout(req.user.id);
    return success(res, 200, "Logged out successfully.");
  } catch (err) {
    return error(res, 500, "Logout failed.");
  }
};

const forgotPassword = async (req, res) => {
  const { email } = req.body;
  if (!email) {
    return error(res, 400, "Email is required.");
  }

  try {
    await authService.forgotPassword(email);
  } catch (err) {
    // Swallowed on purpose — see the generic response below.
  }

  // Same message whether or not the account exists, so this endpoint
  // can't be used to check which emails are registered.
  return success(res, 200, "If an account exists for this email, a reset code has been sent.");
};

const resetPassword = async (req, res) => {
  const { email, otp_code, newPassword } = req.body;
  if (!email || !otp_code || !newPassword) {
    return error(res, 400, "Email, code, and new password are required.");
  }
  // Registration enforces this policy; resetting did not, so the rule could
  // be walked around entirely by signing up with a strong password and then
  // resetting to a weak one. Same check, same wording, both doors.
  if (!isStrongPassword(newPassword)) {
    return error(res, 400, "Validation failed.", [
      "Password must be at least 8 characters long and include an uppercase letter, a lowercase letter, a number, and a special character.",
    ]);
  }

  try {
    await authService.resetPassword({ email, otp_code, newPassword });
    return success(res, 200, "Password reset successfully. Please log in again.");
  } catch (err) {
    return error(res, err.statusCode || 500, err.message || "Password reset failed.");
  }
};

// Requires authenticate middleware — needs req.user.id
const getProfile = async (req, res) => {
  try {
    const user = await userService.getProfile(req.user.id);
    if (!user) {
      return error(res, 404, "User not found.");
    }
    return success(res, 200, "Profile fetched.", user);
  } catch (err) {
    return error(res, 500, "Could not fetch profile.");
  }
};

// PATCH /profile — requires authenticate. Edits only ever apply to the
// caller's OWN row: the id comes from the verified token, never from the
// body, so there is no id to tamper with.
const updateProfile = async (req, res) => {
  const validationErrors = validateProfileInput(req.body || {});
  if (validationErrors.length > 0) {
    return error(res, 400, "Validation failed.", validationErrors);
  }

  try {
    const user = await userService.updateProfile(req.user.id, req.body || {});
    if (!user) {
      return error(res, 404, "User not found.");
    }
    return success(res, 200, "Profile updated.", user);
  } catch (err) {
    return error(res, err.statusCode || 500, err.message || "Could not update profile.");
  }
};

module.exports = {
  register,
  resendVerification,
  verifyEmail,
  login,
  refreshToken,
  logout,
  forgotPassword,
  resetPassword,
  getProfile,
  updateProfile,
};
