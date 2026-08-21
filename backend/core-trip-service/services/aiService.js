// Talks to Groq for itinerary generation. Kept separate from tripService
// so the AI-specific bits (prompt shape, response parsing, model choice)
// don't get tangled up with plain trip CRUD.

const fxService = require("./fxService");
const priceResearchService = require("./priceResearchService");

const GROQ_API_URL = "https://api.groq.com/openai/v1/chat/completions";
// llama-3.3-70b-versatile and other Llama chat models are deprecated on
// Groq — gpt-oss-120b is the current general-purpose replacement.
const GROQ_MODEL = process.env.GROQ_MODEL || "openai/gpt-oss-120b";

// Whole nights between the two dates, so the prompt can state the trip
// length as a number rather than making the model subtract dates itself.
function nightsBetween(start, end) {
  if (!start || !end) return null;
  const ms = new Date(end) - new Date(start);
  if (!Number.isFinite(ms) || ms < 0) return null;
  return Math.round(ms / 86400000);
}

// Prices are re-checked at most once a day. They move slowly enough that a
// fresher lookup wouldn't change the plan, and Gemini's free tier allows 20
// extraction calls a DAY per model — so researching again on every
// regenerate spends the whole application's daily allowance on one
// indecisive traveller.
const RESEARCH_TTL_MS = 24 * 60 * 60 * 1000;

// Identifies what a set of researched prices actually describes. Sorted and
// lowercased so re-ordering destinations doesn't look like a different trip,
// and currency is included because it decides which figures are worth
// fetching at all. This is the same key a shared cross-user cache would use
// later, if routes ever repeat often enough to be worth sharing.
function routeKey(trip) {
  const origin = String(trip.origin_city || "").trim().toLowerCase();
  const destinations = (trip.destinations || [])
    .map((d) => String(d).trim().toLowerCase())
    .filter(Boolean)
    .sort()
    .join(",");
  return `${origin}>${destinations}|${(trip.currency || "PKR").toUpperCase()}`;
}

// Reuses the facts already stored on the trip when they still describe it.
// Nothing is fetched in the background and nothing expires on a timer — the
// check happens at the only moment it matters, and a route or currency
// change invalidates immediately because the key stops matching.
//
// The age limit applies whatever the trip's status. An earlier version froze
// prices once a trip left draft, reasoning that a finished itinerary is a
// record and shouldn't be rewritten underneath someone. That was wrong on
// both halves: showing a saved trip never runs this code — the detail page
// just reads the stored itinerary_json, so it is already frozen by nothing
// re-fetching it — and the only way to reach this branch is by REGENERATING,
// which throws the whole itinerary away and builds a new one. Rebuilding a
// plan around yesterday's fares is precisely what nobody wants.
function getCachedResearch(trip) {
  const cached = trip.itinerary_json?.price_research;
  if (!cached?.facts?.length) return null;
  if (cached.route_key !== routeKey(trip)) return null;

  const checkedAt = Date.parse(cached.checked_at || "");
  if (!Number.isFinite(checkedAt) || Date.now() - checkedAt > RESEARCH_TTL_MS) return null;

  return {
    facts: cached.facts,
    sources: cached.sources || [],
    checkedAt: cached.checked_at || null,
    skippedReason: null,
    fromCache: true,
  };
}

// Attaches the trip-currency equivalent to each fact so the planner can weigh
// a foreign-currency price against the traveller's budget without having to
// convert anything itself. Display only — the expense it writes still carries
// the original figure, and the authoritative conversion happens later in
// convertExpenses. A rate lookup that fails just leaves the annotation off.
async function annotateFactsWithTripCurrency(facts, tripCurrency) {
  if (!facts?.length) return;
  for (const fact of facts) {
    fact.trip_currency = tripCurrency;
    if (!fact.currency || fact.currency === tripCurrency) {
      fact.amount_in_trip_currency = fact.amount;
      continue;
    }
    try {
      const converted = await fxService.convert(fact.amount, fact.currency, tripCurrency);
      fact.amount_in_trip_currency = converted ? converted.amount : null;
    } catch {
      fact.amount_in_trip_currency = null;
    }
  }
}

