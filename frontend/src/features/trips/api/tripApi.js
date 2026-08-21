import { authFetch } from '@/lib/authFetch'

// Core Trip Service, authenticated routes. Unlike the destinations API
// these run in the BROWSER, because the JWT lives in localStorage and a
// server component cannot read it — which is also why CORS matters here
// (core-trip-service/server.js enables it).
//
// No token argument here anymore — authFetch reads the current one out of
// localStorage itself, and transparently renews it on a 401 rather than
// callers needing to pass a value that might already be stale by the time
// this runs.
const baseUrl = process.env.NEXT_PUBLIC_TRIP_API_URL || 'http://localhost:5004'

export const tripApi = {
  // Every trip in one call. The Dashboard groups them by status on the
  // client rather than making four category requests for one screen.
  list: () => authFetch(`${baseUrl}/trips`),
  byId: (id) => authFetch(`${baseUrl}/trips/${encodeURIComponent(id)}`),
  // Plan a Trip step 1 — POST /trips { trip_type } creates the draft row.
  // Every step after this one is `update`, against the same id.
  create: (data) => authFetch(`${baseUrl}/trips`, { method: 'POST', body: JSON.stringify(data) }),
  // Every wizard step after Trip Type saves through here — a whitelist on
  // the backend (tripService.EDITABLE_FIELDS) decides what's actually
  // writable; this just PATCHes whatever the step passes.
  update: (id, data) => authFetch(`${baseUrl}/trips/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(data) }),
  // Creator-only on the backend (getOwnedTrip).
  // Creator-only. `selected_activities` is transient input, not a column —
  // it's folded into the AI prompt for this one generation and never
  // persisted (see CLAUDE.md on why trips.selected_activities stays
  // deleted). Re-running replaces itinerary_json wholesale.
  generateItinerary: (id, data = {}) =>
    authFetch(`${baseUrl}/trips/${encodeURIComponent(id)}/generate-itinerary`, { method: 'POST', body: JSON.stringify(data) }),
  // Review-and-edit on the last wizard page: day text and packing list
  // only. The backend rejects this once the trip leaves 'draft', so the UI
  // stops offering it at the same point.
  updateItinerary: (id, data) =>
    authFetch(`${baseUrl}/trips/${encodeURIComponent(id)}/itinerary`, { method: 'PATCH', body: JSON.stringify(data) }),
  // The one ending a trip has: draft becomes planned. Refuses without an
  // itinerary, so it isn't offered before one exists.
  finalizePlan: (id) => authFetch(`${baseUrl}/trips/${encodeURIComponent(id)}/finalize-plan`, { method: 'POST' }),
  // The selectable-chip vocabularies the wizard renders (interests,
  // accommodation_preference, age_groups) — served from the
  // backend so the UI can never offer a value the API would reject. Above
  // /trips/:id on the backend's own router for the same reason "planner-
  // options" doesn't get swallowed as an :id there either.
  plannerOptions: () => authFetch(`${baseUrl}/trips/planner-options`),
}
