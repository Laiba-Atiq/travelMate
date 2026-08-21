'use client'

// Step 2 of the Plan a Trip wizard — origin_city, destinations, country,
// destination_mode. Every text field autosaves (debounced); picking a
// destination or toggling the mode saves immediately, same "commit
// visibly" feel as TripTypeStep rather than a Save button somewhere the
// traveller has to remember to press.
//
// `title` deliberately does NOT live here — naming happens at the very
// end of the wizard instead, once there's an actual trip to name rather
// than a blank draft. Nothing in this step reads or writes it.
//
// origin_city is mandatory, not a nice-to-have — Continue stays disabled
// without it exactly like it does without a destination pick, and the
// sidebar's own "done" check for this step (page.jsx) mirrors the same
// rule. This step's real "done" gate is origin_city filled in AND at
// least one destination picked (or the AI told to choose instead).
//
// Two real states for how a destination gets added — "Enter manually"
// (type it, no lookup) vs "Let the AI choose" — which is the actual
// `destination_mode` toggle. "Explore destinations" sits next to it as its
// own action, not a third state of that toggle: it opens the real
// /explore section in a new tab rather than an embedded copy of it here.
// Opening in a new tab (rather than navigating this one away, or
// rebuilding Explore's country/destination browsing inline) means the
// draft stays open and mid-edit exactly as it was — nothing to lose, and
// nothing extra to build for a "come back with a pick attached" round
// trip. The traveller browses, then uses "Enter manually" to add what
// they found. Revisit once Explore's own "Plan a trip to X" button (still
// a disabled stub — see the Destination Detail page) is wired up to a
// real return flow.

import { useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { Check, Compass, ExternalLink, PenLine, Plus, Sparkles, X } from 'lucide-react'
import { tripApi } from '@/features/trips/api/tripApi'
import { StepDraftGuard, StepStatusBar } from '@/features/trips/components/wizard/StepShell'
import { SAVE_DELAY } from '@/features/trips/components/wizard/wizardHelpers'

// `onSage` — whether the wizard section this step landed in is the sage-
// coloured alternate rather than ivory (see page.jsx's StepSection). This
// component's own card (origin/destinations) always sits on its own light
// backdrop regardless, but the status row below it — "Saved.", the hint
// text, error messages — sits directly on the section's own background,
// so it's the one place colours actually need to flip.
export function DestinationStep({ trip, onSaved, onContinue, onSage = false }) {
  const [originCity, setOriginCity] = useState(trip?.origin_city || '')
  const [country, setCountry] = useState(trip?.country || '')
  const [destinations, setDestinations] = useState(trip?.destinations || [])

  // The real destination_mode toggle — 'type' saves as 'manual', 'ai'
  // saves as 'ai_selected'. "Explore destinations" is a separate action
  // button rendered alongside this, not a third value of this state.
  const [pickMode, setPickMode] = useState(() => (trip?.destination_mode === 'ai_selected' ? 'ai' : 'type'))

  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const saveTimer = useRef(null)

  // Only re-syncs when a DIFFERENT trip loads under this step (e.g. the
  // ?trip= rehydration in the parent resolving after this step already
  // mounted) — never on our own save responses, or every keystroke would
  // fight the local input value it just produced.
  useEffect(() => {
    if (!trip) return
    setOriginCity(trip.origin_city || '')
    setCountry(trip.country || '')
    setPickMode(trip.destination_mode === 'ai_selected' ? 'ai' : 'type')
    setDestinations(trip.destinations || [])
  }, [trip?.id])

  useEffect(() => () => { if (saveTimer.current) clearTimeout(saveTimer.current) }, [])

  // Picks up destinations added from the Explore tab.
  //
  // Two triggers, because neither alone is enough. The broadcast updates this
  // tab the instant something is added, even while it sits in the background
  // — but BroadcastChannel isn't everywhere, and a message sent while this
  // component was unmounted is simply gone. The focus refetch is the
  // backstop: whatever happened over there, coming back to this tab
  // reconciles it. Both just re-read the trip, so running both is harmless.
  useEffect(() => {
    if (!trip?.id) return
    let live = true

    // Updates this step's OWN state as well as the parent's. Calling onSaved
    // alone was not enough and looked like the add had failed: the rehydrate
    // effect above is keyed on trip.id so it can't fight the text being
    // typed, and the id doesn't change when a destination is added from
    // Explore — so the new trip reached the parent while this list carried on
    // showing the old one, and Continue stayed gated on stale state.
    //
    // Only the destination fields are taken. originCity and country are text
    // inputs that may be mid-edit and unsaved; overwriting them from the
    // server would discard whatever is being typed right now.
    const pull = () => {
      tripApi
        .byId(trip.id)
        .then((updated) => {
          if (!live) return
          setDestinations(updated.destinations || [])
          setPickMode(updated.destination_mode === 'ai_selected' ? 'ai' : 'type')
          onSaved(updated)
        })
        .catch(() => {})
    }

    let channel = null
    try {
      channel = new BroadcastChannel('travelmate-trip-updated')
      channel.onmessage = (event) => {
        if (String(event.data?.tripId) === String(trip.id)) pull()
      }
    } catch {
      // Unsupported — the focus listener below still covers it.
    }

    window.addEventListener('focus', pull)
    return () => {
      live = false
      window.removeEventListener('focus', pull)
      if (channel) channel.close()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trip?.id])

  const destinationMode = pickMode === 'ai' ? 'ai_selected' : 'manual'

  function scheduleSave(overrides, { immediate = false } = {}) {
    if (!trip?.id) return
    if (saveTimer.current) clearTimeout(saveTimer.current)

    const payload = {
      origin_city: overrides.origin_city ?? originCity,
      country: overrides.country ?? country,
      destination_mode: overrides.destination_mode ?? destinationMode,
      destinations: overrides.destinations ?? destinations,
    }

    const run = async () => {
      setSaving(true)
      setError('')
      try {
        const updated = await tripApi.update(trip.id, payload)
        onSaved(updated)
      } catch (err) {
        setError(err.message || 'Could not save. Please try again.')
      } finally {
        setSaving(false)
      }
    }

    if (immediate) run()
    else saveTimer.current = setTimeout(run, SAVE_DELAY)
  }

  function handleOriginChange(e) {
    const value = e.target.value
    setOriginCity(value)
    scheduleSave({ origin_city: value })
  }
  function handleCountryChange(e) {
    const value = e.target.value
    setCountry(value)
    scheduleSave({ country: value })
  }
  function handlePickModeChange(next) {
    if (next === pickMode) return
    setPickMode(next)
    const nextDestinationMode = next === 'ai' ? 'ai_selected' : 'manual'
    const overrides = { destination_mode: nextDestinationMode }
    // Switching TO the AI choosing discards whatever was manually added —
    // the two are mutually exclusive ways of filling `destinations`.
    // Leaving stale manual picks in place while telling the AI to choose
    // everything itself is exactly what read as a bug: "Your route so far"
    // kept showing them even after this mode said the AI owns that list now.
    if (next === 'ai' && destinations.length > 0) {
      setDestinations([])
      overrides.destinations = []
    }
    scheduleSave(overrides, { immediate: true })
  }
  function addDestination(name) {
    const trimmed = name.trim()
    if (!trimmed || destinations.includes(trimmed)) return
    const next = [...destinations, trimmed]
    setDestinations(next)
    scheduleSave({ destinations: next }, { immediate: true })
  }
  function removeDestination(name) {
    const next = destinations.filter((d) => d !== name)
    setDestinations(next)
    scheduleSave({ destinations: next }, { immediate: true })
  }

  if (!trip?.id) return <StepDraftGuard icon={Compass} />

  // origin_city is mandatory — Continue stays gated on it same as the
  // destination pick itself, not just autosaved quietly in the background.
  const hasOrigin = originCity.trim().length > 0
  const hasPickedDestination = destinations.length > 0 || pickMode === 'ai'
  const canContinue = hasOrigin && hasPickedDestination

  return (
    <div className="space-y-6">
      {/* Its own card — no longer sharing one box with the picker options
          below. Fully opaque background: a translucent one here let the
          sage section's own colour bleed through and tint the card green,
          which read as a mistake, not a wash. */}
      <div className="flex items-center gap-3 rounded-[26px] border border-white/80 bg-[var(--ivory)] p-6 shadow-[0_18px_42px_rgba(97,76,51,.12)] sm:p-8">
        <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-[#e8e1d1] shadow-[0_6px_16px_rgba(89,105,72,.12)]">
          <img src="/icons/icons8-home-50.png" alt="" aria-hidden="true" className="size-5 object-contain" />
        </span>
        <input
          value={originCity}
          onChange={handleOriginChange}
          placeholder="Setting off from — e.g. Johar Town, Lahore"
          className="w-full bg-transparent text-base placeholder:text-[#a3927a] focus:outline-none sm:text-lg"
        />
      </div>

      {/* One bordered unit, top to bottom — the three-cell selector,
          whatever's relevant to the active pick (the manual-entry field,
          or the AI's country field + its hint), AND "Your route so far",
          all inside the same box now. Separate boxes each with their own
          border/shadow read as scattered pieces, not one coherent flow
          from "how do I add a destination" to "here's what I've added" —
          the second box being right underneath the first didn't fix that,
          it just moved the same problem down one level. Manual entry, AI,
          and Explore stay three real, distinct things — the first two
          keep their own checkbox-style indicator (a real, persisted
          choice — destination_mode); Explore keeps its external-link cue
          instead of a checkbox, since clicking it doesn't select anything
          here, it opens the real Explore section in a new tab (see the
          top-of-file note on why a new tab rather than an embedded
          browser or a same-tab redirect). No expanded content inside any
          cell of the selector row itself, though — squeezing an input
          into a third of that row read congested and left it uneven;
          whatever's active shows once, full width, in its own section of
          this same box instead. */}
      <div className="overflow-hidden rounded-[26px] border border-white/80 bg-[var(--ivory)] shadow-[0_18px_42px_rgba(97,76,51,.12)]">
        <div className="grid divide-y divide-[#e6dbc9] sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          <PickCell active={pickMode === 'type'} icon={PenLine} label="Enter manually" onClick={() => handlePickModeChange('type')} />
          <PickCell active={pickMode === 'ai'} icon={Sparkles} label="Let the AI choose" onClick={() => handlePickModeChange('ai')} />

          <button
            type="button"
            // The trip id goes with them so Explore can offer "Add to trip"
            // on each destination and write the pick straight back — the
            // whole point of the separate tab was keeping this draft open,
            // and before this the traveller still had to retype whatever
            // they found.
            onClick={() => window.open(`/explore?trip=${encodeURIComponent(trip.id)}`, '_blank', 'noopener,noreferrer')}
            className="flex items-center gap-3 px-5 py-4 text-left transition hover:bg-[#f5efe4]"
          >
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-[#efe6d7] text-[var(--sage-deep)]">
              <Compass size={16} />
            </span>
            <span className="flex-1 text-sm font-semibold">Explore destinations</span>
            <ExternalLink size={14} className="shrink-0 text-[var(--sage-deep)]" />
          </button>
        </div>

        <div className="border-t border-[#e6dbc9] p-5">
          {pickMode === 'type' ? (
            <ManualEntry onAdd={addDestination} />
          ) : (
            <div className="max-w-xs">
              <input
                value={country}
                onChange={handleCountryChange}
                placeholder="Scope it to a country — optional"
                className="w-full rounded-xl border border-[#e0d4c0] bg-[var(--ivory)] px-3.5 py-2.5 text-sm focus:border-[var(--sage)] focus:outline-none"
              />
              <p className="mt-3 flex items-start gap-2 text-xs leading-5 text-[var(--muted)]">
                <Sparkles size={13} className="mt-0.5 shrink-0 text-[var(--sage-deep)]" />
                Leave it blank and the AI can choose anywhere — you'll see the pick in Step 8.
              </p>
            </div>
          )}
        </div>

        {(originCity || destinations.length > 0) && (
          <div className="p-5 pt-0">
            <RouteSoFar originCity={originCity} destinations={destinations} onRemove={removeDestination} />
          </div>
        )}
      </div>

      {/* 'hidden' rather than a disabled button: this step's hint is
          specific about WHICH of the two requirements is outstanding, and
          it reads better occupying the row on its own than sitting beside
          a greyed-out button repeating that something's missing. */}
      <StepStatusBar
        saving={saving}
        error={error}
        ready={canContinue}
        onSage={onSage}
        hint={!hasOrigin ? "Tell us where you're leaving from to continue." : 'Add a destination — or switch to "Let the AI choose" — to continue.'}
        continueLabel="Continue to Dates"
        onContinue={onContinue}
        continueWhenNotReady="hidden"
      />
    </div>
  )
}

// A real, persisted choice (destination_mode) — the checkbox-style circle
// is the whole point: each cell is its own thing within the shared box,
// not a value dependent on its neighbours. No border/shadow/rounding of
// its own — the outer wrapper in DestinationStep owns all of that now;
// this is just a padded row, active state carried entirely by the
// checkbox filling in.
function PickCell({ active, icon: Icon, label, onClick }) {
  return (
    <button type="button" onClick={onClick} className="flex items-center gap-3 px-5 py-4 text-left transition hover:bg-[#f5efe4]">
      <span
        aria-hidden="true"
        className={`grid size-5 shrink-0 place-items-center rounded-full border-2 transition-colors ${
          active ? 'border-[var(--sage)] bg-[var(--sage)]' : 'border-[#dcc9a8] bg-[var(--ivory)]'
        }`}
      >
        {active && (
          <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 420, damping: 20 }}>
            <Check size={11} strokeWidth={3} className="text-[var(--ivory)]" />
          </motion.span>
        )}
      </span>
      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-[#efe6d7] text-[var(--sage-deep)]">
        <Icon size={16} />
      </span>
      <span className="text-sm font-semibold">{label}</span>
    </button>
  )
}

// Plain typed entry — no suggestions, no catalog lookup. For a traveller
// who already knows exactly where they're going and just wants it in the
// list.
function ManualEntry({ onAdd }) {
  const [value, setValue] = useState('')

  function submit() {
    if (!value.trim()) return
    onAdd(value.trim())
    setValue('')
  }

  return (
    <div className="flex max-w-md gap-2">
      <input
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            submit()
          }
        }}
        placeholder="Type a place — e.g. Hunza Valley"
        className="min-w-0 flex-1 rounded-xl border border-[#e0d4c0] bg-[var(--ivory)] px-4 py-2.5 text-sm focus:border-[var(--sage)] focus:outline-none"
      />
      <button
        type="button"
        onClick={submit}
        className="flex shrink-0 items-center gap-1.5 rounded-xl bg-[var(--sage)] px-4 py-2.5 text-xs font-semibold text-[var(--ivory)] transition hover:bg-[var(--sage-deep)]"
      >
        <Plus size={14} /> Add
      </button>
    </div>
  )
}

