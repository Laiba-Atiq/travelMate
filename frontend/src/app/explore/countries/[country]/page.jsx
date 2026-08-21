import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ChevronLeft } from 'lucide-react'
import { destinationApi } from '@/features/destinations/api/destinationApi'
import { withCovers } from '@/lib/coverPhoto'
import { DestinationCard } from '@/features/destinations/components/DestinationCard'
import { CategoryFilterBar } from '@/features/destinations/components/CategoryFilterBar'
import { ServiceError } from '@/features/destinations/components/ServiceError'

export async function generateMetadata({ params }) {
  const { country } = await params
  return { title: `${decodeURIComponent(country)} — Explore — TravelMate` }
}

// The Country Explorer. One request returns both this country's
// destinations and the category filters that apply to it, because the bar
// and the cards are the same screen and the bar must reflect this country
// rather than the global category list.
export default async function CountryExplorerPage({ params, searchParams }) {
  const { country } = await params
  // `trip` is present when Explore was opened from the Plan a Trip wizard.
  // It travels with every link and enables the Add-to-trip action.
  const { category, trip: tripId } = await searchParams
  const name = decodeURIComponent(country)

  let explorer = null
  let failure = null

  try {
    explorer = await destinationApi.countryExplorer(name, category)
  } catch (err) {
    if (err.status === 404) notFound()
    failure = err.message
  }

  if (failure) {
    return (
      <main className="mx-auto max-w-6xl px-5 py-20 sm:px-8">
        <ServiceError message={failure} />
      </main>
    )
  }

  const destinations = withCovers(explorer.destinations)

  return (
    <main className="mx-auto max-w-6xl px-5 pb-24 pt-10 sm:px-8 sm:pt-14">
      <Link href="/explore" className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--sage-deep)] transition hover:text-[var(--brown)]">
        <ChevronLeft size={15} /> All countries
      </Link>

      <div className="mt-5 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow mb-2">Country explorer</p>
          <h1 className="font-display text-4xl tracking-tight sm:text-6xl">{explorer.country}</h1>
        </div>
        <p className="text-xs font-semibold uppercase tracking-[1.6px] text-[var(--muted)]">
          {explorer.destination_count} {explorer.destination_count === 1 ? 'destination' : 'destinations'}
        </p>
      </div>

      <div className="mt-8">
        <CategoryFilterBar country={explorer.country} categories={explorer.categories} active={explorer.active_category} />
      </div>

      {destinations.length === 0 ? (
        // Only reachable via a hand-typed ?category= that this country has
        // no rows for — the filter bar itself never offers an empty one.
        <p className="mt-14 text-sm text-[var(--muted)]">
          Nothing in {explorer.country} is tagged “{explorer.active_category}” yet.
        </p>
      ) : (
        <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {destinations.map((destination) => (
            <DestinationCard key={destination.id} destination={destination} tripId={tripId} />
          ))}
        </div>
      )}
    </main>
  )
}
