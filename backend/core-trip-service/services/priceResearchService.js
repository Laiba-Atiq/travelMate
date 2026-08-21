// Grounded price research: the ONLY thing in this codebase allowed to
// author provenance.
//
// Three providers, each doing what it is actually good at:
//   Tavily  — searches the live web and returns real pages with real URLs.
//             Chosen over Gemini's Google Search grounding because that
//             requires a billing account: measured on this project's own
//             key, a plain Gemini call returns 200 while the same call with
//             google_search returns 429 RESOURCE_EXHAUSTED on the very
//             first request. Tavily's free tier is 1,000 credits a month
//             with no card, so overage is impossible by construction.
//   Gemini  — reads those pages and extracts structured price facts. Used
//             UNGROUNDED, which is free and works on a card-free key. It is
//             a reader here, not a researcher.
//   Groq    — plans the trip from the facts (see aiService). Never sees the
//             web at all.
//
// CRITICAL — NEITHER MODEL MAY AUTHOR A SOURCE. A fabricated citation is
// worse than none because it looks verified. So provenance flows one way
// only: Tavily returns pages, each gets an id here, and the extractor cites
// that id. It never writes a URL. A fact citing an id that wasn't in the
// search results is dropped outright rather than kept unsourced — if the
// extractor is inventing citations, its amounts aren't trustworthy either.
// The same indirection then repeats one layer down: aiService hands facts
// to the planner as pf1..pfN, the planner cites those ids, and a citation
// that doesn't resolve is demoted back to an estimate.
//
// Everything here is best-effort. No key, no quota, network failure or a
// malformed reply all return `{ facts: [] }` with a reason, and planning
// continues on unresearched estimates with the itinerary saying so. A trip
// that can't be priced accurately is still worth planning; one that
// silently claims accuracy it doesn't have is not.

const TAVILY_URL = "https://api.tavily.com/search";
const GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta/models";
// Flash, and deliberately WITHOUT the google_search tool — see above.
// gemini-2.5-flash was the first choice and the API rejected it with "no
// longer available to new users", naming 3.6 as its replacement.
const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-3.6-flash";

// Each basic Tavily search costs 1 credit against 1,000/month, so this caps
// what one generation can spend. Ordered by importance below: transport
// dominates a trip's cost and is what the model gets most wrong, so hops
// are queried before hotels and extras.
const MAX_SEARCHES = 6;
const RESULTS_PER_SEARCH = 4;
// Tavily returns substantial page content; trimmed so the extraction prompt
// stays a sane size across six searches.
const CONTENT_CHARS = 700;
const MAX_FACTS = 14;
const TAVILY_TIMEOUT_MS = 20000;
// 45s was too tight: four of five consecutive runs aborted on timeout while
// the model was busy, and a fifth came back 503 "high demand". Extraction
// reads a dozen pages, so it is legitimately slow — the cost of giving up
// early is an itinerary priced entirely on guesswork, which is far worse
// than waiting.
const GEMINI_TIMEOUT_MS = 90000;
// Overload and rate-limit responses are transient by definition. One retry
// after a short pause converts most of them into a successful lookup; more
// than one would just delay a generation that is already slow.
const GEMINI_RETRY_DELAY_MS = 4000;

// How much weight a figure deserves. "promotional" exists specifically
// because tour-package pages quote partial or discounted numbers that read
// like fares and are not — the planner is told to distrust them.
const SOURCE_KINDS = ["official", "aggregator", "editorial", "promotional"];

const FACT_KINDS = [
  "transport_air",
  "transport_road",
  "transport_rail",
  "accommodation",
  "food",
  "activity",
  "fuel",
];