// Researched figures, offered to the planner as facts it may cite by id.
// The id is the whole mechanism: the planner cites "pf3" and never restates
// a source name, URL or date, so it has no opportunity to invent one. What
// it cites is then resolved against these same facts server-side.
function buildPriceFactsBlock(priceFacts) {
  if (!priceFacts?.length) {
    return `NO RESEARCHED PRICES were available for this trip, so every figure
you give is your own estimate. Do not claim otherwise and do not cite a
"price_ref" — leave it null on every expense.`;
  }

  const lines = priceFacts
    .map((f) => {
      const spread = f.amount_low && f.amount_high ? ` [seen ${f.amount_low}–${f.amount_high}]` : "";
      const kind = f.source_kind ? ` <${f.source_kind}>` : "";
      // Both figures, always. A fare quoted in USD next to a budget stated
      // in PKR was being misjudged outright — the planner called a USD 259
      // flight "far above budget" against a PKR 90,000–140,000 range it
      // comfortably fits, then built a trip for less than half the minimum.
      // It cannot compare currencies reliably, so it is shown the comparison
      // already done.
      const converted = f.amount_in_trip_currency != null && f.trip_currency !== f.currency
        ? ` = ${f.trip_currency} ${Math.round(f.amount_in_trip_currency)}`
        : "";
      return `${f.id}: ${f.label} — ${f.currency} ${f.amount}${converted}${f.unit ? ` (${f.unit})` : ""}${spread}${kind}`;
    })
    .join("\n");

  return `RESEARCHED PRICES — looked up on the live web today. These are FACTS
and they outrank your own recollection completely.
${lines}

USING THEM IS NOT OPTIONAL. If a fact covers something your plan needs — a
fare for a leg you are flying, a nightly rate where you are staying, a fuel
price for a road leg — you MUST use that figure and set "price_ref" to its
id. Estimating something a fact already covers is an ERROR, even if your own
number feels more familiar. Your recollection of a fare is months or years
out of date; these were checked today.

A FACT IN ANOTHER CURRENCY IS STILL THE FACT TO USE. Where a fact is quoted
in a currency other than the trip's, the trip-currency equivalent is shown
after it at today's rate — for example "USD 259 = PKR 72000".
- To JUDGE affordability, use the trip-currency figure. That is the number to
  weigh against the traveller's budget. Never compare a raw foreign amount
  against a budget in another currency; USD 259 is not "far above" a budget
  of PKR 90000, it is well inside it.
- To RECORD the expense, copy the ORIGINAL amount and currency (USD 259) and
  cite the id. Conversion is redone precisely afterwards. Do not write the
  converted figure into the expense yourself.
Never skip a fact or fall back to your own guess because its currency differs
from the trip's — that substitutes a stale invention for a checked price.

Scale only for quantity — 3 nights of a per-night rate, 2 travellers of a
per-person fare — and say so in the description.
For anything genuinely not covered above, estimate as usual and leave
"price_ref" null. Never put an id on a figure that did not come from that
fact: a false citation is worse than an honest estimate.
Each fact is tagged with how much its source is worth: <official> and
<aggregator> are real published prices. <promotional> is a tour operator
selling a package and routinely understates what a traveller actually pays —
treat it as a floor, not a price, and prefer any non-promotional figure for
the same thing even when it is much higher. Where a spread is shown, budget
against the UPPER end.

A road leg with NO researched fare of its own MUST be costed from the fuel
price when one is listed. DO NOT DO THE ARITHMETIC YOURSELF — give the inputs
and they are multiplied out exactly, the same way your totals are. Set
"amount" to 0 and provide:
  "derived_from": {
    "fuel_ref": "the pfN id of the fuel price",
    "distance_km": 0,
    "litres_per_100km": 0,
    "hire_multiplier": 1
  }
Choose those inputs honestly:
- distance_km is the REAL road distance for that hop. Guessing low here is
  how a 100km mountain leg ends up costing less than a taxi across town.
- Consumption: 10 L/100km on highway, 14 L/100km on mountain, unpaved or
  high-altitude roads. Never below 8 for a car; a 4WD or jeep is worse.
- hire_multiplier: FUEL IS NOT THE FARE. Fuel is what the journey costs the
  vehicle's owner, not what a traveller is charged. Use 1 only when the
  traveller drives their own car; use 2.5 to 3 for a hired car or jeep with
  a driver, covering the driver, the operator's margin and the empty run
  back. If the vehicle is hired for a return journey it is paid for both
  directions even when only one is travelled.`;
}

// The last thing the planner reads before the output schema, and the only
// place the budget is stated as a TARGET rather than a limit.
//
// Rule 8 already says not to under-plan and is routinely ignored: the same
// trip with the same facts produced totals of 45,400, 47,100, 62,800 and
// 135,146 against a 90,000-140,000 range. That spread is not thrift, it is
// noise — and almost all of it is one decision, since flying costs roughly
// PKR 72,000 return where the bus costs 14,000. Choosing the bus on a budget
// that comfortably affords the flight is what puts a trip at half its
// minimum.
//
// So the instruction is placed where attention is highest, phrased as an
// arithmetic check the model can actually perform on its own output, with
// the numbers pre-computed rather than left to be inferred from a line far
// above.
function buildBudgetTargetBlock(trip) {
  const min = Number(trip.budget_min);
  const max = Number(trip.budget_max);
  if (!Number.isFinite(min) || !Number.isFinite(max) || min <= 0) return "";
  const cur = trip.currency || "PKR";

  return `
BEFORE YOU ANSWER, CHECK YOUR TOTAL. Add up every expense line you are about
to write. That sum must land between ${cur} ${Math.round(min)} and ${cur} ${Math.round(max)}.
- Below ${cur} ${Math.round(min)} means you have chosen cheaper options than the traveller
  asked for. Do not hand back a plan that spends half their budget: go back
  and upgrade — take the faster transport where a researched fare fits, a
  better standard of room, an extra worthwhile activity or guide — until the
  sum reaches ${cur} ${Math.round(min)}. Coming in "under budget" is not a saving here, it
  is a worse trip than the one they asked for.
- Above ${cur} ${Math.round(max)} means it genuinely costs more than they have. Keep the
  real figures, set "feasibility.realistic" false, and explain the gap.
Spending near ${cur} ${Math.round(max)} is a correct answer. Spending far below ${cur} ${Math.round(min)} is not.`;
}

