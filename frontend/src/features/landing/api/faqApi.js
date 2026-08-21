// Core Trip Service owns the landing page's FAQ entries (see schema.sql —
// CREATE TABLE faqs). Server-side only: called from
// app/(marketing)/page.jsx, a server component, so this never runs in the
// browser and needs no CORS handling.
const baseUrl = process.env.NEXT_PUBLIC_TRIP_API_URL || 'http://localhost:5004'

// Same 5-minute revalidation as featureApi: landing-page copy changes
// rarely, every visitor sees it, and the page should be fast rather than
// re-fetched on every request.
export async function fetchFaqs() {
  const response = await fetch(`${baseUrl}/faqs`, { next: { revalidate: 300 } })
  const payload = await response.json().catch(() => ({}))
  if (!response.ok || payload.success === false) {
    throw new Error(payload.message || 'Could not reach Core Trip Service for FAQs.')
  }
  return payload.data
}