function isHttpUrl(value) {
  if (typeof value !== "string") return false;
  try {
    const u = new URL(value.trim());
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}

// Queries are derived from the trip itself rather than a fixed list, which
// is what lets this cover any route instead of a hardcoded price table that
// could only ever describe the seeded destinations.
function buildQueries(trip) {
  const places = Array.isArray(trip.destinations) ? trip.destinations.filter(Boolean) : [];
  const origin = trip.origin_city || null;
  const country = trip.country || "";
  const year = new Date().getFullYear();

  const chain = [origin, ...places, origin].filter(Boolean);
  const hops = [];
  for (let i = 0; i < chain.length - 1; i++) {
    if (chain[i] && chain[i + 1] && chain[i] !== chain[i + 1]) hops.push([chain[i], chain[i + 1]]);
  }

  // Deduplicated: an out-and-back trip would otherwise search A→B and B→A
  // separately for what is effectively the same fare.
  const seen = new Set();
  const uniqueHops = [];
  for (const [from, to] of hops) {
    const key = [from.toLowerCase(), to.toLowerCase()].sort().join("|");
    if (seen.has(key)) continue;
    seen.add(key);
    uniqueHops.push([from, to]);
  }

  // Air and road are searched SEPARATELY. A single "travel cost, bus fare
  // and flight price" query reads as trip-planning intent and returns tour
  // operators, whose "by air" figures are promotional package components
  // rather than bookable fares — that is exactly how a Lahore→Gilgit flight
  // came back at PKR 11,500 when real one-way fares run 38,000–75,000.
  // Naming the airline and the words "ticket price" pulls fare pages
  // instead of itinerary marketing.
  const queries = [];
  for (const [from, to] of uniqueHops) {
    queries.push({ kindHint: "transport_air", text: `${from} to ${to} flight ticket price one way airfare ${year}` });
    queries.push({ kindHint: "transport_road", text: `${from} to ${to} bus ticket fare price ${year}` });
  }

  // Interleaved so a multi-destination trip still gets fuel and lodging
  // before the credit cap cuts it off — pushing them after every hop meant
  // a three-stop trip never priced a hotel at all.
  const extras = [];
  if (country) extras.push({ kindHint: "fuel", text: `petrol price per litre in ${country} today` });
  for (const place of places) {
    extras.push({ kindHint: "accommodation", text: `${place} hotel room rate per night ${year}` });
  }

  const ordered = [];
  const firstHopQueries = queries.splice(0, 2);
  ordered.push(...firstHopQueries, ...extras.splice(0, 2), ...queries, ...extras);

  return ordered.slice(0, MAX_SEARCHES);
}

// Tavily validates `country` against its own list and rejects anything else
// with a 400 — which killed research outright for a Türkiye trip, since it
// expects "Turkey". The endonyms are exactly the names a catalogue is likely
// to use (Türkiye is one of the five seeded countries), so they are mapped
// rather than left to fail.
const COUNTRY_ALIASES = {
  türkiye: "Turkey",
  turkiye: "Turkey",
  "côte d'ivoire": "Ivory Coast",
  czechia: "Czech Republic",
  "united states of america": "United States",
  uae: "United Arab Emirates",
  uk: "United Kingdom",
  "south korea": "Korea, Republic of",
};

function normaliseCountry(country) {
  if (!country) return null;
  const key = String(country).trim().toLowerCase();
  return COUNTRY_ALIASES[key] || String(country).trim();
}

async function tavilySearch(query, country) {
  const body = {
    query,
    search_depth: "basic", // 1 credit; "advanced" costs 2
    max_results: RESULTS_PER_SEARCH,
    include_answer: false, // we want the pages, not a synthesis to trust
    include_raw_content: false,
  };

  // Bias results toward the country the trip is actually in. Nothing here is
  // Pakistan-specific — a Türkiye trip searches Turkish routes and should
  // reach Turkish operators, not English-language tourist round-ups, which
  // skew promotional. Sent only when the trip names a country, so a
  // multi-country trip or one with no country set is unaffected.
  const normalised = normaliseCountry(country);
  if (normalised) body.country = normalised;

  const send = async (payload) =>
    fetch(TAVILY_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.TAVILY_API_KEY}`,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(TAVILY_TIMEOUT_MS),
    });

  let response = await send(body);

  // The country is a relevance hint, not a requirement. If Tavily doesn't
  // recognise the name even after aliasing, drop it and search anyway —
  // slightly less locally-weighted results beat no prices at all, which is
  // what a hard failure here produced.
  if (response.status === 400 && body.country) {
    const { country: _dropped, ...withoutCountry } = body;
    response = await send(withoutCountry);
  }

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`tavily_http_${response.status}: ${detail.slice(0, 200)}`);
  }
  const data = await response.json();
  return Array.isArray(data.results) ? data.results : [];
}

// Runs the searches and returns one deduplicated, id'd pool of pages. The
// ids are what the extractor is allowed to cite.
async function gatherSources(queries, country) {
  const byUrl = new Map();
  const errors = [];

  const settled = await Promise.allSettled(queries.map((q) => tavilySearch(q.text, country)));
  settled.forEach((outcome, i) => {
    if (outcome.status === "rejected") {
      errors.push(outcome.reason?.message || "unknown");
      return;
    }
    for (const result of outcome.value) {
      if (!isHttpUrl(result?.url) || byUrl.has(result.url)) continue;
      byUrl.set(result.url, {
        url: result.url,
        title: typeof result.title === "string" ? result.title.slice(0, 120) : null,
        content: typeof result.content === "string" ? result.content.slice(0, CONTENT_CHARS) : "",
        queried: queries[i].text,
      });
    }
  });

  const sources = [...byUrl.values()].map((s, i) => ({ ...s, id: `s${i + 1}` }));
  return { sources, errors };
}

function buildExtractionPrompt(trip, sources) {
  const cur = trip.currency || "PKR";
  const block = sources
    .map((s) => `[${s.id}] ${s.title || "(untitled)"}\nsearched: ${s.queried}\n${s.content}`)
    .join("\n\n");

  return `You are extracting travel prices from web search results. Below are pages found today for a trip from ${trip.origin_city || "an unspecified origin"} to ${(trip.destinations || []).join(", ") || "an unspecified destination"}.

${block}

Extract every concrete price you can find that would help cost this trip: fares between places (air and road separately), hotel rates per night, fuel price per litre, typical meal cost.

Rules:
- Use ONLY figures that actually appear in the text above. Do not add prices from your own knowledge.
- "source_id" MUST be the bracketed id of the page the figure came from. Never invent one.
- Report the currency the page used. Do NOT convert.
- If the pages contain no usable price, return {"facts": []}. That is a valid answer.
- Amounts must be plain numbers: no symbols, no commas, no ranges.

JUDGE THE SOURCE. Set "source_kind":
- "official"    government/operator rate pages, fuel regulators, airline sites
- "aggregator"  booking or fare-comparison sites listing live prices
- "editorial"   news, independent blogs, forum posts
- "promotional" tour operators and package sellers
A promotional page advertising a package is NOT a fare. Those pages routinely
quote a discounted or partial figure to make a package look cheap, and taking
them at face value has already produced a flight price a third of the real
one. Only report a promotional figure when nothing better covers that item,
and always mark it "promotional".

CURRENCY MUST BE THE ONE SHOWN NEXT TO THE FIGURE. Booking and fare sites
localise prices, so a page can display a currency belonging to neither the
traveller nor the destination. If the currency beside a number is not the
destination's own, nor a major international one (USD, EUR, GBP, AED), it is
a localisation artefact — skip that figure entirely rather than reporting it.
A right number with the wrong currency code is worse than no number, because
it will be converted and silently become nonsense.

THE UNIT MUST MATCH WHAT THE FIGURE COVERS. "PKR 2,500 for food during the
journey" is not a per-meal price, and a whole overnight coach fare is not a
per-night accommodation rate. If a figure covers a whole trip or a whole
stay, say so in the unit and label. Do not force it into a per-unit slot it
doesn't fit.

PRICE HIGH, NOT LOW. When a page gives a range, or pages disagree, use the
UPPER end and say so in the label. This is deliberate: a traveller who
budgets too much has spare money, one who budgets too little is stranded
mid-trip. Never average a cheap promotional figure against a realistic one —
prefer the realistic one and drop the other.
Put the observed spread in "amount_low" and "amount_high" when the page shows
one, so the planner can see how uncertain the figure is.

Return ONLY JSON, no markdown fences:
{
  "facts": [
    {
      "label": "short description, e.g. Lahore to Gilgit one-way bus fare",
      "kind": "one of: ${FACT_KINDS.join(", ")}",
      "amount": 0,
      "amount_low": null,
      "amount_high": null,
      "currency": "ISO code used by the page",
      "unit": "per person one way | per night | per litre | per meal",
      "source_kind": "official | aggregator | editorial | promotional",
      "source_id": "s1"
    }
  ]
}

At most ${MAX_FACTS} facts, preferring transport and fuel over extras. Trip currency is ${cur} for reference only — still report what the page said.`;
}

// Grounding-free Gemini still wraps JSON in prose or fences often enough
// that extraction has to be tolerant.
function extractJson(text) {
  if (!text) return null;
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const candidate = fenced ? fenced[1] : text;
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  if (start === -1 || end <= start) return null;
  try {
    return JSON.parse(candidate.slice(start, end + 1));
  } catch {
    return null;
  }
}

// Retries once on the failures that are known to be temporary — an
// overloaded model (503), a per-minute cap (429), or a timeout while the
// service is slow. A 400 or a 404 means the request itself is wrong and
// retrying it would only waste another call.
async function extractFacts(trip, sources) {
  try {
    return await extractFactsOnce(trip, sources);
  } catch (err) {
    const transient = /_(429|500|502|503|504)|timeout|aborted/i.test(err.message || "");
    if (!transient) throw err;
    await new Promise((r) => setTimeout(r, GEMINI_RETRY_DELAY_MS));
    return extractFactsOnce(trip, sources);
  }
}

async function extractFactsOnce(trip, sources) {
  const response = await fetch(
    `${GEMINI_BASE}/${GEMINI_MODEL}:generateContent?key=${encodeURIComponent(process.env.GEMINI_API_KEY)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      // No `tools` — ungrounded on purpose. Reading, not searching.
      body: JSON.stringify({
        contents: [{ parts: [{ text: buildExtractionPrompt(trip, sources) }] }],
        generationConfig: { temperature: 0.1 },
      }),
      signal: AbortSignal.timeout(GEMINI_TIMEOUT_MS),
    }
  );

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`gemini_http_${response.status}: ${detail.slice(0, 200)}`);
  }

  const data = await response.json();
  const text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text).filter(Boolean).join("\n");
  const parsed = extractJson(text);
  return parsed && Array.isArray(parsed.facts) ? parsed.facts : null;
}