function buildPrompt(trip, selectedActivities = [], priceFacts = []) {
  const hasDestinations = trip.destinations && trip.destinations.length > 0;
  const nights = nightsBetween(trip.start_date, trip.end_date);

  const destinationLine = hasDestinations
    ? `Destination(s) the traveller selected, in NO particular order: ${trip.destinations.join(", ")}`
    : `Destination(s): not chosen yet. You must choose ${
        trip.country ? `one or more real, well-known destinations within ${trip.country}` : "one or more real, well-known travel destinations"
      } that best fit the traveler's budget and travel style below. List exactly what you chose in "chosen_destinations".`;

  const chosenDestinationsField = hasDestinations
    ? ""
    : `"chosen_destinations": ["destination name 1", "destination name 2"],\n  `;

  // Optional — most trips won't have this set yet (it's a newer field, not
  // in the original wizard spec). When it IS given, it matters a lot for
  // transport realism: a Lahore-based traveller planning a Lahore trip
  // needs no inter-city transport at all, which a starting-point-blind
  // estimate can't know and was previously just guessing around (usually
  // defaulting to the country's capital).
  const originLine = trip.origin_city
    ? `The traveller is starting the trip FROM: ${trip.origin_city}. Use this as the real starting and ending point for transport planning and cost — do not assume a different starting city (e.g. a country's capital) if this is given, and don't add travel cost/time for a destination that IS the origin city.`
    : "Starting point not given — assume a plausible starting point (e.g. the country's main international gateway) and say what you assumed in \"travel_notes\".";

  const cur = trip.currency || "PKR";
  const budgetLine =
    trip.budget_min || trip.budget_max
      ? `${cur} ${trip.budget_min ?? "?"} to ${trip.budget_max ?? "?"} TOTAL for the whole party (not per person)`
      : "not specified";

  const travellers = trip.traveler_count || 1;
  const groupLine =
    trip.trip_type === "group"
      ? `Group trip for ${travellers} traveller(s) — plan shared transport and accommodation, and divide the budget evenly across them.`
      : "Solo trip.";

  const ageLine = trip.age_groups?.length ? `Ages present: ${trip.age_groups.join(", ")}.` : "";
  // The traveller is no longer asked to pick budget/comfort/luxury — the
  // range they gave already implies a standard, and asking them to name it
  // separately was both a redundant question and one they could answer
  // inconsistently with their own numbers ("luxury" on a shoestring). The
  // model works it out from the money, the party size and the nights
  // instead, which is the same calculation it needed to sanity-check the
  // budget for anyway.
  const levelLine =
    "Choose the standard of accommodation and transport yourself from the budget, the number of travellers and the number of nights — do not ask for it and do not assume mid-range by default. State the standard you settled on, and why it follows from the budget, in \"travel_notes\".";
  const interestsLine = trip.interests?.length
    ? `Interests: ${trip.interests.join(", ")}`
    : "Interests: not specified";
  const stayLine = trip.accommodation_preference?.length
    ? `Preferred accommodation: ${trip.accommodation_preference.join(", ")}`
    : "Preferred accommodation: no preference";

  // Section 5 of the planner. Only the keys the traveller actually filled
  // in are rendered, so the model isn't told "accessibility: none" and then
  // fixated on accessibility.
  const req = trip.special_requirements || {};
  const LABELS = {
    dietary: "Dietary requirements",
    accessibility: "Accessibility requirements",
    mobility: "Mobility limitations",
    avoid: "Things to avoid",
    other: "Other preferences",
    notes: "Additional notes from the traveller",
  };
  const requirementLines = Object.entries(LABELS)
    .filter(([k]) => req[k])
    .map(([k, label]) => `${label}: ${req[k]}`)
    .join("\n");

  // Page 8's activity picks — a destination's must_do_activities the
  // traveller ticked, hand-typed entries, or both; tripService hands both
  // through as one flat array of strings, source no longer distinguishable
  // or relevant by the time it gets here. Never persisted onto the trip
  // itself, so this is the only place these ever reach the model.
  const activitiesLine = selectedActivities.length
    ? `The traveller specifically asked to include these activities/experiences: ${selectedActivities.join(
        ", "
      )}. Work each one into the day plan where it realistically fits. If one genuinely cannot be fitted, don't silently drop it — name it in "travel_notes" or "feasibility.warnings" and say why.`
    : "";

  const today = new Date().toISOString().slice(0, 10);

  return `You are a travel planning assistant. Generate a detailed, realistic
day-by-day trip itinerary as JSON, based on the following trip details.
Today's date is ${today} — reason about season, and about how much prices
have likely moved since whatever you last learned about this region,
rather than defaulting to older, possibly stale figures.

${destinationLine}
${originLine}
Duration: ${
    nights !== null
      ? `${trip.start_date} to ${trip.end_date} (${nights} nights)`
      : "not specified — infer a reasonable 5-7 day trip"
  }
Budget: ${budgetLine}
${levelLine}
${interestsLine}
${stayLine}
${groupLine} ${ageLine}
${requirementLines || "No special requirements given."}
${activitiesLine}

IMPORTANT — the destinations above may span SEVERAL COUNTRIES, and the
traveller listed them in whatever order they happened to pick them. You,
not the app, are responsible for turning that list into a workable trip:

1. ORDER: sequence the destinations to minimise backtracking, using real
   geography and travel time. Reorder freely; report it in "route".
2. TRAVEL TIME: allow realistic time for each hop, including flights and
   border crossings, and reflect it in the day plan. Cover getting there
   from the origin and back again, not just travel between destinations.
   Say how each hop is made in "travel_notes".
3. FEASIBILITY: judge honestly whether this fits the stated duration and
   budget. If it doesn't, still give your best itinerary, but set
   "feasibility.realistic" false and explain plainly in
   "feasibility.warnings" (too many countries for the nights, budget can't
   cover the flights), suggesting what to drop or extend. Never silently
   produce an unrealistic plan, and never quietly omit a destination the
   traveller chose — if it can't be fitted, say so in the warnings.
4. Every day must name which destination it takes place in.
5. COSTS MUST BE REAL, NOT BUDGET-FITTED. Price everything from what it
   actually costs — real fuel and vehicle-hire rates for the distance and
   terrain (mountain and off-road routes cost far more per km than
   highway), realistic lodging for the region and season, real food and
   permit prices. Work this out FIRST, independently of the traveller's
   budget, and only THEN compare. If your honest total exceeds their
   budget, DO NOT shrink it to fit: report the real figure, set
   "feasibility.realistic" false, name the gap ("realistically closer to X
   than the Y stated") and suggest a fix. Numbers that merely add up to
   something under their ceiling are a bug.
6. ITEMISE EVERYTHING — NEVER A LUMP SUM. Return NO totals of any kind:
   they are computed from your line items, so any total you send is
   discarded. A cost that isn't its own line does not exist to this app —
   a day involving a flight that doesn't list that flight is WRONG, however
   plausible its prose. Each line needs "category" (transport,
   accommodation, food, activities or other), a "description" saying what
   it buys and for how many travellers, a numeric "amount", and its
   "currency".
   KEEP THE PROSE SHORT. "title", "morning", "afternoon" and "evening" get
   ONE short sentence each — a dozen words is plenty — and a description
   names what is bought and for how many, nothing more. Long paragraphs
   spend room the remaining days need, and an answer that runs out of room
   stops mid-sentence and is thrown away entirely.
7. EVERY TRANSPORT LEG IS A PRICED LINE. Put each hop — including out from
   and back to the origin — in "route_legs" with its day, mode, hours and
   own expense lines. A leg costs 0 only when it genuinely is free, such
   as walking.
   THE JOURNEY HOME IS A LEG TOO. Unless the traveller is being left at the
   destination, your legs must end back at the origin. Omitting the return
   is a common and serious error: it leaves a trip that looks affordable
   only because getting home was never counted.
   A RETURN OR ROUND-TRIP FARE IS SPLIT IN HALF, one half on the outbound
   leg and one on the return — never the whole amount on the first leg. The
   same goes for one booking covering several legs (a car hired for the
   whole trip). Say so in each description ("half of round-trip airfare").
   Charging it all to day one makes that day's total absurd and the return
   day's total look nearly free, which is exactly what day totals exist to
   prevent.
8. CHOOSE A MODE THEY CAN AFFORD — BUT SPEND THE BUDGET THEY GAVE YOU. The
   range above is a target, not just a ceiling. Where a leg has more than
   one realistic mode (fly vs road, private hire vs coach), work out
   roughly what each costs BEFORE choosing. Reject the dearer one only when
   it genuinely does not fit the stated MAXIMUM — never call something
   unaffordable when the maximum plainly covers it. Every leg needs
   "why_this_mode": one sentence naming the alternative you rejected and
   the actual numbers that decided it.
   THAT SENTENCE MUST NOT CONTRADICT THE PRICES ABOVE. If a researched fact
   shows the bus costing less than the flight, you may still fly for the
   time saved — but you may not write that the bus "costs more". Give the
   real reason. Misstating a price the traveller can read two lines below
   destroys their trust in every other number here.
9. STAY INSIDE THE DESTINATION. Every activity, entry fee and viewpoint you
   name must actually be AT the destination that day is spent in. Never
   borrow a famous sight from elsewhere in the country.
   If your total lands BELOW their stated minimum, you have under-planned:
   they have money to spend, so raise the standard — faster transport,
   better lodging, more activities — until the total sits inside the range.
   Cheap is not automatically better. Only go under the minimum when the
   trip genuinely cannot absorb more, and say so in "travel_notes".
   If even the cheapest option exceeds the maximum, keep it, set
   "feasibility.realistic" false and warn.

${buildPriceFactsBlock(priceFacts)}
${buildBudgetTargetBlock(trip)}

Return ONLY a JSON object with this exact shape, no extra text:
{
  ${chosenDestinationsField}"route": ["destination in the order you recommend visiting"],
  "feasibility": {
    "realistic": true,
    "warnings": ["plain-language warning, empty array if none"]
  },
  "travel_notes": ["how each hop is made"],
  "route_legs": [
    {
      "day": 1, "from": "start", "to": "end",
      "mode": "flight | bus | private car | jeep | train | ferry | walk",
      "hours": 0,
      "why_this_mode": "what you rejected and why this fits the budget",
      "expenses": [
        { "category": "transport", "description": "what it buys, for how many", "amount": 0, "currency": "${cur}", "price_ref": null }
      ]
    }
  ],
  "days": [
    {
      "day": 1, "destination": "where this day is spent", "title": "short title",
      "morning": "activity", "afternoon": "activity", "evening": "activity",
      "expenses": [
        { "category": "accommodation | food | activities | other", "description": "what it buys, for how many", "amount": 0, "currency": "${cur}", "price_ref": null }
      ]
    }
  ],
  "packing_suggestions": ["item1", "item2"]
}

Include NO "estimated_cost", "budget_breakdown" or other total — they are
computed from your line items and anything you send is thrown away.

A day's own spending (lodging, meals, entry fees) goes in that day's
"expenses"; travel between places goes in "route_legs" against the day it
happens on. Never put the same cost in both.

EVERY other key above is required — include "route", "feasibility",
"travel_notes", "route_legs", "days" and "packing_suggestions" in every
response, even when a trip is straightforward. Use an empty array rather
than omitting a key.

All cost values must be numbers, not strings. Give every expense in ${cur}
for now, including for destinations abroad. Keep the plan realistic for the
stated budget and interests, and honour every special requirement listed
above.`;
}

