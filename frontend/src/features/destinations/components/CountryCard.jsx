import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { CoverFrame } from './CoverFrame'

// The Explore landing is country-first: you pick a country before you see
// destinations. Categories are filters INSIDE a country, never a level
// between the two — there is deliberately no country -> category -> place.
// `tripId` is present when Explore was opened from the Plan a Trip wizard. It
// has to survive EVERY hop — landing -> country -> destination — because the
// Add-to-trip action only exists while a trip is in context, and dropping the
// id at any step silently removes the button for the rest of the journey.
export function CountryCard({ entry, tripId }) {
  const href = `/explore/countries/${encodeURIComponent(entry.country)}${tripId ? `?trip=${encodeURIComponent(tripId)}` : ''}`
  return (
    <Link
      href={href}
      className="group relative overflow-hidden rounded-3xl border border-[#e0d4c0] shadow-[0_12px_32px_rgba(97,76,51,.1)] transition hover:-translate-y-1 hover:shadow-[0_22px_52px_rgba(97,76,51,.18)]"
    >
      <CoverFrame cover={entry.cover} alt={entry.country} ratio="aspect-[4/3]" sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw" />
      {/* Sits over the photo, so it needs its own scrim to stay readable
          whatever the image behind it happens to be. */}
      <div className="absolute inset-x-0 bottom-0 bg-[linear-gradient(0deg,rgba(28,26,21,.82),rgba(28,26,21,.25)_60%,transparent)] px-5 pb-5 pt-14 text-[var(--ivory)]">
        <p className="text-[10px] font-bold uppercase tracking-[2px] text-[#e9d9bf]">
          {entry.destination_count} {entry.destination_count === 1 ? 'destination' : 'destinations'}
        </p>
        <h3 className="mt-1 flex items-center gap-2 font-display text-3xl tracking-tight">
          {entry.country}
          <ArrowRight size={20} className="translate-x-0 opacity-0 transition group-hover:translate-x-1 group-hover:opacity-100" />
        </h3>
      </div>
    </Link>
  )
}
