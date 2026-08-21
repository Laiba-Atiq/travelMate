export const navigation = [
  { label: 'Destinations', href: '#destinations' },
  { label: 'Features', href: '#features' },
  { label: 'FAQ', href: '#faq' },
  { label: 'About', href: '#contact' },
]

// FALLBACK ONLY — not the source of truth. The feature cards are Core Trip
// Service's `features` table now (see schema.sql / seed-features.sql), fetched
// server-side in app/(marketing)/page.jsx. This exists purely so the
// landing page still renders something if that service is unreachable,
// same principle as exploreCountries below. Shaped identically to a DB row
// (icon_name string, not a component) so LandingPage has exactly one
// rendering path regardless of which one it received.
export const fallbackFeatures = [
  { id: 'f1', title: 'AI Trip Planner', description: 'Get a personalized, day-by-day itinerary with budget breakdown, generated in seconds from your destination, style, and restrictions.', icon_name: 'Sparkles' },
  { id: 'f5', title: 'Trip Dashboard', description: 'All your upcoming, past, and draft trips in one place — downloadable as a PDF.', icon_name: 'MapPinned' },
  { id: 'f6', title: 'Destination Explorer', description: 'Browse destinations with must-do activities and real traveler reviews.', icon_name: 'Compass' },
]

// The landing page's country belt. Deliberately hand-listed rather than
// fetched from Core Trip Service: this is a marketing teaser built around
// hand-picked portrait photography in /public/cover-photos, and the landing
// page must still render if the backend is down. The real, data-driven
// country list lives on /explore.
//
// `name` must match destinations.country exactly — it is what the Country
// Explorer route looks up. `slug` only picks the image file.
export const exploreCountries = [
  { name: 'Pakistan', slug: 'pakistan' },
  { name: 'Türkiye', slug: 'turkiye' },
  { name: 'Japan', slug: 'japan' },
  { name: 'Switzerland', slug: 'switzerland' },
  { name: 'Italy', slug: 'italy' },
]

// FALLBACK ONLY — not the source of truth. The FAQ entries are Core Trip
// Service's `faqs` table (see schema.sql / seed-faqs.sql), fetched
// server-side in app/(marketing)/page.jsx. This exists purely so the
// landing page still renders something if that service is unreachable,
// same principle as fallbackFeatures above. Shaped identically to a DB row.
export const fallbackFaqs = [
  { id: 'q1', question: 'What is TravelMate?', answer: 'TravelMate turns a rough idea into a real, day-by-day trip plan. Tell it where you are setting off from, where you would like to go, your dates and what you can spend, and it builds an itinerary shaped around all of it — including what each day is likely to cost. You can also browse the destination library first if you are still deciding where to go.' },
  { id: 'q2', question: 'How does the trip planner work?', answer: 'Eight short steps: solo or group, where you are going, your dates, who is travelling, your budget, the things you enjoy, and anything the plan needs to work around — dietary needs, accessibility, or whatever else matters. The planner then orders your destinations by real geography, allows honest travel time between them, and returns a day-by-day plan with every cost broken out as its own line rather than a lump sum.' },
  { id: 'q3', question: 'Are the prices in my plan real?', answer: 'Where we can find them, yes. Before planning, TravelMate searches the live web for actual fares, nightly rates and fuel prices on your route, and builds the plan from those figures. Anything taken from a real source is labelled and linked so you can check it yourself, and everything else is clearly marked an estimate. Totals are always added up from the individual lines, never asserted.' },
  { id: 'q4', question: 'Can I change the plan once it is generated?', answer: 'Yes. While a trip is still a draft you can reword any part of any day, correct or delete any cost line, and the totals recalculate from whatever is left. You can also regenerate the whole plan from scratch, though that replaces your edits. Once you are happy, finalize the trip and it moves to your dashboard, where any trip can be downloaded as a PDF.' },
]