// This account's Groq tier caps total tokens PER MINUTE — prompt plus the
// max_tokens reserved for the answer — confirmed both by the API's
// x-ratelimit-limit-tokens header and by the 413 it returns when exceeded.
// Overridable because it's the one number here that changes with the plan
// you're on rather than with the code.
const TPM_LIMIT = Number(process.env.GROQ_TPM_LIMIT) || 8000;
// Token counts here are estimated from characters, so leave room for the
// estimate being a little low rather than sitting exactly on the cap.
const TPM_SAFETY_MARGIN = 250;
const MAX_OUTPUT_TOKENS = 6000;
// Under this, the reasoning pass plus a full day-by-day itinerary won't fit
// and the JSON comes back truncated — a failure worth naming, not risking.
const MIN_OUTPUT_TOKENS = 3500;
// Long enough for the per-minute token window to clear, since a generation
// consumes nearly all of it — an immediate retry would be rejected for rate
// limiting rather than getting a second chance at valid JSON.
const GROQ_RETRY_DELAY_MS = 62000;

// Deliberately crude: ~4 characters per token is close enough for English
// prose and JSON, and the safety margin above absorbs the error. A real
// tokenizer would be another dependency for a number used only to stay
// under a ceiling.
function estimateTokens(text) {
  return Math.ceil(text.length / 4);
}

