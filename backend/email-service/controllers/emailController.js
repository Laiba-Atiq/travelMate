const emailService = require("../services/emailService");

// type must be one of: otp | welcome | password_reset
const internalSendEmail = async (req, res) => {
  const { user_id, email_to, subject, body, type } = req.body;

  if (!email_to || !subject || !body || !type) {
    return res.status(400).json({
      success: false,
      message: "email_to, subject, body, and type are required.",
    });
  }

  const validTypes = ["otp", "welcome", "password_reset"];
  if (!validTypes.includes(type)) {
    return res.status(400).json({
      success: false,
      message: `type must be one of: ${validTypes.join(", ")}`,
    });
  }

  try {
    const status = await emailService.sendAndLogEmail({ user_id, email_to, subject, body, type });
    return res.status(200).json({ success: status === "sent", status });
  } catch (err) {
    return res.status(500).json({ success: false, message: "Could not send email." });
  }
};

module.exports = { internalSendEmail };
