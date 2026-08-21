const { Op } = require("sequelize");
const Trip = require("../models/Trip");
const Destination = require("../models/Destination");
const aiService = require("./aiService");

// The frontend talks about: "Upcoming/Ongoing/Draft/Completed" 
const CATEGORY_TO_STATUS = {
  draft: "draft",
  upcoming: "planned",
  ongoing: "ongoing",
  completed: "completed",
};

// Selectable-chip vocabularies for the Plan a Trip wizard. Validated
// server-side so the AI receives a consistent vocabulary instead of free
// text — "foodie", "Food", "culinary" and "eating" would otherwise all mean
// the same thing and none of them could be reasoned about. All are plain
// arrays rather than ENUMs, so adding a chip is a one-line change with no
// migration.
const INTERESTS = [
  "nature", "adventure", "culture", "history", "food", "shopping",
  "nightlife", "relaxation", "photography", "wildlife", "beaches", "spiritual",
];
const ACCOMMODATION = [
  "hotel", "hostel", "resort", "guesthouse", "apartment", "camping", "homestay",
];
const AGE_GROUPS = ["infants", "children", "teenagers", "adults", "seniors"];

// Section 5 of the planner. Every key optional; anything not listed is
// dropped rather than stored, so the shape stays predictable for the AI.
const REQUIREMENT_KEYS = ["dietary", "accessibility", "mobility", "avoid", "other", "notes"];

function httpError(message, statusCode) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

// Validates a chip array against its vocabulary. Returns null for
// absent/empty so an untouched wizard step stores NULL rather than [].
function cleanChips(value, allowed, label) {
  if (value === undefined || value === null) return null;
  if (!Array.isArray(value)) {
    throw httpError(`${label} must be an array.`, 400);
  }
  const unknown = value.filter((v) => !allowed.includes(v));
  if (unknown.length > 0) {
    throw httpError(`Unknown ${label}: ${unknown.join(", ")}. Allowed: ${allowed.join(", ")}`, 400);
  }
  const unique = [...new Set(value)];
  return unique.length > 0 ? unique : null;
}

function cleanRequirements(value) {
  if (value === undefined || value === null) return null;
  if (typeof value !== "object" || Array.isArray(value)) {
    throw httpError("special_requirements must be an object.", 400);
  }
  const out = {};
  for (const key of REQUIREMENT_KEYS) {
    const v = value[key];
    if (typeof v === "string" && v.trim()) out[key] = v.trim();
  }
  return Object.keys(out).length > 0 ? out : null;
}

// Shared by create and update so both paths enforce the same rules.
function validatePlannerFields(data) {
  const out = {};

  if ("interests" in data) out.interests = cleanChips(data.interests, INTERESTS, "interests");
  if ("accommodation_preference" in data)
    out.accommodation_preference = cleanChips(data.accommodation_preference, ACCOMMODATION, "accommodation preference");
  if ("age_groups" in data) out.age_groups = cleanChips(data.age_groups, AGE_GROUPS, "age groups");
  if ("special_requirements" in data) out.special_requirements = cleanRequirements(data.special_requirements);

  if ("traveler_count" in data && data.traveler_count != null) {
    const n = Number(data.traveler_count);
    if (!Number.isInteger(n) || n < 1) {
      throw httpError("traveler_count must be a whole number of 1 or more.", 400);
    }
    out.traveler_count = n;
  }

  if ("currency" in data && data.currency != null) {
    const c = String(data.currency).toUpperCase();
    if (!/^[A-Z]{3}$/.test(c)) {
      throw httpError("currency must be a 3-letter ISO code, e.g. PKR.", 400);
    }
    out.currency = c;
  }

  if (data.budget_min != null && data.budget_max != null && Number(data.budget_max) < Number(data.budget_min)) {
    throw httpError("budget_max cannot be less than budget_min.", 400);
  }
  if (data.start_date && data.end_date && data.end_date < data.start_date) {
    throw httpError("end_date cannot be before start_date.", 400);
  }

  return out;
}