// Extracted so a malformed-JSON reply can be retried without duplicating
// the whole request. `isRetry` stops it looping forever.
async function callGroq(prompt, maxTokens, isRetry = false) {
const response = await fetch(GROQ_API_URL, {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
  },
  body: JSON.stringify({
    model: GROQ_MODEL,
    messages: [
      { role: "system", content: "You output only valid JSON. No markdown, no commentary." },
      { role: "user", content: prompt },
    ],
    response_format: { type: "json_object" },
    // gpt-oss-120b is a REASONING model — it spends a chunk of
    // max_tokens on an invisible internal reasoning pass before writing
    // the actual JSON, and that chunk isn't small: measured live at
    // 2375 of 3000 completion tokens (79%) on an ordinary trip, leaving
    // only ~600 tokens for real content, which is nowhere near enough
    // for a full 8-day itinerary — the truncation this was chasing
    // (days silently missing, budget_breakdown fields null) traced back
    // to this, not to response size as first assumed. "low" trades away
    // reasoning depth this task doesn't really need — it's producing a
    // structured itinerary against explicit rules, not solving a novel
    // problem — for far more of the budget going to the answer itself.
    reasoning_effort: "low",
    // Computed above against the measured prompt, never hardcoded — see
    // the note there for why a fixed value cannot be safe.
    max_tokens: maxTokens,
    // Lowered from 0.7. This is not creative writing — it is following an
    // explicit contract, and at 0.7 compliance was a coin toss: identical
    // inputs produced nine researched line items on one run and zero on
    // the next, the model inventing a fuel price while a checked one sat
    // in front of it. Prose variety is worth nothing here next to citing
    // the prices it was given.
    temperature: 0.3,
  }),
});

if (!response.ok) {
  const errText = await response.text().catch(() => "");

  // json_validate_failed means the model emitted something that isn't
  // valid JSON, and it does so stochastically rather than because the
  // request was wrong: a complete, correct 7-day itinerary came back
  // twice with one opening quote missing from a day title and escape
  // sequences leaking after it. Nothing in the plan was truncated — the
  // packing list was still there at the end — so the same request is
  // very likely to succeed on a second attempt.
  //
  // The pause is for Groq's per-minute token cap: a retry sent
  // immediately would just be refused for rate limiting instead.
  if (response.status === 400 && errText.includes("json_validate_failed") && !isRetry) {
    await new Promise((r) => setTimeout(r, GROQ_RETRY_DELAY_MS));
    return callGroq(prompt, maxTokens, true);
  }

  throw new Error(`Groq API error (${response.status}): ${errText || "request failed"}`);
}

  return response.json();
}

async function generateItinerary(trip, selectedActivities = []) {
  if (!process.env.GROQ_API_KEY) {
    throw new Error("GROQ_API_KEY is not set.");
  }

  // Grounded prices first, so the planner reasons from real figures rather
  // than recollection. Deliberately not fatal: no key, no quota or a network
  // failure all return zero facts, and planning continues on estimates with
  // the itinerary recording that it did (see price_research).
  // Cached facts first: regenerating the same trip on the same day is the
  // common case (adjusting an activity, retrying a plan), and it doesn't
  // need the fares looked up again.
  const research = getCachedResearch(trip) || (await priceResearchService.researchPrices(trip));
  research.routeKey = routeKey(trip);
  // Re-run even on cached facts — the stored trip-currency equivalents were
  // computed at yesterday's exchange rate, and the planner compares against
  // the budget using them.
  await annotateFactsWithTripCurrency(research.facts, trip.currency || "PKR");

  const prompt = buildPrompt(trip, selectedActivities, research.facts);

  // Groq counts prompt tokens AND reserved max_tokens against the
  // per-minute cap up front, so an over-long prompt doesn't degrade — the
  // whole request is refused with a 413 before the model ever runs.
  //
  // A fixed max_tokens can't be safe here, because the prompt isn't a
  // fixed size: it grows with the destination list, the interests and
  // requirements, and with up to 40 must-do activities. That's exactly how
  // this broke — the prompt grew past what a hardcoded 6000 left room for,
  // and every generation failed outright. Sizing the reservation against
  // the measured prompt makes the failure structurally impossible rather
  // than a thing to remember when editing prompt text.
  const promptTokens = estimateTokens(prompt);
  const maxTokens = Math.min(MAX_OUTPUT_TOKENS, TPM_LIMIT - promptTokens - TPM_SAFETY_MARGIN);

  // Below this the reasoning pass plus a full itinerary genuinely will not
  // fit, and a truncated response fails JSON parsing anyway. Better to say
  // why than to send a request that cannot succeed.
  if (maxTokens < MIN_OUTPUT_TOKENS) {
    throw new Error(
      `This trip's details are too long to plan in one request (needs ~${promptTokens} tokens of ${TPM_LIMIT}). Remove some must-do activities or destinations and try again.`
    );
  }

  // There was a per-day length check here, refusing trips whose itinerary was
  // predicted not to fit. It has been removed because the diagnosis behind it
  // was wrong, and it did real harm:
  //
  // The 11-day trip it was written for did NOT run out of room — its reply
  // arrived complete, packing list and all, and was rejected for malformed
  // JSON (one missing quote in a day title). A 7-day version of the same trip
  // failed identically, and an 8-day trip succeeded. So length never caused a
  // failure; the JSON corruption did, and that is handled by the retry in
  // callGroq.
  //
  // Meanwhile the check began refusing ordinary 8-day trips that demonstrably
  // work. Guessing an output size per day is not something this can do
  // accurately, and being wrong means turning away a trip that would have
  // been fine. MIN_OUTPUT_TOKENS above still catches the genuine case where a
  // prompt leaves no room to answer at all.

  const data = await callGroq(prompt, maxTokens);
  const rawContent = data?.choices?.[0]?.message?.content;

  if (!rawContent) {
    throw new Error("Groq API returned no content.");
  }

  let parsed;
  try {
    parsed = JSON.parse(rawContent);
  } catch (err) {
    throw new Error("Groq API returned invalid JSON.");
  }

  // Normalise the feasibility block rather than trusting the model to
  // always include it. The frontend shows a warning banner off this, so
  // "absent" must mean "no warnings" — never undefined, which would render
  // as a broken or missing banner.
  const warnings = Array.isArray(parsed.feasibility?.warnings)
    ? parsed.feasibility.warnings.filter((w) => typeof w === "string" && w.trim())
    : [];

  parsed.feasibility = {
    // Only treat the trip as unrealistic if the model actually said so.
    realistic: parsed.feasibility?.realistic !== false,
    warnings,
  };

  if (!Array.isArray(parsed.route)) parsed.route = [];
  if (!Array.isArray(parsed.travel_notes)) parsed.travel_notes = [];
  if (!Array.isArray(parsed.days)) parsed.days = [];
  if (!Array.isArray(parsed.route_legs)) parsed.route_legs = [];
  if (!Array.isArray(parsed.packing_suggestions)) parsed.packing_suggestions = [];

  return computeTotals(
    parsed,
    trip.currency || "PKR",
    research,
    trip.origin_city || null,
    Number(trip.budget_min) || null,
    Number(trip.budget_max) || null
  );
}

