'use client'

import { useEffect, useState } from 'react'
import { PlugZap, RefreshCw } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { tripApi } from '@/features/trips/api/tripApi'
import { EmptyDashboard } from '@/features/dashboard/components/EmptyDashboard'
import { TripBelt } from '@/features/dashboard/components/TripBelt'
import { Logo } from '@/components/ui/Logo'

// Each category carries everything its own section needs: the trips.status
// value it maps to, the anchor id the hero's pill buttons scroll to, its
// display label, and the PNG dropped into public/icons for it. "Upcoming"
// reads as status 'planned' — the wording differs on purpose, because
// "planned" reads as a state and "upcoming" reads as a plan you are about
// to live.
const categories = [
  { key: 'ongoing', id: 'ongoing', label: 'Ongoing', icon: '/icons/icons8-aeroplane-48.png', tagline: "You're in the middle of this one." },
  { key: 'planned', id: 'upcoming', label: 'Upcoming', icon: '/icons/icons8-upcoming-64.png', tagline: 'Booked, dated, and waiting.' },
  { key: 'draft', id: 'draft', label: 'Draft', icon: '/icons/icons8-draft-64.png', tagline: "Ideas you haven't finished yet." },
  { key: 'completed', id: 'completed', label: 'Completed', icon: '/icons/icons8-completed-60.png', tagline: 'Journeys already lived.' },
]

