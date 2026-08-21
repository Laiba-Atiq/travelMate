import Link from 'next/link'
import { RotatingBelt } from '@/components/ui/RotatingBelt'
import { CoverFrame } from '@/features/destinations/components/CoverFrame'

// One rotating belt per trip category (Ongoing/Upcoming/Draft/Completed),
// built on the same travelling mechanism as the landing page's country
// belt (components/ui/RotatingBelt) — just skinned smaller and square
// instead of tall photo tiles, and carrying only a name: full trip detail
// (dates, budget, itinerary) lives behind the click, on /trips/:id, not
// on the card itself.
export function TripBelt({ trips }) {
  return (
    <RotatingBelt
      items={trips}
      itemKey={(trip) => trip.id}
      ariaLabel="trip"
      basisClassName="basis-[calc((100%-20px)/2)] sm:basis-[calc((100%-40px)/3)] lg:basis-[calc((100%-60px)/4)]"
      // 4 matches the widest layout above (lg: shows 4 per row) — once a
      // category has more real trips than that, there is a genuine 5th+
      // card to rotate to and the belt behaves as before.
      maxVisible={4}
      renderItem={(trip, position) => <TripTile trip={trip} priority={position < 4} />}
    />
  )
}

function TripTile({ trip, priority }) {
  const heading = trip.title || (Array.isArray(trip.destinations) && trip.destinations.length ? trip.destinations.join(', ') : trip.country || 'Untitled trip')

  return (
    // Shadow carries more of the job now than it used to — the cards sit
    // directly on the page's flat beige (no sage panel behind them to set
    // them apart by colour anymore), so this needed to be noticeably
    // stronger than the version tuned for a sage backdrop: deeper spread,
    // higher opacity, plus a ring for a crisp edge at rest, on top of the
    // existing lift-on-hover.
    <Link
      href={`/trips/${trip.id}`}
      className="group relative block aspect-square overflow-hidden rounded-xl shadow-[0_14px_34px_rgba(28,26,21,.32)] ring-1 ring-black/5 transition hover:-translate-y-1.5 hover:shadow-[0_22px_46px_rgba(28,26,21,.4)]"
    >
      <CoverFrame
        cover={trip.cover_photo}
        alt={heading}
        ratio="aspect-square"
        priority={priority}
        sizes="(max-width: 640px) 50vw, (max-width: 1024px) 25vw, 16vw"
      />
      {/* Sibling to CoverFrame, not inside it — CoverFrame owns its own
          relative box, this overlay just shares the same footprint via the
          Link's own relative positioning. Name only; a trip card doesn't
          try to repeat what the detail page behind the click is for. */}
      <div aria-hidden="true" className="absolute inset-0 bg-[linear-gradient(0deg,rgba(24,22,18,.78),rgba(24,22,18,.05)_55%,transparent_75%)]" />
      <h3 className="absolute inset-x-0 bottom-0 px-2.5 pb-2.5 text-center text-xs font-semibold leading-tight text-white [text-shadow:0_1px_4px_rgba(0,0,0,.55)] sm:text-sm">
        {heading}
      </h3>
    </Link>
  )
}