async function createTrip(userId, data) {
  const {
    title,
    destinations,
    country,
    origin_city,
    destination_mode,
    trip_type,
    start_date,
    end_date,
    budget_min,
    budget_max,
  } = data;

  const mode = destination_mode === "ai_selected" ? "ai_selected" : "manual";

  // A draft may be created EMPTY — step 1 of the Plan a Trip wizard is just
  // "Solo or Group", and destinations aren't picked until step 2. Requiring
  // them here would mean the first step couldn't persist anything, so a
  // refresh or closed tab would lose it.
  //
  // The requirement isn't dropped, only moved to where it actually matters:
  // generateItinerary and finalizePlan both refuse a manual trip with no
  // destinations. See requireDestinations below.
  const planner = validatePlannerFields(data);

  const trip = await Trip.create({
    user_id: userId,
    title: title || null,
    destinations: destinations && destinations.length > 0 ? destinations : null,
    country: country || null,
    origin_city: origin_city || null,
    destination_mode: mode,
    trip_type: trip_type || "solo",
    start_date: start_date || null,
    end_date: end_date || null,
    budget_min: budget_min ?? null,
    budget_max: budget_max ?? null,
    ...planner,
    status: "draft",
  });

  return trip;
}

// Where the traveller sets off from. Mandatory to FINISH a trip, not to
// start one — the wizard creates the draft from step 1 with only a
// trip_type, so a NOT NULL column would make a trip impossible to create at
// all. Enforced at the three gates where it actually matters instead, the
// same way destinations and the itinerary are.
//
// Deliberately a PLACE, not a city. Someone in Johar Town touring Lahore's
// inner city has a real journey to plan, and collapsing that to "Lahore →
// Lahore" tells the planner nothing. The column is still named origin_city
// for historical reasons; the concept isn't, and the UI asks accordingly.
function requireOrigin(trip, action) {
  if (!trip.origin_city || !String(trip.origin_city).trim()) {
    throw httpError(`Say where you're setting off from before ${action}.`, 400);
  }
}

// Drafts are allowed to be incomplete, so the destination requirement is
// enforced at the gates that actually need one: generating an itinerary
// and finalizing the plan. An ai_selected trip is exempt — having no
// destinations yet is the whole point of that mode, and the AI fills them
// in during generation.
function requireDestinations(trip, action) {
  const has = Array.isArray(trip.destinations) && trip.destinations.length > 0;
  if (trip.destination_mode === "manual" && !has) {
    throw httpError(
      `Add at least one destination before ${action}, or switch destination_mode to 'ai_selected'.`,
      400
    );
  }
}

// Mirrors requireDestinations: finalizing a trip with no plan
// behind it would let "planned" mean nothing. generateItinerary no longer
// flips status itself (see below), so this is the only gate left standing
// between a bare draft and a trip that claims to be ready.
function requireItinerary(trip, action) {
  if (!trip.itinerary_json) {
    throw httpError(`Generate an itinerary before ${action}.`, 400);
  }
}

// Page 8's activity picks — a destination's must_do_activities the traveller
// ticked, PLUS anything they typed in by hand. Both arrive as plain strings
// in the same array; once picked, the AI doesn't care which source a given
// activity came from. Capped and length-limited only to keep the prompt
// bounded, not to second-guess what's a "real" activity.
const MAX_SELECTED_ACTIVITIES = 40;
function cleanSelectedActivities(value) {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) {
    throw httpError("selected_activities must be an array of strings.", 400);
  }
  const cleaned = value.filter((v) => typeof v === "string" && v.trim()).map((v) => v.trim().slice(0, 120));
  const unique = [...new Set(cleaned)];
  if (unique.length > MAX_SELECTED_ACTIVITIES) {
    throw httpError(`Too many selected activities — at most ${MAX_SELECTED_ACTIVITIES}.`, 400);
  }
  return unique;
}