// Where the citation is enforced. A fact whose source_id isn't one of the
// pages we actually fetched is discarded, not kept unsourced — an extractor
// inventing citations has also stopped being trustworthy about amounts.
function resolveFacts(rawFacts, sources, checkedAt) {
  const byId = new Map(sources.map((s) => [s.id, s]));
  const out = [];

  for (const raw of rawFacts) {
    if (!raw || typeof raw !== "object") continue;
    const amount = Number(raw.amount);
    if (!Number.isFinite(amount) || amount <= 0) continue;

    const currency =
      typeof raw.currency === "string" && /^[A-Za-z]{3}$/.test(raw.currency.trim())
        ? raw.currency.trim().toUpperCase()
        : null;
    if (!currency) continue;

    const source = byId.get(typeof raw.source_id === "string" ? raw.source_id.trim() : "");
    if (!source) continue;

    const low = Number(raw.amount_low);
    const high = Number(raw.amount_high);

    out.push({
      id: `pf${out.length + 1}`,
      label: typeof raw.label === "string" ? raw.label.trim().slice(0, 120) : "",
      kind: FACT_KINDS.includes(raw.kind) ? raw.kind : "other",
      amount,
      amount_low: Number.isFinite(low) && low > 0 ? low : null,
      amount_high: Number.isFinite(high) && high > 0 ? high : null,
      currency,
      unit: typeof raw.unit === "string" ? raw.unit.trim().slice(0, 40) : "",
      source_kind: SOURCE_KINDS.includes(raw.source_kind) ? raw.source_kind : "editorial",
      // Taken from the page Tavily returned, never from the model.
      source: source.title || new URL(source.url).hostname,
      source_url: source.url,
      checked_at: checkedAt,
    });

    if (out.length >= MAX_FACTS) break;
  }

  return suppressPromotional(out);
}

