const express = require("express");
const router = express.Router();
const { authenticate } = require("../middleware/authenticate");
const { createTrip, updateTrip, getPlannerOptions, getTrips, getTripById, generateItinerary, updateItinerary, finalizePlan, completeTrip } = require("../controllers/tripController");

router.post("/trips", authenticate, createTrip);
router.get("/trips", authenticate, getTrips);

// Chip vocabularies for the Plan a Trip wizard. Above /trips/:id so the
// :id route doesn't swallow "planner-options".
router.get("/trips/planner-options", authenticate, getPlannerOptions);

router.get("/trips/:id", authenticate, getTripById);
router.patch("/trips/:id", authenticate, updateTrip);   // wizard saves + "Add another destination"
router.post("/trips/:id/generate-itinerary", authenticate, generateItinerary);
router.patch("/trips/:id/itinerary", authenticate, updateItinerary);   // Page 8 review & edit — day text only
router.post("/trips/:id/finalize-plan", authenticate, finalizePlan);
router.post("/trips/:id/complete", authenticate, completeTrip);

module.exports = router;
