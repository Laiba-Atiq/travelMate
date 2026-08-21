const express = require("express");
const router = express.Router();
const { getFeatures } = require("../controllers/featureController");

// Public — the landing page renders before anyone has signed in.
router.get("/features", getFeatures);

module.exports = router;