// Everything below is the reason the model is told not to return totals at
// all. It once returned PKR 16,000 for a day whose own prose described a
// Lahore→Gilgit flight — not a wrong sum, but no sum at all: a plausible
// round number with the single largest cost never priced anywhere. A total
// the model invents cannot be checked, so it is never used. Only line items
// are trusted, and every figure the app shows or acts on is added up here.
const EXPENSE_CATEGORIES = ["transport", "accommodation", "food", "activities", "other"];

function toNumber(value) {
  const n = Number(value);
  return Number.isFinite(n) && value !== null && value !== "" ? n : null;
}

// One expense line, normalised. `amount_original`/`currency_original` are
// what the source actually said and are never overwritten — a hotel quoted
// at USD 120 stays USD 120 on the record even when the trip is priced in
// PKR, because that's the figure a traveller could go and verify.
// `amount`/`currency` are the trip-currency figures the sums use.
//
// Conversion, provenance and the fuel-derived fallback all land on these
// same fields in later steps; for now nothing is researched, so `basis` is
// "estimate" throughout and the original and converted values are equal.
// Multiplies out a fuel-derived cost from the inputs the planner declared,
// rather than trusting the number it worked out. It has already been caught
// describing "14 L/100km, hire multiplier 2.5" and then quietly omitting the
// multiplier from its own answer — the same reason no total it produces is
// used anywhere.
function computeDerived(raw, factsById) {
  const spec = raw?.derived_from;
  if (!spec || typeof spec !== "object") return null;

  const fact = factsById?.get(typeof spec.fuel_ref === "string" ? spec.fuel_ref.trim() : "");
  if (!fact || fact.kind !== "fuel") return null;

  const distance = toNumber(spec.distance_km);
  const perHundred = toNumber(spec.litres_per_100km);
  if (!distance || !perHundred || distance <= 0 || perHundred <= 0) return null;

  // Clamped rather than rejected: an implausible consumption is a bad guess,
  // not a reason to drop the only priced estimate the leg has.
  const litresPer100 = Math.min(Math.max(perHundred, 8), 25);
  const multiplier = Math.min(Math.max(toNumber(spec.hire_multiplier) || 1, 1), 3);

  const litres = (distance * litresPer100) / 100;
  const amount = Math.round(litres * fact.amount * multiplier * 100) / 100;

  return {
    amount,
    currency: fact.currency,
    fact,
    workings: `${distance}km at ${litresPer100}L/100km = ${Math.round(litres * 10) / 10}L x ${fact.currency} ${fact.amount}/L${multiplier > 1 ? ` x ${multiplier} hire` : ""}`,
  };
}

function normaliseExpense(raw, factsById) {
  if (!raw || typeof raw !== "object") return null;

  const derived = computeDerived(raw, factsById);
  if (derived) {
    return {
      category: EXPENSE_CATEGORIES.includes(raw.category) ? raw.category : "transport",
      description: `${typeof raw.description === "string" ? raw.description.trim() : ""} (${derived.workings})`.trim(),
      amount: derived.amount,
      currency: derived.currency,
      amount_original: derived.amount,
      currency_original: derived.currency,
      basis: "derived",
      price_ref: derived.fact.id,
      source: derived.fact.source || null,
      source_url: derived.fact.source_url,
      checked_at: derived.fact.checked_at,
      fx_rate: null,
      fx_checked_at: null,
    };
  }

  const amount = toNumber(raw.amount);
  if (amount === null) return null;

  const category = EXPENSE_CATEGORIES.includes(raw.category) ? raw.category : "other";
  const currency = typeof raw.currency === "string" && raw.currency.trim() ? raw.currency.trim().toUpperCase() : null;

  // The one gate that makes provenance trustworthy. A citation counts only
  // if it names a fact that actually exists in what we handed over; a
  // made-up id resolves to nothing and the line silently becomes an honest
  // estimate. The planner therefore cannot manufacture a source, only
  // point at one.
  const ref = typeof raw.price_ref === "string" ? raw.price_ref.trim() : null;
  const fact = ref && factsById ? factsById.get(ref) : null;

  // 'derived' is for a figure computed FROM a researched input rather than
  // quoted directly — a road leg costed off a researched fuel price. It is
  // neither a blind estimate nor a price anyone published, and flattening
  // it into either would misrepresent it.
  let basis = "estimate";
  if (fact) basis = fact.kind === "fuel" && category === "transport" ? "derived" : "researched";

  return {
    category,
    description: typeof raw.description === "string" ? raw.description.trim() : "",
    amount,
    currency,
    // What the source actually said, never overwritten. Conversion adds a
    // second figure alongside it (see convertExpenses) rather than
    // replacing this one.
    amount_original: amount,
    currency_original: currency,
    basis,
    price_ref: fact ? fact.id : null,
    // Copied from the fact rather than accepted from the planner — the
    // whole point of the id indirection.
    source: fact ? fact.source || null : null,
    source_url: fact ? fact.source_url : null,
    checked_at: fact ? fact.checked_at : null,
    fx_rate: null,
    fx_checked_at: null,
  };
}