// Fields the creator may edit after the trip exists. Deliberately a
// whitelist: status, user_id, itinerary_json and created_at are owned by
// their own flows (finalize/complete, the AI) and letting a client set
// them directly would let a user finalize without validation.
const EDITABLE_FIELDS = [
  "title", "destinations", "country", "origin_city", "destination_mode", "trip_type",
  "start_date", "end_date", "budget_min", "budget_max", "currency",
  "traveler_count", "age_groups",
  "interests", "accommodation_preference",
  "special_requirements",
];

// The Plan a Trip wizard is multi-step, so a trip is created as a draft at
// step 1 and filled in as the user progresses — that only works if it can
// be edited afterwards. Also covers "Add another destination", which
// appends to the destinations array.
//
// Editing stops once a trip is ongoing or completed: the itinerary has by
// then been generated against the dates and budget the trip was planned
// around.
async function updateTrip(userId, tripId, data) {
  const trip = await getOwnedTrip(userId, tripId);

  if (trip.status === "ongoing" || trip.status === "completed") {
    throw httpError(`A trip that is already ${trip.status} can no longer be edited.`, 400);
  }

  const rejected = Object.keys(data).filter((k) => !EDITABLE_FIELDS.includes(k));
  if (rejected.length > 0) {
    throw httpError(`These fields can't be edited directly: ${rejected.join(", ")}`, 400);
  }

  // Validate against the MERGED result, not just the incoming patch —
  // otherwise sending only budget_max could slip past the min/max check by
  // comparing against nothing.
  const merged = { ...trip.get(), ...data };
  const planner = validatePlannerFields(merged);

  // Deliberately no destination requirement here either — a wizard step can
  // save travellers or budget before destinations have been chosen. The
  // check lives at generateItinerary and finalizePlan instead.

  for (const key of EDITABLE_FIELDS) {
    if (key in data) trip[key] = data[key];
  }
  // Re-apply the cleaned versions so chips are de-duplicated and empty
  // arrays become NULL rather than being stored as [].
  Object.assign(trip, planner);

  await trip.save();
  return trip;
}

// Trips don't store their own cover photo — trips.destinations is free
// text, not FK-linked to the destinations catalog (a user can type places
// the catalog doesn't carry at all), so there's no column to hang a photo
// off. Instead this resolves one at READ time, in two tiers, and only ever
// hands back a PATH — same as destinations.cover_photo, the frontend still
// has to check the file exists on disk (coverPhoto.js) before trusting it,
// since most catalog rows have no photo saved yet either.
//
//   1. Exact match (case-insensitive) on the trip's FIRST destination
//      against a catalog row's name. This is the common case: Plan a
//      Trip's "Add to Trip" from Explore writes the catalog's exact name
//      into trips.destinations. If the name IS recognised but that
//      specific destination has no photo saved, this returns null rather
//      than falling through to tier 2 — substituting some OTHER Pakistan
//      destination's photo for a known place would be misleading, not
//      helpful.
//   2. Only when the name isn't recognised at all: any catalog destination
//      in the trip's `country` — covers a typo, an absorbed name ("Naran"
//      folded into "Kaghan Valley"), or a country picked before AI
//      selection has run. Arbitrary-but-stable (first non-null found),
//      same trick destinationService.listCountries() uses for its country
//      cards.
//   3. Otherwise null. A country the catalog doesn't carry at all (someone
//      typed "Paris") resolves the same way as a country it DOES carry but
//      has no photos saved yet — nothing to show, and the frontend's
//      placeholder handles both identically.
//
// Pulls the whole catalog (50 rows today) rather than a targeted
// WHERE/JOIN keyed off free-typed, arbitrarily-cased trip data — simpler
// and, at this size, cheaper than building a case-insensitive query.
async function attachCoverPhotos(trips) {
  if (trips.length === 0) return trips;

  const catalog = await Destination.findAll({
    attributes: ["name", "cover_photo"],
    raw: true,
  });

  const coverByName = {};
  for (const d of catalog) {
    const nameKey = d.name.toLowerCase();
    if (!(nameKey in coverByName)) coverByName[nameKey] = d.cover_photo;
  }

  return trips.map((trip) => {
    const plain = trip.toJSON ? trip.toJSON() : trip;
    const firstDestination = (plain.destinations || [])[0];
    const nameKey = firstDestination && firstDestination.toLowerCase();
    // Exact destination match only — no country-level fallback. That
    // fallback used to show a DIFFERENT destination's real photo (e.g. any
    // photographed place in "Pakistan") as a stand-in for one that has no
    // photo of its own, which reads as if that's genuinely a picture of
    // the trip's destination. It isn't, so it doesn't get to stand in for
    // one — null here means the frontend's own substitute placeholder
    // shows instead (CoverFrame), never someone else's real destination.
    const cover = (nameKey && coverByName[nameKey]) || null;

    return { ...plain, cover_photo: cover };
  });
}

