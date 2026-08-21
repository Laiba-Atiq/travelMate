const express = require("express");
const router = express.Router();
const { authenticate } = require("../middleware/authenticate");
const { requireAdmin } = require("../middleware/requireAdmin");
const {
  getDestinations,
  getCountries,
  getCountryExplorer,
  searchDestinations,
  getDestinationById,
  createDestination,
  addReview,
} = require("../controllers/destinationController");

// Browsing is public — no login needed to explore destinations.
router.get("/destinations", getDestinations);

// Explore hierarchy: Countries -> one Country -> its destinations, with
// categories as filters inside the country page rather than a nested level.
//
// These MUST stay above /destinations/:id — Express matches top-down, so
// the :id route would otherwise swallow "countries" and "search" and try to
// look up a destination with that literal id.
router.get("/destinations/countries", getCountries);
router.get("/destinations/countries/:country", getCountryExplorer);   // ?category=
router.get("/destinations/search", searchDestinations);               // ?q= (countries + destinations)

router.get("/destinations/:id", getDestinationById);

// Admin-only — seeding reference data isn't a regular-user action
router.post("/destinations", authenticate, requireAdmin, createDestination);

// Reviews need a logged-in user, but not admin
router.post("/destinations/:id/reviews", authenticate, addReview);

module.exports = router;
