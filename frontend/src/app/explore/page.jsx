import { destinationApi } from '@/features/destinations/api/destinationApi'
import { withCovers } from '@/lib/coverPhoto'
import { CountryCard } from '@/features/destinations/components/CountryCard'
import { ExploreSearch } from '@/features/destinations/components/ExploreSearch'
import { ServiceError } from '@/features/destinations/components/ServiceError'

// The Explore landing. Country-first by design: this page answers "where
// could I go?" and nothing else — it does not order destinations, work out
// what is near what, or let you pick several countries at once. That all
// belongs to Plan a Trip and the AI planner.
export default async function ExplorePage({ searchParams }) {
  // Entry point when the wizard opens Explore in a new tab.
  const { trip: tripId } = await searchParams
  let countries = []
  let failure = null

  try {
    countries = withCovers(await destinationApi.countries())
  } catch (err) {
    failure = err.message
  }

  return (
    <main className="mx-auto max-w-6xl px-5 pb-24 pt-12 sm:px-8 sm:pt-16">
      <p className="eyebrow">Where next</p>
      <h1 className="font-display text-4xl tracking-tight sm:text-6xl">Explore destinations</h1>
      <p className="mt-4 max-w-lg text-sm leading-7 text-[var(--muted)]">
        A considered collection of places to pause, wander, taste and remember. Start with a country, or search for somewhere by name.
      </p>

      <div className="mt-8">
        <ExploreSearch tripId={tripId} />
      </div>

      {failure ? (
        <div className="mt-16">
          <ServiceError message={failure} />
        </div>
      ) : (
        <section className="mt-14">
          <h2 className="mb-5 text-[10px] font-bold uppercase tracking-[2.4px] text-[var(--brown)]">
            {countries.length} {countries.length === 1 ? 'country' : 'countries'}
          </h2>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {countries.map((entry) => (
              <CountryCard key={entry.country} entry={entry} tripId={tripId} />
            ))}
          </div>
        </section>
      )}
    </main>
  )
}
