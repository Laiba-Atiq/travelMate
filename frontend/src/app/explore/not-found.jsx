import Link from 'next/link'
import { Compass } from 'lucide-react'

// Reached when notFound() fires on a country or destination route — a
// hand-typed country that has no destinations, or an id that isn't there.
export default function ExploreNotFound() {
  return (
    <main className="mx-auto grid max-w-md place-items-center px-5 py-28 text-center">
      <span className="mb-4 grid size-12 place-items-center rounded-2xl bg-[#ead8bf] text-[var(--brown)]">
        <Compass size={22} />
      </span>
      <h1 className="font-display text-3xl tracking-tight">We couldn’t find that place</h1>
      <p className="mt-3 text-sm leading-6 text-[var(--muted)]">
        It may have been renamed, or it isn’t in the catalogue yet.
      </p>
      <Link
        href="/explore"
        className="mt-7 rounded-xl bg-[var(--sage)] px-5 py-3 text-sm font-semibold text-[var(--ivory)] transition hover:bg-[var(--sage-soft)]"
      >
        Browse all countries
      </Link>
    </main>
  )
}
