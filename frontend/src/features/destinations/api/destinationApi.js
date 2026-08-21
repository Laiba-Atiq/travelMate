// Core Trip Service owns the destinations catalog. Browsing is public, so
// none of these send a token — see backend/core-trip-service/routes/destinationRoutes.js.
const baseUrl = process.env.NEXT_PUBLIC_TRIP_API_URL || 'http://localhost:5004'

// Every service replies { success, message, data }, so callers only ever
// want `data`. A thrown Error carries the API's own message where there is
// one, which is what the pages surface to the user.
async function get(path) {
  const response = await fetch(`${baseUrl}${path}`, { cache: 'no-store' })
  const payload = await response.json().catch(() => ({}))
  if (!response.ok || payload.success === false) {
    const err = new Error(payload.message || 'Could not reach the destinations service.')
    // Carried through so a page can tell "no such country" (404) apart from
    // "the service is down" (fetch threw, or 500) and say the right thing.
    err.status = response.status
    throw err
  }
  return payload.data
}

const query = (params) => {
  const search = new URLSearchParams(Object.entries(params).filter(([, value]) => value)).toString()
  return search ? `?${search}` : ''
}

export const destinationApi = {
  // Explore landing — one entry per country, with a count and a cover photo.
  countries: () => get('/destinations/countries'),

  // Country Explorer — that country's destinations AND its available
  // category filters in a single call, so the filter bar always matches
  // what is actually on the page.
  countryExplorer: (country, category) =>
    get(`/destinations/countries/${encodeURIComponent(country)}${query({ category })}`),

  // Global search across countries and destinations. Results are typed
  // because they navigate to different screens.
  search: (q) => get(`/destinations/search${query({ q })}`),

  byId: (id) => get(`/destinations/${encodeURIComponent(id)}`),
}