function normaliseExpenseList(list, factsById) {
  if (!Array.isArray(list)) return [];
  return list.map((raw) => normaliseExpense(raw, factsById)).filter(Boolean);
}

// Adds the trip-currency figure beside a foreign-currency original. Runs
// after totals would otherwise be summed, because adding USD to PKR is
// exactly the silent wrongness the itemisation was meant to end.
//
// A conversion that can't be done leaves the line unconverted and flags it,
// rather than guessing a rate — an unconvertible line is excluded from the
// totals below for the same reason.
async function convertExpenses(expenses, tripCurrency) {
  for (const expense of expenses) {
    if (!expense.currency || expense.currency === tripCurrency) continue;
    try {
      const converted = await fxService.convert(expense.amount_original, expense.currency_original, tripCurrency);
      if (!converted) {
        expense.fx_failed = true;
        continue;
      }
      expense.amount = converted.amount;
      expense.currency = tripCurrency;
      expense.fx_rate = converted.rate;
      expense.fx_checked_at = converted.checkedAt;
    } catch {
      expense.fx_failed = true;
    }
  }
}

function sumExpenses(expenses) {
  return expenses.reduce((total, e) => total + (e.amount || 0), 0);
}

// Stable per-expense ids, assigned once here so an edit can name a line
// unambiguously instead of relying on its position in an array — reordering
// or deleting a line would otherwise silently retarget every edit after it.
// Legs first, then days, so the order is deterministic across regenerations.
function assignExpenseIds(itinerary) {
  let n = 0;
  for (const leg of itinerary.route_legs) {
    for (const e of leg.expenses) e.id = `e${++n}`;
  }
  for (const day of itinerary.days) {
    for (const e of day.expenses) e.id = `e${++n}`;
  }
}

// Our own budget verdict always opens with this, which is what lets a
// recompute strip the previous one instead of stacking a second copy
// underneath it.
const BUDGET_WARNING_PREFIX = "This plan comes to ";

// Every sum the app shows, derived from the line items and nothing else.
// Split out of computeTotals so a hand edit re-runs EXACTLY the same
// arithmetic a generation does — two implementations of "what does this
// trip cost" would eventually disagree, which is the whole failure this
// codebase keeps guarding against.
function recomputeTotals(itinerary, tripCurrency, budgetMin = null, budgetMax = null) {
  const allExpenses = [
    ...itinerary.days.flatMap((d) => d.expenses),
    ...itinerary.route_legs.flatMap((l) => l.expenses),
  ];
  // Anything that couldn't be converted is left out of the arithmetic rather
  // than added as a raw foreign number — it still displays, in its original
  // currency, so it isn't hidden either.
  const countable = (e) => !e.fx_failed;

  for (const leg of itinerary.route_legs) {
    leg.leg_cost = sumExpenses(leg.expenses.filter(countable));
  }
  for (const day of itinerary.days) {
    const legExpenses = itinerary.route_legs
      .filter((leg) => leg.day !== null && leg.day === day.day)
      .flatMap((leg) => leg.expenses);
    // Computed, never taken from the model — including any estimated_cost
    // it sent despite being told not to.
    day.estimated_cost =
      sumExpenses(day.expenses.filter(countable)) + sumExpenses(legExpenses.filter(countable));
  }

  // budget_breakdown is a group-by rather than a second set of numbers to
  // trust. A category with no lines stays null so the UI can show "—"
  // instead of a confident zero.
  const byCategory = {};
  for (const category of EXPENSE_CATEGORIES) {
    const lines = allExpenses.filter((e) => e.category === category && countable(e));
    byCategory[category] = lines.length > 0 ? sumExpenses(lines) : null;
  }

  const countableAll = allExpenses.filter(countable);
  itinerary.budget_breakdown = {
    ...byCategory,
    total: countableAll.length > 0 ? sumExpenses(countableAll) : null,
    currency: tripCurrency,
    // Says plainly how these numbers came to exist, so nothing downstream
    // has to guess whether they were verified.
    computed_from_items: true,
    item_count: allExpenses.length,
    // True once any line has been overridden by hand, so the UI can say the
    // total is partly the traveller's own figures rather than the plan's.
    edited_by_user: allExpenses.some((e) => e.basis === "user"),
  };

  applyBudgetVerdict(itinerary, tripCurrency, budgetMin, budgetMax);
  return itinerary;
}

