const destinationService = require("../services/destinationService");
const { success, error } = require("../utils/apiResonse");

// GET /destinations?country=&category=&search=
// Flat filtered list. The Explore UI mostly uses the country/search
// endpoints below; this stays for direct queries.
const getDestinations = async (req, res) => {
  try {
    const destinations = await destinationService.listDestinations({
      country: req.query.country,
      category: req.query.category,
      search: req.query.search,
    });
    return success(res, 200, "Destinations fetched.", destinations);
  } catch (err) {
    return error(res, err.statusCode || 500, err.message || "Could not fetch destinations.");
  }
};

// GET /destinations/countries — the Explore landing page: one card per
// country with a destination count and a representative photo.
const getCountries = async (req, res) => {
  try {
    const countries = await destinationService.listCountries();
    return success(res, 200, "Countries fetched.", countries);
  } catch (err) {
    return error(res, err.statusCode || 500, err.message || "Could not fetch countries.");
  }
};

// GET /destinations/countries/:country?category=
// The Country Explorer page: that country's destinations plus the category
// filters available for it, in one request.
const getCountryExplorer = async (req, res) => {
  try {
    const result = await destinationService.getCountryExplorer(req.params.country, {
      category: req.query.category,
    });
    return success(res, 200, "Country explorer fetched.", result);
  } catch (err) {
    return error(res, err.statusCode || 500, err.message || "Could not fetch country explorer.");
  }
};

// GET /destinations/search?q=
// Global search — no country needs to be chosen first. Results are typed so
// the UI knows where to go: a country match opens that Country Explorer, a
// destination match opens that Destination Detail page.
const searchDestinations = async (req, res) => {
  try {
    const results = await destinationService.search(req.query.q);
    return success(res, 200, "Search results fetched.", results);
  } catch (err) {
    return error(res, err.statusCode || 500, err.message || "Could not search.");
  }
};

// GET /destinations/:id — Destination Detail.
const getDestinationById = async (req, res) => {
  try {
    const destination = await destinationService.getDestinationById(req.params.id);
    return success(res, 200, "Destination fetched.", destination);
  } catch (err) {
    return error(res, err.statusCode || 500, err.message || "Could not fetch destination.");
  }
};

const createDestination = async (req, res) => {
  try {
    const destination = await destinationService.createDestination(req.body);
    return success(res, 201, "Destination created.", destination);
  } catch (err) {
    return error(res, err.statusCode || 500, err.message || "Could not create destination.");
  }
};

const addReview = async (req, res) => {
  try {
    const review = await destinationService.addReview(req.params.id, req.user.id, req.body);
    return success(res, 201, "Review added.", review);
  } catch (err) {
    return error(res, err.statusCode || 500, err.message || "Could not add review.");
  }
};

module.exports = {
  getDestinations,
  getCountries,
  getCountryExplorer,
  searchDestinations,
  getDestinationById,
  createDestination,
  addReview,
};
