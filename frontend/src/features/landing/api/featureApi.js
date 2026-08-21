// Core Trip Service owns the landing page's feature cards (see
// schema.sql — CREATE TABLE features). Server-side only: called from
// app/(marketing)/page.jsx, a server component, so this never runs in the
// browser and needs no CORS handling.
const baseUrl = process.env.NEXT_PUBLIC_TRIP_API_URL || 'http://localhost:5004'

// Unlike destinationApi's `cache: 'no-store'` — Explore is a catalog an
// admin edits and expects to see change immediately. This is landing-page
// marketing copy: it changes rarely, every visitor sees it, and the
// landing page should be fast rather than freshly re-fetched on every
// request. A 5-minute revalidation window is the middle ground.
export async function fetchFeatures() {
  const response = await fetch(`${baseUrl}/features`, { next: { revalidate: 300 } })
  const payload = await response.json().catch(() => ({}))
  if (!response.ok || payload.success === false) {
    throw new Error(payload.message || 'Could not reach Core Trip Service for features.')
  }
  return payload.data
}