// THE BUDGET VERDICT IS COMPUTED HERE, never taken from the model's prose.
//
// Structured totals it sends are already discarded, but a figure embedded in
// a warning SENTENCE used to slip straight through unchecked — and it was
// wrong: "~PKR 254,000 exceeds the maximum budget of PKR 200,000" rendered
// directly above a line-item total of PKR 280,000. Its own arithmetic over
// its own expenses, off by 26,000. Two contradictory figures on one screen
// destroys trust in both.
//
// So any budget claim it authored is dropped and replaced with one derived
// from `total` — the number the app actually shows. Matching on "budget"
// plus a digit catches exactly the class that can contradict it, and leaves
// non-numeric warnings (a missing return leg, too many countries for the
// nights) untouched. Our own previous verdict is stripped by prefix so a
// recompute replaces it rather than appending a second one.
function applyBudgetVerdict(itinerary, tripCurrency, budgetMin, budgetMax) {
  const total = itinerary.budget_breakdown.total;
  itinerary.feasibility.warnings = itinerary.feasibility.warnings.filter(
    (w) => !w.startsWith(BUDGET_WARNING_PREFIX) && !(/budget/i.test(w) && /\d/.test(w))
  );

  const money = (n) => `${tripCurrency} ${Math.round(n).toLocaleString("en-US")}`;

  if (Number.isFinite(budgetMax) && budgetMax > 0 && total != null && total > budgetMax) {
    // Over budget is a real finding, not a rounding quibble — the plan costs
    // more than the traveller said they had. realistic=false is set here
    // rather than trusted from the model, which reports it inconsistently.
    itinerary.feasibility.warnings.push(
      `${BUDGET_WARNING_PREFIX}${money(total)}, about ${money(total - budgetMax)} over your maximum of ${money(budgetMax)}. Consider extending the trip, lowering the standard of accommodation, or dropping an activity.`
    );
    itinerary.feasibility.realistic = false;
  } else if (Number.isFinite(budgetMin) && budgetMin > 0 && total != null && total < budgetMin * 0.85) {
    // Coming in under isn't wrong exactly — it just isn't the trip that was
    // asked for, and a traveller looking at a thin itinerary deserves to know
    // there was room rather than wonder why. Anything within 15% of the
    // minimum counts as on target; below that is a materially different trip.
    itinerary.feasibility.warnings.push(
      `${BUDGET_WARNING_PREFIX}${money(total)}, about ${Math.round((total / budgetMin) * 100)}% of your minimum budget of ${money(budgetMin)}. There's room to travel better — faster transport, or a higher standard of stay — if you'd rather spend it.`
    );
  }
}

async function computeTotals(
  itinerary,
  tripCurrency,
  research = {},
  originCity = null,
  budgetMin = null,
  budgetMax = null
) {
  const factsById = new Map((research.facts || []).map((f) => [f.id, f]));

  // A leg's cost belongs to the day it happens on. Keeping them apart is
  // what let a travel day report a total that excluded the travel.
  itinerary.route_legs = itinerary.route_legs.map((leg) => {
    const expenses = normaliseExpenseList(leg?.expenses, factsById);
    return {
      day: toNumber(leg?.day),
      from: typeof leg?.from === "string" ? leg.from : "",
      to: typeof leg?.to === "string" ? leg.to : "",
      mode: typeof leg?.mode === "string" ? leg.mode : "",
      hours: toNumber(leg?.hours),
      why_this_mode: typeof leg?.why_this_mode === "string" ? leg.why_this_mode : "",
      expenses,
      leg_cost: 0,
    };
  });

  itinerary.days = itinerary.days.map((day) => ({
    ...day,
    day: toNumber(day?.day),
    expenses: normaliseExpenseList(day?.expenses, factsById),
  }));

  const allExpenses = [
    ...itinerary.days.flatMap((d) => d.expenses),
    ...itinerary.route_legs.flatMap((l) => l.expenses),
  ];

  // Convert BEFORE any summing. Totals are only ever added up from figures
  // already in one currency.
  await convertExpenses(allExpenses, tripCurrency);

  const countable = (e) => !e.fx_failed;

  // A missing return journey is the one omission that makes a trip look
  // affordable purely because getting home was never costed. The prompt
  // demands it; this catches the case where the model didn't comply, so the
  // gap is stated rather than silently discounted from the total.
  if (originCity && itinerary.route_legs.length > 0) {
    const normalise = (s) => String(s || "").trim().toLowerCase();
    const returnsHome = itinerary.route_legs.some((leg) => normalise(leg.to) === normalise(originCity));
    if (!returnsHome) {
      itinerary.feasibility.warnings.push(
        `The journey back to ${originCity} isn't costed in this plan, so the total is lower than the trip will actually cost.`
      );
      itinerary.feasibility.realistic = false;
    }
  }

  // Researching prices and then not using them is the worst of both states:
  // the plan looks as though it was priced against the live web when every
  // figure in it is guesswork. The planner does this intermittently — the
  // same trip produces six researched lines on one run and none on the next
  // — so the outcome is checked rather than assumed, and said out loud when
  // it goes wrong.
  const researchedCount = allExpenses.filter((e) => e.basis !== "estimate").length;
  if ((research.facts || []).length > 0 && researchedCount === 0) {
    itinerary.feasibility.warnings.push(
      "Current prices were found for this route but the plan didn't use them, so these figures are rough estimates. Regenerating usually picks them up."
    );
  }

  // Records how this trip was priced, so the UI can be honest about it
  // instead of implying research that never happened.
  itinerary.price_research = {
    facts: research.facts || [],
    sources: research.sources || [],
    checked_at: research.checkedAt || null,
    // What these facts describe, so the next generation can tell whether
    // they still apply to this trip. See getCachedResearch.
    route_key: research.routeKey || null,
    // True when this generation reused prices rather than fetching them —
    // the UI can pair it with checked_at to say how recent the figures are.
    from_cache: research.fromCache === true,
    skipped_reason: research.skippedReason || null,
    // Kept so a failed lookup can be told apart from a planner that ignored
    // good facts — the two look identical from the outside and were
    // confused for each other during testing.
    skipped_detail: research.detail || null,
    researched_item_count: researchedCount,
  };

  assignExpenseIds(itinerary);
  return recomputeTotals(itinerary, tripCurrency, budgetMin, budgetMax);
}

module.exports = {
  generateItinerary,
  buildPrompt,
  recomputeTotals,
  assignExpenseIds,
  EXPENSE_CATEGORIES,
};
