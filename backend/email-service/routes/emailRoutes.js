const express = require("express");
const router = express.Router();
const { verifyInternalKey } = require("../middleware/verifyInternalKey");
const { internalSendEmail } = require("../controllers/emailController");

// Internal-only — called by other services, never by a browser.
router.post("/internal/send-email", verifyInternalKey, internalSendEmail);

module.exports = router;
