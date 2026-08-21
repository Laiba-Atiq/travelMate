const Email = require("../models/Email");
const { dispatch } = require("./mailerService");

async function sendAndLogEmail({ user_id = null, email_to, subject, body, type }) {
  let status = "sent";
  try {
    await dispatch(email_to, subject, body);
  } catch (err) {
    console.error("[emailService] send failed:", err.message);
    status = "failed";
  }
  await Email.create({ user_id, email_to, subject, type, status });
  return status;
}

module.exports = { sendAndLogEmail };