// category is optional — 'draft' | 'upcoming' | 'ongoing' | 'completed'.
async function listTrips(userId, category) {
  const where = { user_id: userId };

  if (category) {
    const status = CATEGORY_TO_STATUS[category];
    if (!status) {
      throw httpError(
        `Invalid category. Must be one of: ${Object.keys(CATEGORY_TO_STATUS).join(", ")}`,
        400
      );
    }
    where.status = status;
  }

  const trips = await Trip.findAll({
    where,
    order: [["created_at", "DESC"]],
  });

  return attachCoverPhotos(trips);
}

// Full trip record — the Overview tab shows a subset of these fields
// (destinations, dates, budget, travel style, status); the Itinerary tab
// reads itinerary_json off the same record.
async function getTripById(userId, tripId) {
  const trip = await Trip.findByPk(tripId);

  if (!trip) {
    throw httpError("Trip not found.", 404);
  }
  if (trip.user_id !== userId) {
    throw httpError("You don't have access to this trip.", 403);
  }

  const [withCover] = await attachCoverPhotos([trip]);
  return withCover;
}

// Loads a trip and asserts the caller owns it. Used by every mutating
// action.
async function getOwnedTrip(userId, tripId) {
  const trip = await Trip.findByPk(tripId);

  if (!trip) {
    throw httpError("Trip not found.", 404);
  }
  if (trip.user_id !== userId) {
    throw httpError("You don't have access to this trip.", 403);
  }

  return trip;
}

// Generates the itinerary via Groq, using the trip's own stored fields as
// input, plus an optional one-off list of activities the traveller wants
// worked in (see cleanSelectedActivities — ticked from a destination's
// must_do_activities, hand-typed, or both, never persisted onto the trip
// itself). If destination_mode is 'ai_selected' and no destinations were
// chosen yet, the AI is asked to choose them as part of this same call —
// whatever it picks gets saved onto trip.destinations, separate from the
// day-by-day itinerary_json.
//
// Deliberately does NOT touch status — this is a pure preview/regenerate
// action now, callable as many times as the traveller wants at any point
// while the trip is still a draft. Committing the trip is a separate,
// explicit step (finalizePlan below), which is also where
// "an itinerary must exist" is actually enforced.
async function generateItinerary(userId, tripId, data = {}) {
  const trip = await getOwnedTrip(userId, tripId);

  requireOrigin(trip, "generating an itinerary");
  requireDestinations(trip, "generating an itinerary");

  const selectedActivities = cleanSelectedActivities(data.selected_activities);
  const result = await aiService.generateItinerary(trip, selectedActivities);
  const { chosen_destinations, ...itinerary } = result;

  if (chosen_destinations && chosen_destinations.length > 0) {
    trip.destinations = chosen_destinations;
  }

  trip.itinerary_json = itinerary;
  await trip.save();

  return trip;
}