// Shown regardless of which sub-tab is active — the same dashed-line/
// circle-marker language as the trip detail page's own Route panel, the
// payoff for watching the trip actually take shape rather than filling a
// plain text field.
function RouteSoFar({ originCity, destinations, onRemove }) {
  if (!originCity && destinations.length === 0) return null
  return (
    <div className="max-w-md">
      <p className="eyebrow mb-0">Your route so far</p>
      <ul className="mt-3 space-y-4 border-l-2 border-dashed border-[#dcc9a8] pl-4">
        {originCity && (
          <li className="relative">
            <span aria-hidden="true" className="absolute -left-[21px] top-0.5 size-3 rounded-full border-2 border-[var(--sage)] bg-[var(--sage)]" />
            <p className="text-sm font-semibold">{originCity}</p>
            {/* "Starting point", not "Origin city" — a traveller in Johar
                Town touring Lahore's inner city is making a real journey,
                and asking for a city would flatten it to "Lahore → Lahore". */}
            <p className="text-xs text-[var(--muted)]">Starting point</p>
          </li>
        )}
        {destinations.map((name, i) => (
          <motion.li
            key={name}
            initial={{ opacity: 0, x: -8 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.25 }}
            className="group relative"
          >
            <span aria-hidden="true" className="absolute -left-[21px] top-0.5 size-3 rounded-full border-2 border-[#dcc9a8] bg-[var(--ivory)]" />
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-sm font-semibold">{name}</p>
                <p className="text-xs text-[var(--muted)]">
                  {destinations.length === 1 ? 'Main destination' : i === destinations.length - 1 ? 'Final stop' : `Stop ${i + 1}`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onRemove(name)}
                className="rounded-full p-1 text-[var(--muted)] opacity-0 transition group-hover:opacity-100 hover:text-[#9a4b3d]"
              >
                <X size={14} />
              </button>
            </div>
          </motion.li>
        ))}
      </ul>
    </div>
  )
}
