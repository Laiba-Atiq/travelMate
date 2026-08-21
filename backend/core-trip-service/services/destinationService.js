const { Op } = require("sequelize");    //Op means Sequelize Operators
const Destination = require("../models/Destination");
const DestinationReview = require("../models/DestinationReview");

// Explore is a destination DISCOVERY LIBRARY, organised country-first:
//
//   Explore
//     ├── Search  (global, across countries AND destinations)
//     └── Countries
//           └── one Country
//                 ├── all its destinations
//                 └── category filters, applied WITHIN that country page
//                       └── Destination -> Destination Detail
//
// Categories are filters, never a level of the hierarchy — there is
// deliberately no "country -> category -> destination" nesting.
//
// Explore does not decide what is geographically near what, build
// itineraries, order destinations or handle multi-country selection. Those
// belong to Plan a Trip and the AI Trip Planner. Explore answers only
// "where could I go?".

function httpError(message, statusCode) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

// categories is a JSON array, so an exact column match won't do — a
// destination tagged ["Mountain Valley","Lake","Desert"] has to match a
// filter of any one of those. JSON_CONTAINS does that in the database
// rather than pulling every row back and filtering in JavaScript.
function categoryCondition(category) {
  return Destination.sequelize.where(
    Destination.sequelize.fn(
      "JSON_CONTAINS",
      Destination.sequelize.col("categories"),
      Destination.sequelize.literal(Destination.sequelize.escape(JSON.stringify(String(category))))
    ),
    1
  );
}

// Flattens the per-destination arrays into the distinct set actually
// present, so a country's filter bar only offers categories that will
// return something. Pakistan shows Desert; Japan doesn't.
function distinctCategories(destinations) {
  const set = new Set();
  for (const d of destinations) {
    for (const c of d.categories || []) set.add(c);
  }
  return [...set].sort();
}

// Browse — optional ?country=, ?category=, and ?search= (matches name).
async function listDestinations({ country, category, search } = {}) {
  const where = {};
  const and = [];

  if (country) where.country = country;
  if (search) where.name = { [Op.like]: `%${search}%` };
  if (category) and.push(categoryCondition(category));
  if (and.length > 0) where[Op.and] = and;

  return Destination.findAll({ where, order: [["name", "ASC"]] });
}

// The Explore landing page: one card per country, with how many
// destinations it holds and a representative photo.
//
// Countries aren't a table of their own — destinations.country is free
// text, so the list is derived from whatever destinations exist and a new
// country needs no migration, just a row that uses it.
//
// MAX(cover_photo) looks odd but earns its place: SQL aggregates skip
// NULLs, so it yields a real photo whenever ANY destination in the country
// has one, and null only if none do. Arbitrary but stable, so a country
// doesn't flicker between images between requests.
async function listCountries() {
  const rows = await Destination.findAll({
    attributes: [
      "country",
      [Destination.sequelize.fn("COUNT", Destination.sequelize.col("id")), "destination_count"],
      [Destination.sequelize.fn("MAX", Destination.sequelize.col("cover_photo")), "cover_photo"],
    ],
    group: ["country"],
    order: [["country", "ASC"]],
    raw: true,
  });

  return rows.map((r) => ({
    country: r.country,
    destination_count: Number(r.destination_count),
    cover_photo: r.cover_photo || null,
  }));
}

// The Country Explorer page, in one request: every destination in the
// country plus the category filters available for it. Returning both
// together is deliberate — the filter bar and the cards belong to the same
// screen, and the bar must reflect this country's destinations, not the
// global category list.
//
// An optional category narrows the cards; `categories` still lists all of
// them, so selecting a filter never empties the bar the user is filtering with.
async function getCountryExplorer(country, { category } = {}) {
  const all = await Destination.findAll({
    where: { country },
    order: [["name", "ASC"]],
  });

  if (all.length === 0) {
    throw httpError(`No destinations found for "${country}".`, 404);
  }

  const destinations = category
    ? all.filter((d) => (d.categories || []).includes(category))
    : all;

  return {
    country,
    destination_count: all.length,
    categories: distinctCategories(all),
    active_category: category || null,
    destinations,
  };
}

// Global search across BOTH countries and destinations, so the user never
// has to pick a country first. Results are typed because they navigate to
// different places: a country match opens that Country Explorer, a
// destination match opens that Destination Detail page.
async function search(query) {
  const q = (query || "").trim();
  if (q.length < 2) {
    throw httpError("Search needs at least 2 characters.", 400);
  }

  const countryRows = await Destination.findAll({
    attributes: [
      "country",
      [Destination.sequelize.fn("COUNT", Destination.sequelize.col("id")), "destination_count"],
      [Destination.sequelize.fn("MAX", Destination.sequelize.col("cover_photo")), "cover_photo"],
    ],
    where: { country: { [Op.like]: `%${q}%` } },
    group: ["country"],
    order: [["country", "ASC"]],
    raw: true,
  });

  const destinations = await Destination.findAll({
    where: { name: { [Op.like]: `%${q}%` } },
    attributes: ["id", "name", "country", "categories", "cover_photo"],
    order: [["name", "ASC"]],
    limit: 25,
  });

  return {
    query: q,
    countries: countryRows.map((r) => ({
      type: "country",
      country: r.country,
      destination_count: Number(r.destination_count),
      cover_photo: r.cover_photo || null,
    })),
    destinations: destinations.map((d) => ({ type: "destination", ...d.toJSON() })),
  };
}

// Destination Detail: everything the page shows — hero image, name,
// country, description, best time to visit, categories, must-do activities
// and user reviews.
async function getDestinationById(id) {
  const destination = await Destination.findByPk(id);
  if (!destination) {
    throw httpError("Destination not found.", 404);
  }

  const reviews = await DestinationReview.findAll({
    where: { destination_id: id },
    order: [["created_at", "DESC"]],
  });

  return { ...destination.toJSON(), reviews };
}

async function createDestination(data) {
  const {
    name,
    country,
    categories,
    description,
    best_time_to_visit,
    must_do_activities,
    cover_photo,
  } = data;

  if (!name || !country) {
    throw httpError("Name and country are required.", 400);
  }
  if (!Array.isArray(categories) || categories.length === 0) {
    throw httpError("At least one category is required, as an array.", 400);
  }

  return Destination.create({
    name,
    country,
    categories,
    description: description || null,
    best_time_to_visit: best_time_to_visit || null,
    must_do_activities: must_do_activities || null,
    cover_photo: cover_photo || null,
  });
}

async function addReview(destinationId, userId, data) {
  const destination = await Destination.findByPk(destinationId);
  if (!destination) {
    throw httpError("Destination not found.", 404);
  }

  const { rating, review, photos } = data;
  if (!rating || rating < 1 || rating > 5) {
    throw httpError("A rating between 1 and 5 is required.", 400);
  }

  return DestinationReview.create({
    destination_id: destinationId,
    user_id: userId,
    rating,
    review: review || null,
    photos: photos || null,
  });
}

module.exports = {
  listDestinations,
  listCountries,
  getCountryExplorer,
  search,
  getDestinationById,
  createDestination,
  addReview,
};