// Fields inside a single day the traveller may hand-edit after generation.
// destination, estimated_cost and the day number itself stay derived —
// estimated_cost is a SUM of that day's lines, so it is recomputed rather
// than typed, and typing it directly would let it disagree with the lines
// above it.
const EDITABLE_DAY_FIELDS = ["title", "morning", "afternoon", "evening", "notes"];

// What a hand edit may change on a single priced line. `amount` is the
// point of the feature; description and category come along because a line
// whose figure you have replaced often needs relabelling too.
const EDITABLE_EXPENSE_FIELDS = ["amount", "description", "category"];

// Applies one edit to one line, in place.
//
// Overriding the amount STRIPS THE PROVENANCE, and that is the whole reason
// this isn't a one-line assignment. A researched line carries the source it
// came from and renders as "checked" with a link; leaving those attached to
// a figure the traveller typed would credit Skyscanner with a number it
// never published. So the line becomes basis 'user' and every field that
// pointed at a source is cleared. Conversion fields go too — an edit is
// entered in the trip's own currency, so there is nothing left to convert.
function applyExpenseEdit(expense, patch, tripCurrency) {
  const rejected = Object.keys(patch).filter((k) => !EDITABLE_EXPENSE_FIELDS.includes(k));
  if (rejected.length > 0) {
    throw httpError(`These fields can't be edited on a cost line: ${rejected.join(", ")}`, 400);
  }

  if ("category" in patch) {
    if (!aiService.EXPENSE_CATEGORIES.includes(patch.category)) {
      throw httpError(`category must be one of: ${aiService.EXPENSE_CATEGORIES.join(", ")}`, 400);
    }
    expense.category = patch.category;
  }

  if ("description" in patch) {
    if (typeof patch.description !== "string") {
      throw httpError("description must be a string.", 400);
    }
    expense.description = patch.description.trim();
  }

  if ("amount" in patch) {
    const amount = Number(patch.amount);
    if (!Number.isFinite(amount) || amount < 0) {
      throw httpError("amount must be a number of 0 or more.", 400);
    }
    expense.amount = Math.round(amount * 100) / 100;
    expense.currency = tripCurrency;
    expense.amount_original = expense.amount;
    expense.currency_original = tripCurrency;
    expense.basis = "user";
    expense.price_ref = null;
    expense.source = null;
    expense.source_url = null;
    expense.checked_at = null;
    expense.fx_rate = null;
    expense.fx_checked_at = null;
    delete expense.fx_failed;
  }
}

