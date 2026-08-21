import { destinationApi } from '@/features/destinations/api/destinationApi'
import { withCovers } from '@/lib/coverPhoto'
import { CountryCard } from '@/features/destinations/components/CountryCard'
import { DestinationCard } from '@/features/destinations/components/DestinationCard'
import { ExploreSearch } from '@/features/destinations/components/ExploreSearch'
import { ServiceError } from '@/features/destinations/components/ServiceError'

export const metadata = { title: 'Search — Explore — TravelMate' }

// Global search: no country has to be chosen first. Results come back typed
// because the two kinds go to different screens — a country hit opens that
// Country Explorer, a destination hit opens that Destination Detail.
export default async function ExploreSearchPage({ searchParams }) {
  const { q, trip: tripId } = await searchParams
  const query = (q || '').trim()

  let results = null
  let failure = null

  if (query.length >= 2) {
    try {
      results = await destinationApi.search(query)
    } catch (err) {
      failure = err.message
    }
  }

  const countries = withCovers(results?.countries)
  const destinations = withCovers(results?.destinations)
  const total = countries.length + destinations.length

  return (
    <main className="mx-auto max-w-6xl px-5 pb-24 pt-12 sm:px-8 sm:pt-16">
      <p className="eyebrow">Search</p>
      <h1 className="font-display text-3xl tracking-tight sm:text-5xl">
        {query ? <>Results for “{query}”</> : 'Search destinations'}
      </h1>

      <div className="mt-7">
        <ExploreSearch defaultValue={query} autoFocus={!query} />
      </div>

      {failure && (
        <div className="mt-14">
          <ServiceError message={failure} />
        </div>
      )}

      {!failure && query.length < 2 && (
        <p className="mt-10 text-sm text-[var(--muted)]">Type at least two characters to search.</p>
      )}

      {!failure && query.length >= 2 && total === 0 && (
        <p className="mt-10 text-sm text-[var(--muted)]">
          Nothing matched “{query}”. Try a country, or a place like Hunza or Kyoto.
        </p>
      )}

      {countries.length > 0 && (
        <section className="mt-12">
          <h2 className="mb-5 text-[10px] font-bold uppercase tracking-[2.4px] text-[var(--brown)]">Countries</h2>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {countries.map((entry) => (
              <CountryCard key={entry.country} entry={entry} />
            ))}
          </div>
        </section>
      )}

      {destinations.length > 0 && (
        <section className="mt-12">
          <h2 className="mb-5 text-[10px] font-bold uppercase tracking-[2.4px] text-[var(--brown)]">Destinations</h2>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {destinations.map((destination) => (
              <DestinationCard key={destination.id} destination={destination} tripId={tripId} />
            ))}
          </div>
        </section>
      )}
    </main>
  )
}
