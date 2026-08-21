// Auth no longer sends email itself — that's the Email Service's job now.
// This file just calls out to it. Auth doesn't own the emails table
// anymore either, so nothing here touches the database.

const EMAIL_SERVICE_URL = process.env.EMAIL_SERVICE_URL;

// ASSUMED contract — confirm against the actual Email Service once it's built: POST {EMAIL_SERVICE_URL}/internal/send-email

async function requestEmailSend({ user_id = null, email_to, subject, body, type }) {
  const response = await fetch(`${EMAIL_SERVICE_URL}/internal/send-email`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-internal-key": process.env.INTERNAL_API_KEY,
    },
    body: JSON.stringify({ user_id, email_to, subject, body, type }),
  });

  if (!response.ok) {
    throw new Error("Email Service could not send the email.");
  }

  return response.json().catch(() => ({}));
}

async function sendWelcomeEmail(user) {
  return requestEmailSend({
    user_id: user.id,
    email_to: user.email,
    subject: "Welcome to TravelMate!",
    body: `Hi ${user.first_name}, welcome to TravelMate! Your account is now verified and ready to go.`,
    type: "welcome",
  });
}

async function sendOtpEmail(email, code, purpose) {
  const subjectByPurpose = {
    signup: "Verify your TravelMate account",
    login: "Your TravelMate login code",
    password_reset: "Reset your TravelMate password",
  };

  return requestEmailSend({
    email_to: email,
    subject: subjectByPurpose[purpose] || "Your TravelMate verification code",
    body: `Your verification code is ${code}. It expires in ${process.env.OTP_EXPIRY_MINUTES || 10} minutes.`,
    type: "otp",
  });
}

module.exports = { sendWelcomeEmail, sendOtpEmail };