// Telling the planner to distrust promotional figures wasn't enough — it
// still cited a "BOOK - 20% OFF" package page quoting a Lahore→Gilgit flight
// at PKR 11,000 while Skyscanner and Google Flights fares sat in the same
// list, because the cheap one "fit the budget". A prompt rule is advice; this
// is the guarantee.
//
// Within each kind of cost, a promotional figure is dropped outright when any
// non-promotional source covers the same kind. It survives only when nothing
// better was found, where a package price beats no price at all — and it
// stays tagged, so both the planner and the traveller can see what it is.
function suppressPromotional(facts) {
  const trustworthyKinds = new Set(facts.filter((f) => f.source_kind !== "promotional").map((f) => f.kind));

  const kept = facts.filter((f) => f.source_kind !== "promotional" || !trustworthyKinds.has(f.kind));

  // Ids must stay contiguous and must match what the planner is shown, or a
  // cited id could point at a fact that was filtered out.
  return kept.map((f, i) => ({ ...f, id: `pf${i + 1}` }));
}

async function researchPrices(trip) {
  if (!process.env.TAVILY_API_KEY) {
    return { facts: [], sources: [], checkedAt: null, skippedReason: "no_tavily_key" };
  }
  if (!process.env.GEMINI_API_KEY) {
    return { facts: [], sources: [], checkedAt: null, skippedReason: "no_gemini_key" };
  }

  const checkedAt = new Date().toISOString();
  const queries = buildQueries(trip);
  if (queries.length === 0) {
    return { facts: [], sources: [], checkedAt: null, skippedReason: "nothing_to_research" };
  }

  try {
    const { sources, errors } = await gatherSources(queries, trip.country || null);
    if (sources.length === 0) {
      return {
        facts: [],
        sources: [],
        checkedAt: null,
        skippedReason: "no_search_results",
        detail: errors.join(" | ").slice(0, 300) || undefined,
      };
    }

    const rawFacts = await extractFacts(trip, sources);
    if (!rawFacts) {
      return { facts: [], sources: [], checkedAt: null, skippedReason: "unparseable_extraction" };
    }

    const facts = resolveFacts(rawFacts, sources, checkedAt);

    return {
      facts,
      // Everything consulted, whether or not a price came out of it — the
      // audit trail for how these numbers were arrived at.
      sources: sources.map((s) => ({ url: s.url, title: s.title })),
      checkedAt,
      skippedReason: facts.length === 0 ? "no_usable_facts" : null,
      searchCount: queries.length,
    };
  } catch (err) {
    // Timeouts and upstream failures are expected operating conditions
    // here, not bugs — planning proceeds without research.
    return { facts: [], sources: [], checkedAt: null, skippedReason: "request_failed", detail: err.message?.slice(0, 300) };
  }
}

module.exports = { researchPrices, buildQueries, buildExtractionPrompt };