export default function DashboardPage() {
  const { session } = useAuth()
  const [trips, setTrips] = useState(null)
  const [failure, setFailure] = useState(null)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    if (!session) return
    let live = true
    // No token passed here — tripApi reads the current one out of
    // localStorage itself via authFetch, and transparently renews it on a
    // 401 rather than this closing over a value that might already be
    // stale by the time the request actually goes out.
    tripApi
      .list()
      .then((data) => live && setTrips(Array.isArray(data) ? data : []))
      .catch((err) => live && setFailure(err.message || 'Please try again in a moment.'))
    return () => { live = false }
  }, [session, reloadKey])

  const firstName = session?.user?.first_name

  if (failure) {
    return (
      <main className="mx-auto max-w-6xl px-5 py-20 sm:px-8">
        <div className="mx-auto max-w-md rounded-3xl border border-[#e3cfc0] bg-[#faf1e6] px-6 py-8 text-center shadow-[0_18px_50px_rgba(97,76,51,.1)]">
          <span className="mx-auto mb-3 grid size-11 place-items-center rounded-2xl bg-[#f0dcc6] text-[var(--brown)]"><PlugZap size={20} /></span>
          <h2 className="font-display text-xl tracking-tight">We couldn't load your trips</h2>
          <p className="mt-2 text-xs leading-6 text-[var(--muted)]">{failure}</p>
          <p className="mt-3 text-[11px] leading-5 text-[#a3927a]">Core Trip Service should be running on port 5004.</p>
          <button type="button" onClick={() => { setFailure(null); setTrips(null); setReloadKey((key) => key + 1) }} className="mt-5 inline-flex items-center gap-2 rounded-full bg-[var(--sage)] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[var(--sage-deep)]"><RefreshCw size={14} /> Try again</button>
        </div>
      </main>
    )
  }

  if (trips === null) {
    return (
      <main className="mx-auto max-w-6xl px-5 py-20 sm:px-8">
        <div className="mx-auto max-w-6xl animate-pulse px-5 py-14 sm:px-8"><div className="h-3 w-36 rounded-full bg-[#e7ddcc]" /><div className="mt-4 h-14 w-72 rounded-xl bg-[#e7ddcc]" /><div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{[1, 2, 3].map((item) => <div key={item} className="overflow-hidden rounded-3xl border border-[#e7ddcc] bg-white/60"><div className="aspect-[3/2] bg-[#e7ddcc]" /><div className="space-y-3 p-5"><div className="h-5 w-3/4 rounded bg-[#e7ddcc]" /><div className="h-3 w-1/2 rounded bg-[#e7ddcc]" /><div className="h-3 w-2/3 rounded bg-[#e7ddcc]" /></div></div>)}</div></div>
      </main>
    )
  }

  // A brand-new user gets one clear invitation, not four empty headings.
  if (trips.length === 0) {
    return <EmptyDashboard firstName={firstName} />
  }

  const present = categories.filter(({ key }) => trips.some((trip) => trip.status === key))

  return (
    // #ece3d6 — not sampled from the photo, matched to the app's own
    // established beige instead: it's the exact colour the landing page's
    // #features and #destinations sections already use. The earlier
    // version sampled a colour directly out of bg3.png's lower edge, which
    // blended with the PHOTO but drifted away from the beige the rest of
    // the app already speaks — this trades a perfect photo-match for
    // consistency with everywhere else "beige" means something in this app.
    <main id="top" className="bg-[#ece3d6]">
      {/* Full-bleed, exactly like the empty dashboard's hero — not a photo
          confined to a rounded card inside the page's own container. The
          -mt-20/24 cancels the top padding (app)/layout.jsx gives every
          OTHER page now that AppHeader is `fixed` (see EmptyDashboard's own
          note on this), so the photo genuinely starts at the very top of
          the viewport with the glass nav floating over it, not sitting in
          a padded gap above a boxed-in section. */}
      {/* items-center + justify-center previously centred the ENTIRE
          hero — text and buttons — as one tight block, which is what read
          as rushed: everything bunched into a small span in the middle of
          a full-viewport photo, buttons crowded right under the subtitle,
          and the top/bottom two-thirds of the image doing nothing. This
          now genuinely uses the height: the text block gets `flex-1` to
          claim the space above it and centres ITSELF within that space
          (roughly the sage/upper half of the photo), and the buttons are
          a separate row pinned toward the bottom — bg3's own bright fog —
          with real air between the two groups instead of one crowded
          stack. */}
      <section className="relative -mt-20 flex min-h-screen flex-col overflow-hidden px-5 sm:-mt-24 sm:px-8">
        <div aria-hidden="true" className="absolute inset-0 bg-[url('/bg3.png')] bg-cover bg-center [animation:dashboard-bg-zoom_32s_ease-in-out_infinite_alternate]" />
        <div aria-hidden="true" className="absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-black/22 to-transparent" />

        <div className="relative mx-auto flex w-full max-w-2xl flex-1 flex-col items-center justify-center pt-16 text-center">
          <p className="text-[10px] font-bold uppercase tracking-[2.8px] text-[var(--sage-deep)] [text-shadow:0_1px_14px_rgba(255,253,249,.9)]">
            Your travel journal
          </p>
          {/* "Good afternoon, {name}." plus a separate italic "The road is
              still open." tagline underneath is gone — this one line now
              carries both, and is sized to match EmptyDashboard's own h1
              (text-3xl/text-4xl, not the bigger text-4xl/text-5xl this used
              to run at) so the two dashboards' headings read as the same
              typographic voice rather than two different scales. */}
          <h1 className="mt-3 font-display text-3xl tracking-tight text-[var(--ink)] [text-shadow:0_2px_20px_rgba(255,253,249,.85)] sm:text-4xl">
            The road is still open, {firstName || 'traveller'}.
          </h1>
          {/* Restyled to match EmptyDashboard's subtitle exactly — same
              size (text-sm/text-base), weight, ivory colour and dark
              shadow, rather than the larger white/base-lg version this
              used to carry. */}
          <p className="mx-auto mt-4 max-w-lg text-sm font-semibold leading-7 text-[var(--ivory)] [text-shadow:0_1px_3px_rgba(0,0,0,.95),0_2px_18px_rgba(0,0,0,.9)] sm:text-base">
            Everything you've planned, drafted, and lived — Pick up wherever you left off.
          </p>
        </div>

        {/* Plain hash anchors, not onClick handlers — `scroll-behavior:
            smooth` is set globally (globals.css) precisely for hash
            anchors like these — but that only covers a page LOAD that
            already carries the hash. Next's App Router intercepts the
            click itself and updates the URL through its own router rather
            than letting the browser handle it, which quietly skips the
            native "scroll to the matching id" step a plain anchor click
            would otherwise get for free (confirmed by testing: the hash in
            the URL bar updates correctly, but nothing moves). `href` stays
            for right-click / open-in-new-tab / a no-JS load; the onClick is
            what actually does the scrolling in the normal case.
            scroll-mt-28 on each section (below) is respected by
            scrollIntoView the same as it would be by native anchor
            scrolling, so the fixed header still doesn't cover the heading
            either way. */}
        <div className="relative flex flex-wrap items-center justify-center gap-3 pb-14 pt-10 sm:pb-20">
          {present.map(({ id, label, icon }) => (
            <a
              key={id}
              href={`#${id}`}
              onClick={(event) => {
                event.preventDefault()
                document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
              }}
              className="flex items-center gap-2 rounded-full bg-[var(--sage)] py-2.5 pl-3 pr-4 text-sm font-semibold text-[var(--ivory)] shadow-[0_8px_20px_rgba(72,79,53,.35)] transition hover:-translate-y-0.5 hover:bg-[var(--sage-deep)]"
            >
              <img src={icon} alt="" aria-hidden="true" className="size-5 object-contain brightness-0 invert" />
              {label} <span className="text-[var(--ivory)]/75">{trips.filter((trip) => trip.status === (id === 'upcoming' ? 'planned' : id)).length}</span>
            </a>
          ))}
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-5 pb-24 pt-14 sm:px-8">
        {present.map(({ key, id, label, icon, tagline }) => {
          const group = trips.filter((trip) => trip.status === key)
          return (
            <div key={key} id={id} className="mt-14 scroll-mt-28 first:mt-0">
              {/* The sage-bleeding-into-beige belt itself. Cards are sized
                  so roughly HALF of each one sits below the sage line —
                  measured and tuned live against the real rendered card
                  height, not guessed, since a fixed pixel height only
                  reads as "half" for whatever size the cards actually
                  render at. The heading now lives IN this sage zone next
                  to the icon rather than on the page's own beige above it —
                  white for the heading, a soft beige for the tagline, since
                  ink/muted (the colours that worked outside, on plain
                  beige) would disappear against sage. */}
              <section className="relative overflow-hidden rounded-[1.75rem]">
                {/* Three values, not two — the belt is 2/3/4 cards per row
                    across base/sm/lg, which are three genuinely different
                    card sizes (134/195/241px), not two. A single sm:
                    value inherited into the lg: range measured 38%
                    overhang there instead of the 50% it was tuned for at
                    sm:'s own 768px width — each range needs its own
                    number, tuned against its own measured card size. Also
                    re-tuned from the previous pass now that the heading
                    block sits inside this padded area too, pushing the
                    belt further down than when it was icon-only. */}
                <div aria-hidden="true" className="absolute inset-x-0 top-0 h-[181px] bg-[var(--sage)] sm:h-[194px] lg:h-[217px]" />
                <div className="relative px-6 pb-10 pt-7 sm:px-8 sm:pt-8">
                  <div className="mb-6 flex flex-wrap items-baseline gap-x-3 gap-y-1.5">
                    <img src={icon} alt="" aria-hidden="true" className="size-7 self-center object-contain opacity-95 brightness-0 invert sm:size-8" />
                    <h2 className="font-display text-3xl tracking-tight text-white sm:text-4xl">
                      {label} trips <sup className="ml-0.5 text-sm font-sans font-bold not-italic text-[#f3e7d2]">{group.length}</sup>
                    </h2>
                    <p className="text-sm text-[#f3e7d2]/85">{tagline}</p>
                  </div>
                  <TripBelt trips={group} />
                </div>
              </section>
            </div>
          )
        })}
      </div>

      {/* Same footer language as the landing page and the empty dashboard
          — Logo, a line of copyright, back to top — so the populated state
          doesn't read as a different, unfinished product just because it
          was the one that never got one. */}
      <footer className="flex flex-col gap-4 bg-[#f1e7da] px-7 py-7 text-xs text-[var(--muted)] sm:flex-row sm:items-center sm:justify-between sm:px-16">
        <Logo dark />
        <span>© {new Date().getFullYear()} TravelMate. Made for meaningful miles.</span>
        <a className="font-semibold text-[#765239]" href="#top">Back to top ↑</a>
      </footer>
    </main>
  )
}
