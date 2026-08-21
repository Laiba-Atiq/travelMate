import Link from 'next/link'
import { CoverFrame } from './CoverFrame'
import { AddToTripButton } from './AddToTripButton'

// One browsable place. Never a single landmark — individual monuments live
// in the destination's must_do_activities, not in this grid. See the
// GRANULARITY note at the top of seed-destinations.sql.
//
// `tripId` is present only when Explore was opened from the Plan a Trip
// wizard, which passes it through as ?trip=. It's threaded down to the link
// as well, so opening a destination from here keeps the trip in context and
// the detail page can offer the same action.
export function DestinationCard({ destination, tripId }) {
  const categories = destination.categories || []
  const href = tripId
    ? `/explore/destinations/${destination.id}?trip=${encodeURIComponent(tripId)}`
    : `/explore/destinations/${destination.id}`
  return (
    <Link
      href={href}
      className="group flex flex-col overflow-hidden rounded-2xl border border-[#e0d4c0] bg-[var(--ivory)] shadow-[0_10px_28px_rgba(97,76,51,.08)] transition hover:-translate-y-1 hover:shadow-[0_18px_44px_rgba(97,76,51,.16)]"
    >
      <CoverFrame cover={destination.cover} alt={destination.name} />
      <div className="flex flex-1 flex-col gap-2 px-4 py-4">
        <h3 className="font-display text-xl leading-tight tracking-tight">{destination.name}</h3>
        {destination.description && (
          <p className="line-clamp-2 text-xs leading-5 text-[var(--muted)]">{destination.description}</p>
        )}
        {/* Only the first two — a third row of chips pushes the cards out of
            alignment, and the full list is on the detail page anyway. */}
        <div className="mt-auto flex flex-wrap gap-1.5 pt-1">
          {categories.slice(0, 2).map((category) => (
            <span key={category} className="rounded-full bg-[#efe6d7] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[1px] text-[#7b6047]">
              {category}
            </span>
          ))}
          {categories.length > 2 && (
            <span className="rounded-full px-1.5 py-1 text-[10px] font-semibold text-[var(--muted)]">+{categories.length - 2}</span>
          )}
        </div>
        {/* Inside the Link on purpose — the button stops propagation itself,
            so the whole card stays one target for opening the destination
            while this one action peels off. Renders nothing without a
            tripId, so plain browsing is unchanged. */}
        <AddToTripButton tripId={tripId} destinationName={destination.name} className="pt-3" />
      </div>
    </Link>
  )
}
