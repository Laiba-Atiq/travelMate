const express = require("express");
const router = express.Router();
const { getFaqs } = require("../controllers/faqController");

// Public — the landing page renders before anyone has signed in.
router.get("/faqs", getFaqs);

module.exports = router;
