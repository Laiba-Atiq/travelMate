const express = require("express");
const router = express.Router();
const { authenticate } = require("../middleware/authMiddleware");
const { loginLimiter, registerLimiter, emailLimiter } = require("../middleware/rateLimit");

const {
  register,
  verifyEmail,
  login,
  refreshToken,
  logout,
  resendVerification,
  forgotPassword,
  resetPassword,
  getProfile,
  updateProfile,
} = require("../controllers/authController");

router.post("/register", registerLimiter, register);
router.post("/verify-email", verifyEmail);   //after registering we will send an otp...the user will enter it and then is-verified become true
// Recovery path for an account created but never verified — a failed email
// send, or simply a lost one. Public: the user has no session yet.
router.post("/resend-verification", emailLimiter, resendVerification);
router.post("/login", loginLimiter, login);
router.post("/refresh-token", refreshToken);
router.post("/logout", authenticate, logout);
router.post("/forgot-password", emailLimiter, forgotPassword);
router.post("/reset-password", resetPassword);
router.get("/profile", authenticate, getProfile);
router.patch("/profile", authenticate, updateProfile);

module.exports = router;
