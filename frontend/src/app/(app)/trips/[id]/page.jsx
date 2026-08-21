'use client'

import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import {
  AlertTriangle, Backpack, Banknote, Building2, Bus, Car, CalendarDays, ChevronLeft, MapPin,
  PlugZap, RefreshCw, Route as RouteIcon, Sparkles, Ticket, Users, Utensils, Wallet,
} from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { tripApi } from '@/features/trips/api/tripApi'
import { CoverFrame } from '@/features/destinations/components/CoverFrame'
import { downloadTripPdf } from '@/features/trips/lib/tripPdf'
import { TransitionPanel } from '@/components/ui/TransitionPanel'
// Aliased: this file already has a formatMoney whose null case returns
// null so the header can fall back to '?', while the itinerary one renders
// an em dash for an absent figure. Two different jobs, so they stay apart.
import {
  ExpenseLine,
  formatMoney as itineraryMoney,
  PriceProvenanceBanner,
  TravelLeg,
} from '@/features/trips/components/itinerary/ItineraryParts'
import { TiltedCard } from '@/components/ui/TiltedCard'

// Human labels for trips.status — "Upcoming" for 'planned' specifically,
// matching the Dashboard's own wording (categories array in
// (app)/dashboard/page.jsx): "planned" reads as a state, "upcoming" reads
// as a plan you are about to live.
const STATUS_LABEL = { draft: 'Draft', planned: 'Upcoming', ongoing: 'Ongoing', completed: 'Completed' }

const formatDate = (value) =>
  value ? new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : null

const formatMoney = (value, currency) =>
  value == null ? null : `${currency || 'PKR'} ${Number(value).toLocaleString()}`

// Chip vocabularies (tripService.js: INTERESTS/ACCOMMODATION) arrive as
// lowercase, hyphen-free tokens ("nature", "guesthouse") — titlecased here
// for display rather than re-declaring the vocab on the frontend just to
// pick a label.
const titleCase = (value) => value.replace(/(^|\s)\w/g, (c) => c.toUpperCase())

const REQUIREMENT_LABELS = { dietary: 'Dietary', accessibility: 'Accessibility', mobility: 'Mobility', avoid: 'To avoid', other: 'Other', notes: 'Notes' }

