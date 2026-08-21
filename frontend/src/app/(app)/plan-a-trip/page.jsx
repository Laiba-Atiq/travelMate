'use client'

// Skeleton-in-progress, per the Plan a Trip Wizard plan (Section A): the
// eight input pages get built out one at a time from here, each one
// replacing its section's placeholder card. Trip Type (step 1) is real now
// — it creates the draft row and every step after it updates that same
// row. No `export const metadata` here, matching trips/[id]/page.jsx: both
// are 'use client' pages, and Next only allows the metadata export from a
// Server Component.

import { Suspense, useEffect, useRef, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import {
  Compass, MapPin, CalendarDays, Users, Wallet, Heart, ClipboardList, Sparkles,
  Car, Check, Route as RouteIcon,
} from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { tripApi } from '@/features/trips/api/tripApi'
import { TripTypeStep } from '@/features/trips/components/wizard/TripTypeStep'
import { DestinationStep } from '@/features/trips/components/wizard/DestinationStep'
import { DatesStep } from '@/features/trips/components/wizard/DatesStep'
import { TravellersStep } from '@/features/trips/components/wizard/TravellersStep'
import { BudgetStep } from '@/features/trips/components/wizard/BudgetStep'
import { PreferencesStep } from '@/features/trips/components/wizard/PreferencesStep'
import { RequirementsStep } from '@/features/trips/components/wizard/RequirementsStep'
import { AiPlannerStep } from '@/features/trips/components/wizard/AiPlannerStep'

// The eight stops on the sidebar bar — one per wizard input page from the
// plan doc (Trip Type through AI Trip Planner). Page 9 (Finalize)
// is deliberately NOT its own stop: it's the action at the bottom of the
// AI Trip Planner section, the same way "Download PDF" isn't a Route stop
// on the trip detail page even though it's the sidebar's other action.
//
// Solo and group trips share this exact same list — nothing here is a
// whole page that a solo trip skips. Where the two differ is inside a
// stop (Travellers shows its counters only for a group trip), never in
// which stops exist.
//
// `description` is deliberately ONE short line, not a spec — matching the
// landing page's own section copy (one sentence next to a big heading,
// never a paragraph). The full detail lives in the step's own UI once
// it's built, not in a caption above it.
//
// `optional: true` marks the two steps that never gate Continue —
// Preferences and Requirements both pass `ready` unconditionally, so
// everything in them can be left blank. Nothing else qualifies: Budget
// gates on a minimum AND a maximum, Travellers on a valid count, Dates on
// both dates, and the first two steps on the answers that create and
// locate the trip at all. Without this flag the sidebar presents all eight
// as equally obligatory, so the only way to discover a step was skippable
// was to reach it and notice Continue was already lit.
const STEPS = [
  { id: 'trip-type', icon: Compass, label: 'Solo or Group', sub: 'Solo or group', description: 'Just you, or a group to bring along.' },
  { id: 'destination', icon: MapPin, label: 'Destination', sub: 'Where from, where to', description: "Say where you're starting from, and add where you're going." },
  { id: 'dates', icon: CalendarDays, label: 'Dates', sub: 'Start and end', description: 'When the trip starts and ends.' },
  { id: 'travellers', icon: Users, label: 'Travellers', sub: "Who's coming", description: "Who's coming, and how many." },
  { id: 'budget', icon: Wallet, label: 'Budget', sub: 'Range and level', description: 'A range, a currency, and how you like to travel.' },
  { id: 'preferences', icon: Heart, label: 'Preferences', sub: 'Interests & stay', description: 'Interests, and where you like to stay.', optional: true },
  { id: 'requirements', icon: ClipboardList, label: 'Requirements', sub: 'Dietary, access, notes', description: "Anything the AI should plan around.", optional: true },
  { id: 'ai-planner', icon: Sparkles, label: 'AI Trip Planner', sub: 'Generate, review, finalize', description: 'Generate your itinerary, then review it.' },
]

// Same row height convention as RoutePanel in trips/[id]/page.jsx — the
// dashed connector and the car marker both position off this one constant.
const ROW_HEIGHT = 72

export default function PlanATripPage() {
  // useSearchParams needs a Suspense boundary around whatever reads it —
  // the whole page is client-rendered anyway (trip data can't be fetched
  // server-side, same reason Explore's pages can but this one can't), so
  // there's nothing meaningful in the fallback.
  return (
    <Suspense fallback={null}>
      <PlanATripWizard />
    </Suspense>
  )
}

function PlanATripWizard() {
  const { session } = useAuth()
  const router = useRouter()
  const searchParams = useSearchParams()
  const tripIdParam = searchParams.get('trip')

  const [trip, setTrip] = useState(null)
  const [activeIndex, setActiveIndex] = useState(0)
  const sectionRefs = useRef([])

  // Derived from the trip itself rather than tracked as its own state —
  // each step's "done" rule lives in exactly one place, here, instead of
  // every step's save handler remembering to also call setCompletedSteps.
  // Step 0 (Trip Type) counts as done once a draft exists at all — there's
  // no other way to create one in this wizard than picking a type first.
  // Step 1 (Destination) counts as done once origin_city is filled AND at
  // least one destination is picked (or the AI has been told to choose
  // instead) — origin_city is mandatory, same gate DestinationStep itself
  // uses for its own Continue button, not just autosaved quietly with no
  // consequence. Naming the trip happens at the very end of the wizard,
  // not here, so `title` plays no part in this step's completion.
  // Step 2 (Dates) counts as done once both start_date and end_date exist.
  // Step 3 (Travellers) counts as done once traveler_count is set,
  // mirroring TravellersStep's own Continue gate.
  // Step 4 (Budget) counts as done once both budget_min and budget_max are
  // set, mirroring BudgetStep's own Continue gate — currency always has a
  // value, so it doesn't factor in here.
  // Step 5 (Preferences) has no required field at all, so "done" is a
  // best guess: either chip group having a selection. A traveller who
  // deliberately picks "No preference" for BOTH stores NULL in both
  // columns, which is byte-for-byte identical to never having opened the
  // step — nothing in the schema distinguishes them, so that case shows
  // unticked. It's cosmetic (this set only drives the sidebar's
  // checkmarks, it gates nothing), and the alternative — ticking the step
  // the moment a draft exists — would claim progress on a step never
  // actually seen. Telling the two apart properly would need a real
  // "reviewed" flag on the trip.
  const completedSteps = new Set()
  if (trip) completedSteps.add(0)
  if (trip?.origin_city && (trip?.destinations?.length > 0 || trip?.destination_mode === 'ai_selected')) completedSteps.add(1)
  if (trip?.start_date && trip?.end_date) completedSteps.add(2)
  if (trip?.traveler_count) completedSteps.add(3)
  if (trip?.budget_min != null && trip?.budget_max != null) completedSteps.add(4)
  if (trip?.interests?.length > 0 || trip?.accommodation_preference?.length > 0) completedSteps.add(5)
  // Step 6 (Requirements) is optional end to end, so like Preferences this
  // ticks only once something is actually stored. cleanRequirements drops
  // blank keys and stores NULL when every key is blank, so a non-empty
  // object here genuinely means the traveller entered something.
  if (trip?.special_requirements && Object.keys(trip.special_requirements).length > 0) completedSteps.add(6)
  // Step 7 (AI Trip Planner) ticks once an itinerary exists — the step's
  // own work is done at that point. Finalize is the action at the
  // bottom of it, not a ninth stop (see the STEPS note above), and a trip
  // that's left draft with a generated itinerary has still completed
  // everything this step asks of it.
  if (trip?.itinerary_json) completedSteps.add(7)

  // Rehydrates an in-progress draft from ?trip=ID — the wizard is one long
  // page, not one route per step, so the URL is the only thing that
  // survives a refresh. Without this, reloading mid-wizard would silently
  // orphan the draft already created in step 1.
  useEffect(() => {
    if (!tripIdParam || !session) return
    let live = true
    tripApi.byId(tripIdParam).then((data) => {
      if (live) setTrip(data)
    }).catch(() => {})
    return () => { live = false }
  }, [tripIdParam, session])

  // Scroll-spy: whichever section crosses a thin band near the top of the
  // viewport becomes the active step, so the car moves as the page is
  // scrolled — not only on click. The band sits well above center
  // (-15% top / -70% bottom) so a step becomes active as soon as its
  // heading passes under the sticky header, not only once it's fully
  // in view.
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return
          const index = sectionRefs.current.indexOf(entry.target)
          if (index !== -1) setActiveIndex(index)
        })
      },
      { rootMargin: '-15% 0px -70% 0px', threshold: 0 }
    )
    sectionRefs.current.forEach((el) => el && observer.observe(el))
    return () => observer.disconnect()
  }, [])

  function scrollToStep(index) {
    sectionRefs.current[index]?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  // Shared by every step's save: stamps the trip into state, and — the
  // first time a trip exists — puts its id in the URL so a refresh from
  // here on rehydrates instead of losing the draft.
  function handleTripSaved(updated) {
    setTrip(updated)
    if (tripIdParam !== String(updated.id)) {
      router.replace(`/plan-a-trip?trip=${updated.id}`, { scroll: false })
    }
  }

  return (
    <main className="relative bg-[#f5ede2] pb-24">
      {/* No overflow-hidden here — this div is inset-0 on an already-relative
          parent, so it can't visually overflow it anyway, and overflow-hidden
          on an ancestor of a position:sticky element (the right-hand progress
          bar below) breaks sticky entirely: the browser stops treating the
          viewport as its scrolling context once a non-visible overflow sits
          between them, and it just scrolls away with the page instead of
          staying pinned. */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[url('/bg.png')] bg-cover bg-center opacity-25 mix-blend-multiply" />
      <div className="relative mx-auto max-w-6xl px-5 pt-12 sm:px-8">
        <div className="max-w-3xl border-l-2 border-[var(--sage)] pl-5 sm:pl-7">
          <p className="eyebrow">A considered way to travel</p>
          <h1 className="font-display text-4xl font-bold tracking-tight text-[var(--sage)] sm:text-6xl">Let’s put a trip together.</h1>
          <p className="mt-4 max-w-md text-sm leading-6 text-[var(--muted)]">Eight thoughtful steps, saved as you go.</p>
        </div>
      </div>

      <div className="relative mx-auto mt-12 grid max-w-6xl gap-12 px-5 sm:px-8 lg:grid-cols-[1fr_230px]">
        <div className="space-y-8">
          {STEPS.map((step, index) => (
            <StepSection
              key={step.id}
              index={index}
              step={step}
              sectionRef={(el) => (sectionRefs.current[index] = el)}
            >
              {index === 0 && (
                <TripTypeStep trip={trip} onSaved={handleTripSaved} onContinue={() => scrollToStep(1)} onSage={index % 2 !== 0} />
              )}
              {index === 1 && (
                <DestinationStep trip={trip} onSaved={handleTripSaved} onContinue={() => scrollToStep(2)} onSage={index % 2 !== 0} />
              )}
              {index === 2 && (
                <DatesStep trip={trip} onSaved={handleTripSaved} onContinue={() => scrollToStep(3)} onSage={index % 2 !== 0} />
              )}
              {index === 3 && (
                <TravellersStep trip={trip} onSaved={handleTripSaved} onContinue={() => scrollToStep(4)} onSage={index % 2 !== 0} />
              )}
              {index === 4 && (
                <BudgetStep trip={trip} onSaved={handleTripSaved} onContinue={() => scrollToStep(5)} onSage={index % 2 !== 0} />
              )}
              {index === 5 && (
                <PreferencesStep trip={trip} onSaved={handleTripSaved} onContinue={() => scrollToStep(6)} onSage={index % 2 !== 0} />
              )}
              {index === 6 && (
                <RequirementsStep trip={trip} onSaved={handleTripSaved} onContinue={() => scrollToStep(7)} onSage={index % 2 !== 0} />
              )}
              {/* No onContinue — this is the last step. It ends the wizard
                  (Finalize) rather than handing off to another. */}
              {index === 7 && (
                <AiPlannerStep trip={trip} onSaved={handleTripSaved} onSage={index % 2 !== 0} />
              )}
            </StepSection>
          ))}
        </div>

        <aside className="lg:pt-2">
          <div className="sticky top-24"><WizardStepper steps={STEPS} activeIndex={activeIndex} completedSteps={completedSteps} onSelect={scrollToStep} /></div>
        </aside>
      </div>
    </main>
  )
}

// One section per step — same proportions as a landing-page section:
// eyebrow, one big display heading, one short line, then the content.
// Steps with a real build pass `children` (see step 0/TripTypeStep above)
// and that replaces the "not built yet" placeholder entirely. Its own
// styling matches the landing page's own "Coming soon" sections
// (LandingPage.jsx's placeholderSections) exactly — same badge colour,
// same pill — rather than inventing a second "unbuilt" look. `scroll-mt-28`
// keeps a clicked-to section clear of the app's sticky header (h-16)
// instead of landing flush under it. `rounded-t-[2rem]` only, no rounding
// on the bottom corners — the same silhouette as the landing page's own
// sage destinations panel (LandingPage.jsx's DestinationsSection: round on
// top, flat where it meets what comes after it), reused here as this
// page's version of that motif rather than a plain uniform card.
function StepSection({ step, index, sectionRef, children }) {
  const Icon = step.icon
  const onSage = index % 2 !== 0
  return (
    <section
      id={step.id}
      ref={sectionRef}
      // overflow-hidden stays conditional on Destination alone, same as
      // before — NOT extended to every section, even though the texture
      // overlay below now covers every card. The overlay carries its own
      // `rounded-t-[2rem]` (matching the section's own radius) instead of
      // relying on a clipping ancestor, specifically so this rule doesn't
      // have to grow to cover it. The Dates step needs to stay off this
      // list permanently: overflow:hidden on an ancestor of a
      // 3D-transformed element (its calendar flip) flattens the 3D
      // rendering context in most browsers, which is exactly why that
      // flip once compiled and ran correctly in isolation but never
      // visibly rotated inside the real page. Destination alone still
      // needs it — its signpost decoration is deliberately offset
      // (-right-2) past the card's own edge, which self-rounding can't fix.
      className={`relative scroll-mt-28 rounded-t-[2rem] px-5 py-8 sm:px-9 sm:py-10 ${step.id === 'destination' ? 'overflow-hidden' : ''} ${
        onSage
          ? 'border-2 border-[rgba(255,253,249,.7)] bg-[var(--sage-deep)] shadow-[0_18px_50px_rgba(255,253,249,.28)]'
          : 'border-2 border-[rgba(115,131,93,.55)] bg-gradient-to-b from-[var(--ivory)]/80 to-[var(--beige)] shadow-[0_18px_50px_rgba(115,131,93,.22)]'
      }`}
    >
      {/* Same bg.png grain the page's own background wears (see the <main>
          overlay further down), now on every card, not just the sage
          ones — an ivory card with no texture next to a textured sage
          card read inconsistent. Blend mode and strength differ by base:
          `overlay` lets the texture's light flecks read as warm
          beige/brown speckling against the dark sage base (bumped to
          opacity-60, up from an initial 40 that read too faint);
          `multiply` suits the light ivory/beige base instead — the same
          mode <main>'s own overlay uses over a light background — held a
          little lower (opacity-45) since a light base has far less
          headroom before the grain reads as dirt rather than texture.
          `rounded-t-[2rem]` on the div itself (matching the section) means
          this doesn't depend on the section's own overflow-hidden, which
          stays reserved for Destination's signpost alone. */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 rounded-t-[2rem] bg-[url('/bg.png')] bg-cover bg-center ${
          onSage ? 'opacity-60 mix-blend-overlay' : 'opacity-45 mix-blend-multiply'
        }`}
      />

      {/* Same decorative signpost as the landing page's own destinations
          section (LandingPage.jsx's DestinationsSection) — scaled down and
          moved to the corner for a card rather than a full viewport
          section. Only on the Destination step itself: it fits that one
          thematically (wayfinding) and would just be repetition on the
          other sage sections. */}
      {step.id === 'destination' && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-2 top-2 hidden h-28 w-20 bg-contain bg-top bg-no-repeat opacity-35 mix-blend-multiply sm:block"
          style={{ backgroundImage: 'url(/signpost.png)' }}
        />
      )}

      {/* `relative` here (new) — not for its own positioning, but to lift
          this whole block into the same paint layer as the absolute
          texture overlay above it. Static, non-positioned content always
          paints BELOW positioned siblings in CSS's stacking order, no
          matter which one comes first in the markup — the same trap that
          once hid the (since-reverted) hero video behind <main>'s own
          background. Without this, the full-card texture overlay would
          render on top of the heading and every step's real UI instead of
          behind it. `relative` + coming after the overlay in the DOM is
          what let <main>'s own bg.png overlay sit behind its content
          further up this file; same fix, reused here. */}
      <div className="relative">
        {/* Not the shared `.eyebrow` class here — it sets its own `color` in
            globals.css, declared AFTER Tailwind's utilities in that file, so
            on equal specificity it always wins the cascade regardless of
            which text-color utility comes later in this className string.
            That pinned every "Step X of Y" label to brown even on a sage
            section, unreadably. Same visual recipe, spelled out in plain
            utilities instead, so the conditional colour actually applies. */}
        <p className={`mb-4 text-[10px] font-bold uppercase tracking-[2.4px] ${onSage ? 'text-[#ead7bd]' : 'text-[var(--brown)]'}`}>Step {index + 1} of {STEPS.length}</p>
        <h2 className={`font-display text-4xl tracking-tight sm:text-5xl ${onSage ? 'text-[var(--ivory)]' : ''}`}>{step.label}</h2>
        <p className={`mt-3 max-w-md text-sm leading-6 ${onSage ? 'text-white/80' : 'text-[var(--muted)]'}`}>{step.description}</p>

        <div className="mt-7">
          {children || (
            <div className="flex min-h-56 flex-col items-center justify-center rounded-2xl border border-dashed border-[#dcc9a8] bg-[#fffdf9]/70 px-6 py-12 text-center">
              <span className="grid size-12 place-items-center rounded-2xl bg-[#ead8bf] text-[var(--brown)]">
                <Icon size={22} />
              </span>
              <span className="mt-6 inline-flex items-center gap-2 rounded-full bg-[#f5efe4] px-4 py-2 text-xs text-[#7b6047]">
                Coming soon <CalendarDays size={15} />
              </span>
            </div>
          )}
        </div>
      </div>
    </section>
  )
}

// The right-side bar — same visual and motion recipe as RoutePanel in
// trips/[id]/page.jsx (dashed connector, sage car marker, plain CSS `top`
// transition rather than framer-motion — see that file's own note on
// why), reused for wizard steps instead of trip destinations. The car
// always moves, both on click and as the page scrolls; RoutePanel only
// ever showed it for an ongoing trip, but a wizard is "in progress" the
// whole time it's open, so there's no gated/static variant here.
//
// A step's marker distinguishes two different things: `isActive` is just
// "which section is under the sticky header right now" (scroll position),
// `completedSteps` is "which steps actually have saved data" — scrolling
// past Destination without filling it in should not look the same as
// having filled it in and scrolled on.
function WizardStepper({ steps, activeIndex, completedSteps, onSelect }) {
  return (
    <div className="ml-auto max-w-[230px]">
      <p className="eyebrow flex items-center justify-end gap-1.5 text-right">
        Your progress <RouteIcon size={13} />
      </p>

      <div className="relative mt-4 pr-8">
        <div
          aria-hidden="true"
          className="absolute right-[8px] top-2 border-l-2 border-dashed border-[#dcc9a8]"
          style={{ height: (steps.length - 1) * ROW_HEIGHT }}
        />

        <div
          aria-hidden="true"
          className="absolute right-0.5 z-10 grid size-4 place-items-center rounded-full bg-[var(--sage)] text-[var(--ivory)] shadow-[0_4px_10px_rgba(89,105,72,.45)] transition-[top] duration-500 ease-[cubic-bezier(.22,.61,.36,1)]"
          style={{ top: activeIndex * ROW_HEIGHT + 2 }}
        >
          <Car size={10} />
        </div>

        <ul>
          {steps.map((step, i) => {
            const isActive = i === activeIndex
            const isCompleted = completedSteps.has(i)
            return (
              <li key={step.id} style={{ minHeight: ROW_HEIGHT }} className="relative">
                <button type="button" onClick={() => onSelect(i)} className="flex w-full items-start justify-end gap-3 text-right">
                  <div>
                    {/* The tag sits BEFORE the label because the whole
                        column is right-aligned — placed after, it would
                        drift to the far edge and read as attached to the
                        next row's marker rather than to this label. */}
                    <div className="flex items-center justify-end gap-1.5">
                      {step.optional && (
                        <span className="rounded-full border border-[#dcc9a8] px-1.5 py-px text-[9px] font-bold uppercase tracking-[1px] text-[var(--brown)]">
                          Optional
                        </span>
                      )}
                      <p className={`text-sm font-semibold ${isActive ? 'text-[var(--sage-deep)]' : ''}`}>{step.label}</p>
                    </div>
                    <p className="text-xs text-[var(--muted)]">{step.sub}</p>
                  </div>
                  <span
                    aria-hidden="true"
                    className={`relative z-[1] mt-0.5 grid size-4 shrink-0 place-items-center rounded-full border-2 ${
                      isCompleted ? 'border-[var(--sage)] bg-[var(--sage)]' : isActive ? 'border-[var(--sage)] bg-[var(--ivory)]' : 'border-[#dcc9a8] bg-[var(--ivory)]'
                    }`}
                  >
                    {isCompleted && <Check size={9} strokeWidth={3} className="text-[var(--ivory)]" />}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      </div>
    </div>
  )
}