// PATCH /trips/:id/itinerary — Page 8's "review & edit" step. Deliberately
// narrower than a generic overwrite: day-by-day text, packing_suggestions,
// and the priced lines themselves. route, travel_notes and the model's own
// prose stay as generated.
//
// budget_breakdown is NOT accepted from the client and never will be. Every
// total is recomputed here from the lines that survive the edit, by the same
// function a generation uses (aiService.recomputeTotals) — so "what does this
// trip cost" has exactly one implementation, and an edited plan cannot show a
// total that disagrees with the lines above it.
//
// Only available before the plan is finalized — once a trip is planned, it
// reflects what the traveller committed to.
async function updateItineraryText(userId, tripId, data) {
  const trip = await getOwnedTrip(userId, tripId);

  if (trip.status !== "draft") {
    throw httpError("The itinerary can only be edited while the trip is still a draft.", 400);
  }
  if (!trip.itinerary_json) {
    throw httpError("Generate an itinerary before editing it.", 400);
  }

  const itinerary = { ...trip.itinerary_json };
  // Plans generated before line ids existed get them here, so an older
  // itinerary becomes editable without having to be regenerated first.
  aiService.assignExpenseIds(itinerary);

  if ("packing_suggestions" in data) {
    if (!Array.isArray(data.packing_suggestions) || !data.packing_suggestions.every((s) => typeof s === "string")) {
      throw httpError("packing_suggestions must be an array of strings.", 400);
    }
    itinerary.packing_suggestions = data.packing_suggestions.map((s) => s.trim()).filter(Boolean);
  }

  if ("days" in data) {
    if (!Array.isArray(data.days)) {
      throw httpError("days must be an array.", 400);
    }
    const existingDays = Array.isArray(itinerary.days) ? itinerary.days.map((d) => ({ ...d })) : [];
    const byNumber = new Map(existingDays.map((d) => [d.day, d]));

    for (const patch of data.days) {
      if (!patch || typeof patch !== "object" || patch.day == null) {
        throw httpError("Each entry in days must include the day number it edits.", 400);
      }
      const target = byNumber.get(patch.day);
      if (!target) {
        throw httpError(`Day ${patch.day} isn't part of this trip's itinerary.`, 400);
      }
      for (const key of EDITABLE_DAY_FIELDS) {
        if (key in patch) {
          if (typeof patch[key] !== "string") {
            throw httpError(`${key} must be a string.`, 400);
          }
          target[key] = patch[key];
        }
      }
    }
    itinerary.days = existingDays;
  }

  // Edits and deletions to the priced lines, keyed by the stable id each
  // line carries. Keyed rather than positional on purpose: deleting one line
  // shifts every index after it, so an array-position edit would silently
  // retarget the wrong row.
  if ("expenses" in data) {
    const edits = data.expenses;
    if (!edits || typeof edits !== "object" || Array.isArray(edits)) {
      throw httpError("expenses must be an object keyed by line id.", 400);
    }

    const containers = [...(itinerary.route_legs || []), ...(itinerary.days || [])];
    const located = new Map();
    for (const container of containers) {
      for (const expense of container.expenses || []) located.set(expense.id, { container, expense });
    }

    for (const [id, patch] of Object.entries(edits)) {
      const hit = located.get(id);
      if (!hit) {
        throw httpError(`No cost line "${id}" in this itinerary.`, 400);
      }
      if (patch === null) {
        hit.container.expenses = hit.container.expenses.filter((e) => e.id !== id);
        continue;
      }
      if (typeof patch !== "object" || Array.isArray(patch)) {
        throw httpError(`Edit for "${id}" must be an object, or null to remove the line.`, 400);
      }
      applyExpenseEdit(hit.expense, patch, itinerary.budget_breakdown?.currency || trip.currency || "PKR");
    }
  }

  // Always recomputed, even for a text-only edit — cheap, and it keeps every
  // stored plan consistent with the one arithmetic implementation.
  aiService.recomputeTotals(
    itinerary,
    itinerary.budget_breakdown?.currency || trip.currency || "PKR",
    Number(trip.budget_min) || null,
    Number(trip.budget_max) || null
  );

  trip.itinerary_json = itinerary;
  await trip.save();
  return trip;
}

// POST /trips/:id/finalize-plan — turns a draft into a real, planned trip
// once the traveller is happy with the itinerary. This is the only ending a
// trip has: it exists purely to move status out of draft, once everything
// the plan depends on is actually present.
async function finalizePlan(userId, tripId) {
  const trip = await getOwnedTrip(userId, tripId);

  if (trip.status === "completed") {
    throw httpError("This trip is already completed.", 400);
  }
  if (trip.status !== "draft") {
    throw httpError("This trip has already been finalized.", 400);
  }

  requireOrigin(trip, "finalizing");
  requireDestinations(trip, "finalizing");
  requireItinerary(trip, "finalizing");

  trip.status = "planned";
  await trip.save();

  return trip;
}

// Creator concludes the trip.
async function completeTrip(userId, tripId) {
  const trip = await getOwnedTrip(userId, tripId);

  if (trip.status === "completed") {
    throw httpError("This trip is already completed.", 400);
  }

  trip.status = "completed";
  await trip.save();

  return trip;
}

module.exports = {
  createTrip,
  updateTrip,
  listTrips,
  getTripById,
  getOwnedTrip,
  generateItinerary,
  updateItineraryText,
  finalizePlan,
  completeTrip,
  CATEGORY_TO_STATUS,
  INTERESTS,
  ACCOMMODATION,
  AGE_GROUPS,
};