export default function TripDetailPage() {
  const { id } = useParams()
  const { session } = useAuth()
  const [trip, setTrip] = useState(null)
  const [failure, setFailure] = useState(null)
  const [notFound, setNotFound] = useState(false)
  const [forbidden, setForbidden] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)
  const [tab, setTab] = useState('overview')
  const [generating, setGenerating] = useState(false)
  const [generateError, setGenerateError] = useState('')
  const [pdfError, setPdfError] = useState('')

  useEffect(() => {
    if (!session || !id) return
    let live = true
    setTrip(null); setFailure(null); setNotFound(false); setForbidden(false)
    tripApi
      .byId(id)
      .then((data) => live && setTrip(data))
      .catch((err) => {
        if (!live) return
        if (err.status === 404) setNotFound(true)
        else if (err.status === 403) setForbidden(true)
        else setFailure(err.message || 'Please try again in a moment.')
      })
    return () => { live = false }
  }, [session, id, reloadKey])

  const isCreator = trip && session?.user?.id === trip.user_id

  function handleDownload() {
    setPdfError('')
    try {
      downloadTripPdf(trip)
    } catch (err) {
      setPdfError('Could not build the PDF. Please try again.')
    }
  }

  async function handleGenerate() {
    setGenerating(true)
    setGenerateError('')
    try {
      const updated = await tripApi.generateItinerary(id)
      setTrip(updated)
    } catch (err) {
      setGenerateError(err.message || 'Could not generate the itinerary.')
    } finally {
      setGenerating(false)
    }
  }

  if (notFound) {
    return (
      <main className="mx-auto max-w-6xl px-5 py-24 text-center sm:px-8">
        <h1 className="font-display text-3xl tracking-tight">We couldn't find that trip</h1>
        <p className="mt-3 text-sm text-[var(--muted)]">It may have been removed, or the link is wrong.</p>
        <Link href="/dashboard" className="mt-6 inline-flex items-center gap-1 text-sm font-semibold text-[var(--sage-deep)] hover:text-[var(--brown)]">
          <ChevronLeft size={15} /> Back to your trips
        </Link>
      </main>
    )
  }

  if (forbidden) {
    return (
      <main className="mx-auto max-w-6xl px-5 py-24 text-center sm:px-8">
        <h1 className="font-display text-3xl tracking-tight">This trip isn't shared with you</h1>
        <p className="mt-3 text-sm text-[var(--muted)]">Only the trip's creator can see it.</p>
        <Link href="/dashboard" className="mt-6 inline-flex items-center gap-1 text-sm font-semibold text-[var(--sage-deep)] hover:text-[var(--brown)]">
          <ChevronLeft size={15} /> Back to your trips
        </Link>
      </main>
    )
  }

  if (failure) {
    return (
      <main className="mx-auto max-w-6xl px-5 py-20 sm:px-8">
        <div className="mx-auto max-w-md rounded-3xl border border-[#e3cfc0] bg-[#faf1e6] px-6 py-8 text-center shadow-[0_18px_50px_rgba(97,76,51,.1)]">
          <span className="mx-auto mb-3 grid size-11 place-items-center rounded-2xl bg-[#f0dcc6] text-[var(--brown)]"><PlugZap size={20} /></span>
          <h2 className="font-display text-xl tracking-tight">We couldn't load this trip</h2>
          <p className="mt-2 text-xs leading-6 text-[var(--muted)]">{failure}</p>
          <p className="mt-3 text-[11px] leading-5 text-[#a3927a]">Core Trip Service should be running on port 5004.</p>
          <button type="button" onClick={() => setReloadKey((k) => k + 1)} className="mt-5 inline-flex items-center gap-2 rounded-full bg-[var(--sage)] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[var(--sage-deep)]">
            <RefreshCw size={14} /> Try again
          </button>
        </div>
      </main>
    )
  }

  if (!trip) {
    return (
      <main className="mx-auto max-w-6xl animate-pulse px-5 py-14 sm:px-8">
        <div className="h-3 w-32 rounded-full bg-[#e7ddcc]" />
        <div className="mt-6 aspect-[2/1] rounded-3xl bg-[#e7ddcc]" />
        <div className="mt-8 h-10 w-2/3 rounded bg-[#e7ddcc]" />
      </main>
    )
  }

  const places = Array.isArray(trip.destinations) ? trip.destinations : []
  const heading = trip.title || (places.length ? places.join(', ') : trip.country || 'Untitled trip')
  const itinerary = trip.itinerary_json
  const feasibilityWarnings = itinerary?.feasibility?.warnings || []
  const isUnrealistic = itinerary?.feasibility?.realistic === false

  // Stops for the sidebar Route panel — real data only, nothing templated
  // in to fill a gap. The AI itinerary's own `route` is the ordered,
  // ground-truth sequence once one exists (it's already reordered for
  // real geography); trip.destinations is the fallback before that
  // generation has ever run. origin_city only contributes an "Origin
  // city" stop at the front and a "Back to X" one at the end when it's
  // actually set — every trip in this account has one now, but a trip
  // reached some other way (direct API, future imports) might not, and
  // this has to stay honest about that rather than inventing a starting
  // point nobody gave it.
  const routeDestinations = itinerary?.route?.length ? itinerary.route : places
  const routeStops = []
  if (trip.origin_city) routeStops.push({ label: trip.origin_city, role: 'Starting point' })
  routeDestinations.forEach((place, i) => {
    const role =
      routeDestinations.length === 1 || i === 0
        ? 'Main destination'
        : i === routeDestinations.length - 1
          ? 'Final stop'
          : `Stop ${i + 1}`
    routeStops.push({ label: place, role })
  })
  if (trip.origin_city) routeStops.push({ label: `Back to ${trip.origin_city}`, role: 'Return' })

  // "Day X of Y" — only means anything for a trip that has actually
  // started, so ongoing only, and only when there's a real date range to
  // measure it against. Clamped to [1, totalDays]: today could fall a
  // little outside the stored range by a day by the time someone's
  // actually looking (timezone edges, a trip marked ongoing slightly
  // early/late), and showing "Day 0" or "Day 11 of 9" reads as broken
  // rather than just being off by one.
  let dayProgress = null
  if (trip.status === 'ongoing' && trip.start_date && trip.end_date) {
    const totalDays = Math.round((new Date(trip.end_date) - new Date(trip.start_date)) / 86400000) + 1
    const dayNumber = Math.round((new Date() - new Date(trip.start_date)) / 86400000) + 1
    if (totalDays > 0) dayProgress = { day: Math.min(Math.max(dayNumber, 1), totalDays), total: totalDays }
  }

  const tabs = [
    { key: 'overview', label: 'Overview' },
    { key: 'itinerary', label: 'AI Itinerary' },
  ]

  // Built in the same order/condition as `tabs` above so their indices
  // line up — TransitionPanel picks a panel by index, not by key.
  const panels = [
    <OverviewTab key="overview" trip={trip} />,
    <ItineraryTab
      key="itinerary"
      itinerary={itinerary}
      isCreator={isCreator}
      generating={generating}
      generateError={generateError}
      onGenerate={handleGenerate}
      travelerCount={trip.traveler_count}
    />,
  ]
  const activeTabIndex = Math.max(0, tabs.findIndex((t) => t.key === tab))

  return (
    <main className="pb-24">
      <div className="mx-auto max-w-6xl px-5 pt-8 sm:px-8">
        <Link href="/dashboard" className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--sage-deep)] transition hover:text-[var(--brown)]">
          <ChevronLeft size={15} /> Back to your trips
        </Link>
      </div>

      {/* Photo + trip identity side by side, not stacked — a full-width
          hero photo at 2:1 was routinely 550px+ tall on its own before
          anything else on the page even started, which read as the image
          shoving the actual trip info downward rather than framing it.
          Fixed-width image column on larger screens keeps its footprint
          predictable regardless of container width; both stack full-width
          on mobile, image first. */}
      <div className="mx-auto mt-5 max-w-6xl px-5 sm:px-8">
        <div className="grid gap-10 lg:grid-cols-[1.15fr_1fr] lg:items-stretch">
          {/* TiltedCard adds the pointer-driven 3D tilt on hover; CoverFrame
              underneath is untouched and still owns everything about the
              photo itself (Next/Image optimization, the substitute-image
              fallback, onError handling). */}
          <TiltedCard rotateAmplitude={8} scaleOnHover={1.03}>
            {/* Went through two colours here. #e0d4c0 (1px) was too close
                to the page's own #f5efe4 to read as an edge at all. The
                next attempt, #c9b691, fixed that against a cool green
                photo — then turned out to blend right into a warm sunset
                sky on a different trip's photo, confirmed live: any
                mid-tone border risks matching SOME photo's own palette,
                since travel photography spans the full range of warm to
                cool. A near-white "frame" instead — real photos essentially
                never have pure white/cream running along all four edges,
                so this reads consistently regardless of what's actually in
                the shot, the same reason a matte print border works on any
                photo. */}
            <CoverFrame
              cover={trip.cover_photo}
              alt={heading}
              priority
              ratio="aspect-[3/2]"
              sizes="(max-width: 1024px) 100vw, 55vw"
              className="rounded-3xl border-[3px] border-[var(--ivory)] shadow-[0_22px_52px_rgba(28,26,21,.24)]"
            />
          </TiltedCard>

          {/* Entrance is staggered on purpose — pills, then title, then
              location/dates, each a beat behind the last, rather than the
              whole block appearing at once. Declarative initial/animate
              props only, matching EmptyDashboard's own established
              pattern: framer-motion's IMPERATIVE useAnimation controls are
              the thing documented as not binding under this project's
              React 19 + framer-motion 11.15 pairing (see RotatingBelt.jsx
              and TransitionPanel.jsx for two different workarounds around
              that same issue) — this sidesteps it by never using them. */}
          <div className="flex flex-col justify-center">
            <motion.div
              className="flex flex-wrap items-center gap-2"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45 }}
            >
              <span className="rounded-full bg-[var(--sage)] px-3 py-1.5 text-[10px] font-bold uppercase tracking-[1.3px] text-[var(--ivory)] shadow-[0_4px_12px_rgba(89,105,72,.3)]">
                {STATUS_LABEL[trip.status] || trip.status}
              </span>
              <span className="rounded-full bg-[#efe6d7] px-3 py-1.5 text-[10px] font-bold uppercase tracking-[1.3px] text-[#7b6047] shadow-[0_4px_12px_rgba(97,76,51,.12)]">
                {trip.trip_type === 'group' ? 'Group' : 'Solo'}
              </span>
              {/* Only appears once a trip has actually started — the one
                  thing in this row that's only ever true for right now,
                  not something planned in advance like everything else
                  here. Same box, same brown feature-card shadow as the
                  Solo/Group pill right next to it — an outlined sage pill
                  here read as a third, unrelated style sitting next to two
                  pills that already agreed with each other. */}
              {dayProgress && (
                <span className="rounded-full bg-[#efe6d7] px-3 py-1.5 text-[10px] font-bold uppercase tracking-[1.3px] text-[#7b6047] shadow-[0_4px_12px_rgba(97,76,51,.12)]">
                  Day {dayProgress.day} of {dayProgress.total}
                </span>
              )}
            </motion.div>

            <motion.h1
              className="mt-3 font-display text-3xl tracking-tight sm:text-4xl"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.1 }}
            >
              {heading}
            </motion.h1>

            {/* Enclosed now, not floating text directly on the page — same
                border/shadow recipe as the feature cards elsewhere (Field,
                StatCell, the itinerary day cards), sized to its own
                content (w-fit) rather than stretched to the column's full
                width, since it's two short lines, not a grid cell. */}
            <motion.div
              className="mt-4 w-fit rounded-2xl border border-[#e0d4c0] bg-[var(--ivory)] px-4 py-3 shadow-[0_10px_26px_rgba(97,76,51,.09)]"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.2 }}
            >
              {places.length > 0 && (
                <p className="flex items-center gap-2 text-sm text-[var(--muted)]">
                  <span className="grid size-7 shrink-0 place-items-center rounded-full bg-[#efe6d7] text-[var(--sage-deep)]">
                    <MapPin size={13} />
                  </span>
                  {places.join(' · ')}{trip.country ? `, ${trip.country}` : ''}
                </p>
              )}
              <p className="mt-2 flex items-center gap-2 text-sm text-[var(--muted)]">
                <span className="grid size-7 shrink-0 place-items-center rounded-full bg-[#efe6d7] text-[var(--sage-deep)]">
                  <CalendarDays size={13} />
                </span>
                {trip.start_date || trip.end_date ? `${formatDate(trip.start_date) || '?'} – ${formatDate(trip.end_date) || '?'}` : 'Dates not set yet'}
              </p>
            </motion.div>
          </div>
        </div>
      </div>

      {/* Compact, deliberately — a full alert box here read as more
          alarming than the situation warrants for something that's still
          just a plan, not a problem. One or two lines, no big icon, no
          heading-plus-bullets — but still the FULL warning text, not a
          teaser pointing elsewhere: CLAUDE.md is explicit that silently
          downgrading an unrealistic plan into something normal-looking is
          exactly what this exists to prevent, and shrinking it into "see
          itinerary for details" would be a step in that direction. Shown
          above the tabs so it's visible regardless of which one is open. */}
      {(isUnrealistic || feasibilityWarnings.length > 0) && (
        <div className="mx-auto mt-6 max-w-6xl px-5 sm:px-8">
          <div className="flex items-start gap-2 rounded-xl border border-[#e8c9a0] bg-[#fbf1de] px-4 py-2.5 text-xs leading-5 text-[#7a4a17]">
            <AlertTriangle size={14} className="mt-0.5 shrink-0 text-[#a3672b]" />
            <p>
              <span className="font-semibold">{isUnrealistic ? "This plan doesn't quite fit as chosen." : 'Worth knowing before you go.'}</span>
              {' '}{feasibilityWarnings.join(' ')}
            </p>
          </div>
        </div>
      )}

      <div className="mx-auto mt-10 grid max-w-6xl gap-12 px-5 sm:px-8 lg:grid-cols-[1fr_320px]">
        <div>
          {/* Tabs — plain buttons with local state, not URL-routed. The
              set itself is conditional: Companions and Budget were both
              removed, so what remains is the same for every trip. */}
          <div className="flex flex-wrap gap-2 border-b border-[#e6dbc9] pb-4">
            {tabs.map(({ key, label }) => (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={`rounded-full border px-4 py-2 text-xs font-semibold transition ${
                  tab === key
                    ? 'border-[var(--sage)] bg-[var(--sage)] text-[var(--ivory)] shadow-[0_6px_16px_rgba(89,105,72,.38)]'
                    : 'border-[#dfd2bd] bg-[var(--ivory)] text-[#7b6047] hover:border-[var(--sage-soft)] hover:text-[var(--sage-deep)] hover:shadow-[0_4px_12px_rgba(97,76,51,.1)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Old panel drifts down and fades/blurs out; the new one drifts
              in from above — see TransitionPanel for the variant timing. */}
          <TransitionPanel activeIndex={activeTabIndex} className="mt-8">
            {panels}
          </TransitionPanel>
        </div>

        <aside className="lg:pt-2">
          <div className="sticky top-24 rounded-2xl border border-[#e0d4c0] bg-[var(--ivory)] p-6 shadow-[0_18px_44px_rgba(97,76,51,.16)]">
            <RoutePanel stops={routeStops} isOngoing={trip.status === 'ongoing'} travelNotes={itinerary?.travel_notes || []} />

            {/* Client-side only — jsPDF builds the file entirely in the
                browser from data this page already fetched (the trip
                record), so there is no new endpoint, no upload, and
                nothing sent anywhere. Access control is inherited rather
                than re-checked: only the creator can load this page at all
                (getTripById's own 403), so anyone who can see this button
                was already allowed to. */}
            <button
              type="button"
              onClick={handleDownload}
              className="mt-6 w-full rounded-xl bg-[var(--sage)] px-5 py-3 text-sm font-semibold text-[var(--ivory)] transition hover:-translate-y-0.5 hover:bg-[var(--sage-deep)]"
            >
              Download PDF
            </button>
            {pdfError && <p className="mt-2 text-center text-[11px] text-[#9a4b3d]">{pdfError}</p>}
            <p className="mt-2 text-center text-[11px] text-[var(--muted)]">
              Built in your browser from this page's own data — nothing is uploaded.
            </p>
          </div>
        </aside>
      </div>
    </main>
  )
}

// Fixed row height, in px — the dashed connector and the car marker below
// both position themselves off this same constant, so a stop's label
// wrapping to two lines never throws the car's math out of sync with
// where the circles actually sit.
const ROUTE_ROW_HEIGHT = 60

// The sidebar's trip trajectory — real stops only (see routeStops in
// TripDetailPage; nothing here is templated in to fill a gap a trip's own
// data doesn't have). Clicking a stop is only wired up for an ONGOING
// trip: "progress" only means something once a trip has actually started,
// so an upcoming or completed trip just shows the plain list, no car, no
// click handler. The car's move is a plain CSS `top` transition rather
// than framer-motion — RotatingBelt.jsx already has a documented case of
// framer-motion's imperative controls not binding under this project's
// React 19 + framer-motion 11.15 pairing, and this is exactly the kind of
// small, critical bit of feedback where a silent no-op would be worse
// than plain CSS being slightly less flexible.
function RoutePanel({ stops, isOngoing, travelNotes }) {
  const [activeIndex, setActiveIndex] = useState(0)

  return (
    <div>
      <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[2px] text-[var(--brown)]">
        <RouteIcon size={13} /> Route
      </p>

      {stops.length === 0 ? (
        <p className="mt-2 text-sm text-[var(--muted)]">No destinations set yet.</p>
      ) : (
        <div className="relative mt-4 pl-1">
          {stops.length > 1 && (
            <div
              aria-hidden="true"
              className="absolute left-[9px] top-2 border-l-2 border-dashed border-[#dcc9a8]"
              style={{ height: (stops.length - 1) * ROUTE_ROW_HEIGHT }}
            />
          )}

          {isOngoing && (
            <div
              aria-hidden="true"
              className="absolute left-0.5 z-10 grid size-4 place-items-center rounded-full bg-[var(--sage)] text-[var(--ivory)] shadow-[0_4px_10px_rgba(89,105,72,.45)] transition-[top] duration-500 ease-[cubic-bezier(.22,.61,.36,1)]"
              style={{ top: activeIndex * ROUTE_ROW_HEIGHT + 2 }}
            >
              <Car size={10} />
            </div>
          )}

          <ul>
            {stops.map((stop, i) => {
              const isActive = isOngoing && i === activeIndex
              const marker = (
                <span
                  aria-hidden="true"
                  className={`relative z-[1] mt-0.5 size-4 shrink-0 rounded-full border-2 ${
                    isActive ? 'border-[var(--sage)] bg-[var(--sage)]' : 'border-[#dcc9a8] bg-[var(--ivory)]'
                  }`}
                />
              )
              const text = (
                <div>
                  <p className={`text-sm font-semibold ${isActive ? 'text-[var(--sage-deep)]' : ''}`}>{stop.label}</p>
                  <p className="text-xs text-[var(--muted)]">{stop.role}</p>
                </div>
              )
              return (
                <li key={`${stop.label}-${i}`} style={{ minHeight: ROUTE_ROW_HEIGHT }} className="relative">
                  {/* The circle used to sit outside the button — only the
                      label text was actually clickable, so clicking
                      directly on the marker itself did nothing. Both are
                      inside the same button now, the marker no longer
                      needs its own top offset (the button's own
                      items-start alignment handles that consistently for
                      both children). */}
                  {isOngoing ? (
                    <button type="button" onClick={() => setActiveIndex(i)} className="flex w-full items-start gap-3 text-left">
                      {marker}
                      {text}
                    </button>
                  ) : (
                    <div className="flex items-start gap-3">
                      {marker}
                      {text}
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        </div>
      )}

      {travelNotes.length > 0 && (
        <ul className="mt-3 space-y-1.5 border-t border-[#e6dbc9] pt-3 text-xs leading-5 text-[var(--muted)]">
          {travelNotes.map((note) => <li key={note}>{note}</li>)}
        </ul>
      )}
    </div>
  )
}

// The Overview tab's stat strip — one bordered unit, columns divided by
// hairlines rather than three separate shadowed cards, matching the
// reference: duration and traveller count only, budget folded in as the
// third column (with its comfort/budget/luxury level, which the reference
// example didn't need to show since it wasn't asked for one). Dates and
// destination mode are gone entirely — dates already show in the hero
// above, and destination mode read as internal plumbing no traveller
// actually needs on this screen.
function StatStrip({ trip }) {
  const nights = trip.start_date && trip.end_date
    ? Math.round((new Date(trip.end_date) - new Date(trip.start_date)) / 86400000)
    : null
  const days = nights != null && nights >= 0 ? nights + 1 : null

  const travellerSub = trip.trip_type === 'group' ? 'Group journey' : 'Solo journey'

  return (
    <div className="grid grid-cols-1 divide-y divide-[#e6dbc9] rounded-2xl border border-[#e0d4c0] bg-[var(--ivory)] shadow-[0_10px_28px_rgba(97,76,51,.09)] sm:grid-cols-3 sm:divide-x sm:divide-y-0">
      <StatCell icon={CalendarDays} label="Duration" value={days != null ? `${days} Days` : 'Not set yet'} sub="Trip duration" />
      <StatCell
        icon={Users}
        label="Travellers"
        value={trip.traveler_count ? `${trip.traveler_count} Traveller${trip.traveler_count === 1 ? '' : 's'}` : 'Not set yet'}
        sub={travellerSub}
      />
      <StatCell
        icon={Wallet}
        label="Budget (planned)"
        value={trip.budget_min || trip.budget_max ? `${formatMoney(trip.budget_min, trip.currency) || '?'} – ${formatMoney(trip.budget_max, trip.currency) || '?'}` : 'Not set yet'}
        sub="Estimated range"
      />
    </div>
  )
}

function StatCell({ icon: Icon, label, value, sub }) {
  return (
    <div className="flex flex-col gap-1 px-5 py-5">
      <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[1.3px] text-[var(--brown)]">
        <Icon size={13} /> {label}
      </p>
      <p className="font-display text-lg tracking-tight whitespace-nowrap">{value}</p>
      <p className="text-xs text-[var(--muted)]">{sub}</p>
    </div>
  )
}

// Sage has a real presence here rather than the plain beige-and-brown
// treatment used elsewhere — but as a solid-bordered outline, not a
// translucent sage fill: a low-opacity sage wash mixed with the page's own
// warm beige into a muddy grey-green that read as a mistake rather than a
// colour choice. A crisp ivory pill with a solid sage border and sage-deep
// text gets the same "real sage presence" without ever mixing the two.
function ChipList({ items }) {
  if (!items?.length) return null
  return (
    <div className="flex flex-wrap gap-2">
      {items.map((item) => (
        <span key={item} className="rounded-full border-2 border-[var(--sage)] bg-[var(--ivory)] px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[1px] text-[var(--sage-deep)]">
          {titleCase(item)}
        </span>
      ))}
    </div>
  )
}

// The icons8 morning/afternoon/night PNGs, dropped into public/icons —
// used as-is (native size differs per file, so each renders at a fixed
// display size) rather than substituting a lucide icon, matching how the
// EmptyDashboard tiles already use these same icons8 assets literally.
// "night" stands in for "evening": there's no dedicated evening icon in
// the set, and night's the closer of what exists to a day's final part.
function DayPart({ icon, label, text }) {
  if (!text) return null
  return (
    <p className="flex items-start gap-2">
      <img src={icon} alt="" aria-hidden="true" className="mt-0.5 size-4 shrink-0 object-contain" />
      <span><span className="font-semibold text-[var(--sage-deep)]">{label}</span> — {text}</span>
    </p>
  )
}

// destination(s)/dates/budget/travel style/status — the exact set the plan
// calls out for Overview.
function OverviewTab({ trip }) {
  const requirements = trip.special_requirements || {}
  const hasRequirements = Object.values(requirements).some((v) => v && String(v).trim())

  return (
    <div className="space-y-8">
      <StatStrip trip={trip} />

      {(trip.interests?.length > 0 || trip.accommodation_preference?.length > 0) && (
        <div className="space-y-4">
          {trip.interests?.length > 0 && (
            <div>
              <p className="mb-2 text-[10px] font-bold uppercase tracking-[1.3px] text-[var(--brown)]">Interests</p>
              <ChipList items={trip.interests} />
            </div>
          )}
          {trip.accommodation_preference?.length > 0 && (
            <div>
              <p className="mb-2 text-[10px] font-bold uppercase tracking-[1.3px] text-[var(--brown)]">Accommodation preference</p>
              <ChipList items={trip.accommodation_preference} />
            </div>
          )}
        </div>
      )}

      {hasRequirements && (
        <div>
          <p className="mb-2 text-[10px] font-bold uppercase tracking-[1.3px] text-[var(--brown)]">Special requirements</p>
          <div className="space-y-2">
            {Object.entries(requirements).filter(([, v]) => v && String(v).trim()).map(([key, value]) => (
              <p key={key} className="text-sm leading-6"><span className="font-semibold">{REQUIREMENT_LABELS[key] || titleCase(key)}:</span> {value}</p>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

// day-by-day, cost estimate, packing suggestions — the exact set the plan
// calls out for the AI Itinerary tab. Field names (route, feasibility,
// travel_notes, days[].morning/afternoon/evening, budget_breakdown,
// packing_suggestions) match aiService.js's normalised output exactly —
// every key is guaranteed present there, so nothing here needs an
// undefined guard beyond "does itinerary_json exist at all".
function ItineraryTab({ itinerary, isCreator, generating, generateError, onGenerate, travelerCount }) {
  if (!itinerary) {
    return (
      <div className="rounded-2xl border border-[#e6dbc9] bg-[var(--ivory)] px-6 py-10 text-center shadow-[0_10px_28px_rgba(97,76,51,.09)]">
        <Sparkles size={22} className="mx-auto text-[var(--sage-deep)]" />
        <p className="mt-3 text-sm text-[var(--muted)]">No itinerary generated yet.</p>
        {isCreator ? (
          <>
            <button
              type="button"
              onClick={onGenerate}
              disabled={generating}
              className="mt-5 inline-flex items-center gap-2 rounded-full bg-[var(--sage)] px-5 py-2.5 text-xs font-semibold text-[var(--ivory)] transition hover:bg-[var(--sage-deep)] disabled:cursor-wait disabled:opacity-70"
            >
              {generating ? 'Generating…' : 'Generate itinerary'}
            </button>
            {generateError && <p className="mt-3 text-xs text-[#9a4b3d]">{generateError}</p>}
          </>
        ) : (
          <p className="mt-1 text-xs text-[#a3927a]">Only the trip's creator can generate it.</p>
        )}
      </div>
    )
  }

  // route/travel_notes moved to the sidebar's Route panel (RoutePanel,
  // fed by TripDetailPage) — shown there once instead of duplicated here.
  const { days = [], budget_breakdown = {}, packing_suggestions = [] } = itinerary
  const currency = budget_breakdown.currency || 'PKR'
  const money = (value) => itineraryMoney(value, currency)

  // Itineraries generated before costs were itemised have no route_legs and
  // no per-day expenses. They still render; they simply show no line items.
  const routeLegs = itinerary.route_legs || []
  const legsForDay = (dayNumber) => routeLegs.filter((l) => l.day != null && l.day === dayNumber)
  // A leg the model didn't tag with a day would otherwise vanish from the
  // page while still counting toward the total — worse than showing it
  // somewhere slightly wrong.
  const orphanLegs = routeLegs.filter((l) => l.day == null || !days.some((d) => d.day === l.day))

  return (
    <div className="space-y-10">
      {/* Same disclosure the wizard shows. A traveller opening a saved trip
          is exactly as entitled to know which figures were checked online
          and which are estimates as the one who just generated it. */}
      <PriceProvenanceBanner research={itinerary.price_research} />

      {days.length > 0 && (
        <div>
          <h2 className="font-display text-2xl tracking-tight">Day by day</h2>
          <ol className="mt-5 space-y-4">
            {days.map((day) => (
              <li key={day.day} className="rounded-2xl border border-[#e6dbc9] bg-[var(--ivory)] px-5 py-4 shadow-[0_10px_26px_rgba(97,76,51,.09)]">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="font-display text-lg tracking-tight">Day {day.day}{day.title ? ` — ${day.title}` : ''}</p>
                  {day.estimated_cost != null && <p className="text-xs font-semibold text-[var(--sage-deep)]">≈ {money(day.estimated_cost)}</p>}
                </div>
                {day.destination && <p className="mt-1 flex items-center gap-1 text-xs text-[var(--muted)]"><MapPin size={12} /> {day.destination}</p>}
                {/* Travel first, and inside the day it happens on — a day
                    involving a flight shows that flight, priced, rather than
                    a total that quietly excluded it. */}
                {legsForDay(day.day).map((leg, i) => (
                  <TravelLeg key={`${leg.from}-${leg.to}-${i}`} leg={leg} money={money} />
                ))}

                <div className="mt-3 space-y-2 text-sm leading-6">
                  <DayPart icon="/icons/icons8-morning-64.png" label="Morning" text={day.morning} />
                  <DayPart icon="/icons/icons8-afternoon-100.png" label="Afternoon" text={day.afternoon} />
                  <DayPart icon="/icons/icons8-night-48.png" label="Evening" text={day.evening} />
                </div>

                {day.expenses?.length > 0 && (
                  <ul className="mt-4 space-y-1.5 border-t border-[#e6dbc9] pt-3">
                    {day.expenses.map((e, i) => (
                      <ExpenseLine key={e.id || i} expense={e} money={money} />
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ol>

          {orphanLegs.length > 0 && (
            <div className="mt-4 rounded-2xl border border-[#e6dbc9] bg-[var(--ivory)] px-5 py-4 shadow-[0_10px_26px_rgba(97,76,51,.09)]">
              <p className="text-sm font-semibold">Other travel</p>
              <p className="mt-0.5 text-xs text-[var(--muted)]">Counted in your total, but not tied to a specific day.</p>
              {orphanLegs.map((leg, i) => (
                <TravelLeg key={i} leg={leg} money={money} />
              ))}
            </div>
          )}
        </div>
      )}

      {(budget_breakdown.total != null) && (
        <div>
          <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[1.3px] text-[var(--brown)]"><Banknote size={13} /> Cost estimate</p>
              {/* Every figure the AI returns is a party-wide total, not a
                  per-traveller one — see aiService.js's prompt, which tells
                  the model the budget range itself is "TOTAL for the whole
                  party (not per person)" and to divide it across
                  travellers when planning. Worth saying out loud here
                  since a big number is easily misread as a per-person
                  figure. */}
              <p className="mt-1 text-xs text-[var(--muted)]">
                {travelerCount ? `Total for all ${travelerCount} traveller${travelerCount === 1 ? '' : 's'}, not per person.` : 'Total for the whole trip, not per person.'}
              </p>
            </div>
            {travelerCount != null && (
              <span className="flex items-center gap-1.5 rounded-full border border-[var(--sage)]/25 bg-[var(--sage)]/[.12] px-3 py-1.5 text-[10px] font-bold uppercase tracking-[1px] text-[var(--sage-deep)]">
                <Users size={12} /> {travelerCount} Traveller{travelerCount === 1 ? '' : 's'}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex flex-1 flex-wrap gap-3">
              {[
                [Bus, 'Transport', budget_breakdown.transport],
                [Building2, 'Stay', budget_breakdown.accommodation],
                [Utensils, 'Food', budget_breakdown.food],
                [Ticket, 'Activities', budget_breakdown.activities],
              ].map(([Icon, label, value]) => (
                <div key={label} className="flex flex-1 basis-[calc(50%-6px)] flex-col items-center gap-2 rounded-xl border border-[#e6dbc9] bg-[var(--ivory)] px-3 py-4 text-center shadow-[0_6px_16px_rgba(97,76,51,.08)] sm:basis-0">
                  <span className="grid size-9 place-items-center rounded-full bg-[#efe6d7] text-[var(--sage-deep)]">
                    <Icon size={16} />
                  </span>
                  <p className="text-[10px] font-bold uppercase tracking-[1px] text-[var(--brown)]">{label}</p>
                  <p className="text-sm font-semibold">{value != null ? money(value) : '—'}</p>
                </div>
              ))}
            </div>

            <span aria-hidden="true" className="hidden shrink-0 text-lg text-[#c9b691] sm:inline">
              ┈┈▶
            </span>

            <div className="w-full shrink-0 rounded-xl bg-[var(--sage)] px-4 py-4 text-center text-[var(--ivory)] shadow-[0_10px_24px_rgba(89,105,72,.38)] sm:w-auto sm:min-w-[140px]">
              <p className="text-[10px] font-bold uppercase tracking-[1px] opacity-85">Total (all travellers)</p>
              <p className="mt-1 text-xl font-semibold">{money(budget_breakdown.total)}</p>
              {budget_breakdown.item_count > 0 && (
                <p className="mt-1 text-[10px] opacity-85">
                  From {budget_breakdown.item_count} priced items{budget_breakdown.edited_by_user ? ', including yours' : ''}
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {packing_suggestions.length > 0 && (
        <div>
          <p className="mb-2 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[1.3px] text-[var(--brown)]"><Backpack size={13} /> Packing suggestions</p>
          <ChipList items={packing_suggestions} />
        </div>
      )}
    </div>
  )
}


