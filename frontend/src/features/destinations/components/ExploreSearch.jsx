import { Search } from 'lucide-react'

// Global search — countries AND destinations, with no country chosen first.
//
// A real <form method="get"> rather than a controlled input: it navigates to
// /explore/search?q=..., which is a server component that does the fetch.
// That keeps the result page shareable and refreshable, and means search
// works before any client JavaScript has loaded.
export function ExploreSearch({ defaultValue = '', autoFocus = false, tripId }) {
  return (
    <form action="/explore/search" method="get" className="relative w-full max-w-xl">
      {/* A GET form only submits its own fields, so searching would otherwise
          drop the trip id and quietly lose the Add-to-trip action on every
          result. A hidden input is how it survives the navigation. */}
      {tripId && <input type="hidden" name="trip" value={tripId} />}
      <Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[#a3927a]" />
      <input
        type="search"
        name="q"
        defaultValue={defaultValue}
        autoFocus={autoFocus}
        minLength={2}
        required
        placeholder="Search a country or a place — Hunza, Japan, Cappadocia…"
        aria-label="Search destinations"
        className="w-full rounded-full border border-[#dfd2bd] bg-[var(--ivory)] py-3.5 pl-12 pr-28 text-sm shadow-[0_8px_24px_rgba(97,76,51,.07)] outline-none transition placeholder:text-[#b0a18b] focus:border-[var(--sage-soft)] focus:shadow-[0_10px_30px_rgba(97,76,51,.12)]"
      />
      <button
        type="submit"
        className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-full bg-[var(--sage)] px-5 py-2.5 text-xs font-semibold text-[var(--ivory)] transition hover:bg-[var(--sage-soft)]"
      >
        Search
      </button>
    </form>
  )
}
