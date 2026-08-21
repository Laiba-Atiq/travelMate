const tripService = require("../services/tripService");
const { success, error } = require("../utils/apiResonse");

const createTrip = async (req, res) => {
  try {
    const trip = await tripService.createTrip(req.user.id, req.body);
    return success(res, 201, "Trip created.", trip);
  } catch (err) {
    return error(res, err.statusCode || 500, err.message || "Could not create trip.");
  }
};

// GET /trips              -> all of this user's trips
// GET /trips?category=X   -> X = draft | upcoming | ongoing | completed
const getTrips = async (req, res) => {
  try {
    const trips = await tripService.listTrips(req.user.id, req.query.category);
    return success(res, 200, "Trips fetched.", trips);
  } catch (err) {
    return error(res, err.statusCode || 500, err.message || "Could not fetch trips.");
  }
};

const getTripById = async (req, res) => {
  try {
    const trip = await tripService.getTripById(req.user.id, req.params.id);
    return success(res, 200, "Trip fetched.", trip);
  } catch (err) {
    return error(res, err.statusCode || 500, err.message || "Could not fetch trip.");
  }
};

const generateItinerary = async (req, res) => {
  try {
    const trip = await tripService.generateItinerary(req.user.id, req.params.id, req.body);
    return success(res, 200, "Itinerary generated.", trip);
  } catch (err) {
    return error(res, err.statusCode || 500, err.message || "Could not generate itinerary.");
  }
};

// PATCH /trips/:id/itinerary — Page 8's "review & edit" step. Hand edits to
// day text only; see tripService.updateItineraryText for exactly what's
// editable and why.
const updateItinerary = async (req, res) => {
  try {
    const trip = await tripService.updateItineraryText(req.user.id, req.params.id, req.body);
    return success(res, 200, "Itinerary updated.", trip);
  } catch (err) {
    return error(res, err.statusCode || 500, err.message || "Could not update itinerary.");
  }
};

// PATCH /trips/:id — creator edits a trip that hasn't started yet. Powers
// the multi-step Plan a Trip wizard (each step saves into the draft) and
// "Add another destination". Only a whitelist of fields is editable; see
// tripService.EDITABLE_FIELDS.
const updateTrip = async (req, res) => {
  try {
    const trip = await tripService.updateTrip(req.user.id, req.params.id, req.body);
    return success(res, 200, "Trip updated.", trip);
  } catch (err) {
    return error(res, err.statusCode || 500, err.message || "Could not update trip.");
  }
};

// GET /trips/planner-options — the selectable chips the Plan a Trip wizard
// renders (interests, accommodation, age groups). Served from the backend
// so the UI can't offer a value the API would reject.
const getPlannerOptions = async (req, res) => {
  return success(res, 200, "Planner options fetched.", {
    interests: tripService.INTERESTS,
    accommodation_preference: tripService.ACCOMMODATION,
    age_groups: tripService.AGE_GROUPS,
  });
};

// POST /trips/:id/finalize-plan — draft becomes planned.
const finalizePlan = async (req, res) => {
  try {
    const trip = await tripService.finalizePlan(req.user.id, req.params.id);
    return success(res, 200, "Trip finalized.", trip);
  } catch (err) {
    return error(res, err.statusCode || 500, err.message || "Could not finalize trip.");
  }
};

// POST /trips/:id/complete — creator concludes the trip.
const completeTrip = async (req, res) => {
  try {
    const trip = await tripService.completeTrip(req.user.id, req.params.id);
    return success(res, 200, "Trip completed.", trip);
  } catch (err) {
    return error(res, err.statusCode || 500, err.message || "Could not complete trip.");
  }
};

module.exports = {
  createTrip,
  updateTrip,
  getPlannerOptions,
  getTrips,
  getTripById,
  generateItinerary,
  updateItinerary,
  finalizePlan,
  completeTrip,
};
