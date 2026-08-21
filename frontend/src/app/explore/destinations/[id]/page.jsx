import Link from 'next/link'
import { notFound } from 'next/navigation'
import { CalendarRange, ChevronLeft, MapPin, Star } from 'lucide-react'
import { AddToTripButton } from '@/features/destinations/components/AddToTripButton'
import { destinationApi } from '@/features/destinations/api/destinationApi'
import { resolveCover } from '@/lib/coverPhoto'
import { CoverFrame } from '@/features/destinations/components/CoverFrame'
import { ServiceError } from '@/features/destinations/components/ServiceError'

export async function generateMetadata({ params }) {
  const { id } = await params
  try {
    const destination = await destinationApi.byId(id)
    return { title: `${destination.name}, ${destination.country} — TravelMate` }
  } catch {
    return { title: 'Destination — TravelMate' }
  }
}

const formatDate = (value) =>
  new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

export default async function DestinationDetailPage({ params, searchParams }) {
  const { id } = await params
  // Carried from the Country Explorer when Explore was opened from the Plan a
  // Trip wizard, so this page can offer the same Add-to-trip action.
  const { trip: tripId } = await searchParams

  let destination = null
  let failure = null

  try {
    destination = await destinationApi.byId(id)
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

  const cover = resolveCover(destination.cover_photo)
  const activities = destination.must_do_activities || []
  const reviews = destination.reviews || []
  const average = reviews.length
    ? (reviews.reduce((total, review) => total + review.rating, 0) / reviews.length).toFixed(1)
    : null

  return (
    <main className="pb-24">
      <div className="mx-auto max-w-6xl px-5 pt-8 sm:px-8">
        <Link
          href={`/explore/countries/${encodeURIComponent(destination.country)}`}
          className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--sage-deep)] transition hover:text-[var(--brown)]"
        >
          <ChevronLeft size={15} /> Back to {destination.country}
        </Link>
      </div>

      <div className="mx-auto mt-5 max-w-6xl px-5 sm:px-8">
        <CoverFrame
          cover={cover}
          alt={destination.name}
          priority
          ratio="aspect-[3/2] sm:aspect-[2/1]"
          sizes="(max-width: 1152px) 100vw, 1152px"
          className="rounded-3xl border border-[#e0d4c0]"
        />
      </div>

      <div className="mx-auto mt-10 grid max-w-6xl gap-12 px-5 sm:px-8 lg:grid-cols-[1fr_320px]">
        <div>
          <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[2px] text-[var(--brown)]">
            <MapPin size={13} /> {destination.country}
          </p>
          <h1 className="mt-2 font-display text-4xl tracking-tight sm:text-6xl">{destination.name}</h1>

          <div className="mt-5 flex flex-wrap gap-2">
            {(destination.categories || []).map((category) => (
              <Link
                key={category}
                href={`/explore/countries/${encodeURIComponent(destination.country)}?category=${encodeURIComponent(category)}`}
                className="rounded-full bg-[#efe6d7] px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[1px] text-[#7b6047] transition hover:bg-[#e5d8c2]"
              >
                {category}
              </Link>
            ))}
          </div>

          {destination.description && (
            <p className="mt-7 max-w-2xl text-sm leading-7 text-[var(--muted)]">{destination.description}</p>
          )}

          {/* must_do_activities is a flat array of strings today. It is also
              what will become the selectable checklist in Plan a Trip — the
              picks get passed straight to the AI planner as input, so there
              is no column and nothing to store here. */}
          {activities.length > 0 && (
            <section className="mt-12">
              <h2 className="font-display text-2xl tracking-tight">Things to do here</h2>
              <ul className="mt-5 grid gap-2.5 sm:grid-cols-2">
                {activities.map((activity) => (
                  <li
                    key={activity}
                    className="flex items-start gap-3 rounded-xl border border-[#e6dbc9] bg-[var(--ivory)] px-4 py-3 text-sm leading-6"
                  >
                    <span className="mt-2 size-1.5 shrink-0 rounded-full bg-[var(--sage-soft)]" />
                    {activity}
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="mt-12">
            <div className="flex items-baseline gap-3">
              <h2 className="font-display text-2xl tracking-tight">Traveller reviews</h2>
              {average && (
                <span className="flex items-center gap-1 text-sm font-semibold text-[var(--brown)]">
                  <Star size={15} fill="currentColor" /> {average}
                  <span className="font-normal text-[var(--muted)]">({reviews.length})</span>
                </span>
              )}
            </div>

            {reviews.length === 0 ? (
              <p className="mt-4 text-sm text-[var(--muted)]">No reviews yet — be the first to write one after you visit.</p>
            ) : (
              <ul className="mt-5 space-y-3">
                {reviews.map((review) => (
                  <li key={review.id} className="rounded-xl border border-[#e6dbc9] bg-[var(--ivory)] px-4 py-4">
                    <div className="flex items-center justify-between">
                      <span className="flex gap-0.5 text-[var(--brown)]">
                        {Array.from({ length: 5 }, (_, index) => (
                          <Star key={index} size={13} fill={index < review.rating ? 'currentColor' : 'none'} strokeWidth={1.5} />
                        ))}
                      </span>
                      <span className="text-[11px] text-[var(--muted)]">{formatDate(review.created_at)}</span>
                    </div>
                    {review.review && <p className="mt-2 text-sm leading-6 text-[var(--muted)]">{review.review}</p>}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <aside className="lg:pt-2">
          <div className="sticky top-24 rounded-2xl border border-[#e0d4c0] bg-[var(--ivory)] p-6 shadow-[0_12px_32px_rgba(97,76,51,.08)]">
            {destination.best_time_to_visit && (
              <>
                <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[2px] text-[var(--brown)]">
                  <CalendarRange size={13} /> Best time to visit
                </p>
                <p className="mt-2 text-sm leading-6">{destination.best_time_to_visit}</p>
              </>
            )}

            {/* Two different situations, so two different controls.
                Arriving here FROM the wizard (?trip=) means there's a draft
                waiting for destinations — offer to add this to it. Arriving
                by browsing means there's no trip yet, so send them to start
                one instead of showing a button with nothing to act on. */}
            {tripId ? (
              <AddToTripButton tripId={tripId} destinationName={destination.name} className="mt-6" />
            ) : (
              <>
                <Link
                  href="/plan-a-trip"
                  className="mt-6 flex w-full items-center justify-center rounded-xl bg-[var(--sage)] px-5 py-3 text-sm font-semibold text-[var(--ivory)] transition hover:bg-[var(--sage-deep)]"
                >
                  Plan a trip to {destination.name}
                </Link>
                <p className="mt-2 text-center text-[11px] text-[var(--muted)]">Start a draft, then add destinations from here.</p>
              </>
            )}
          </div>
        </aside>
      </div>
    </main>
  )
}
