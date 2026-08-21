'use client'

// Step 4 of the Plan a Trip wizard — traveler_count and age_groups.
// Everything here is click-driven (counters, option chips) — no text field
// anywhere, so every change saves immediately, same "commit visibly" feel
// as TripTypeStep rather than a debounced autosave waiting for typing to
// settle.
//
// "Solo" means literally one traveller — the organiser, alone. There is
// nothing to ask, so this step renders NO controls at all for a solo trip.
// traveler_count is force-corrected to 1 in the background the moment a
// trip is solo (see the rehydration effect) — even if it was something else
// a moment ago because Step 1 just got flipped back from Group.
//
// Group is the mirror of that: it means MORE than one traveller, so its
// counter floors at 2 (MIN_GROUP_TRAVELLERS), never 1. A group trip for one
// person is just a solo trip described wrong.
//
// The traveller-count default is committed to the trip the first time this
// step finds nothing saved yet — a shown default that was never actually
// saved would let someone Continue while traveler_count is still null in
// the database.

import { useEffect, useRef, useState } from 'react'
import { Minus, Plus, Users } from 'lucide-react'
import { tripApi } from '@/features/trips/api/tripApi'
import { OptionChip } from '@/features/trips/components/wizard/OptionChip'
import { StepCard, StepDraftGuard, StepStatusBar } from '@/features/trips/components/wizard/StepShell'
import { titleCase } from '@/features/trips/components/wizard/wizardHelpers'

const MIN_GROUP_TRAVELLERS = 2

export function TravellersStep({ trip, onSaved, onContinue, onSage = false }) {
  const isGroup = trip?.trip_type === 'group'

  const [travelerCount, setTravelerCount] = useState(trip?.traveler_count || 1)
  const [ageGroups, setAgeGroups] = useState(trip?.age_groups || [])
  const [ageGroupOptions, setAgeGroupOptions] = useState([])

  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const backfilledRef = useRef(null)

  useEffect(() => {
    tripApi.plannerOptions().then((data) => setAgeGroupOptions(data.age_groups || [])).catch(() => {})
  }, [])

  useEffect(() => {
    if (!trip) return
    const solo = trip.trip_type !== 'group'
    // Both directions are corrections, not just defaults — solo is locked
    // to exactly 1, group to at least 2. A trip that was the other type a
    // moment ago carries the wrong count until this fixes it, and for solo
    // there's no control on screen anymore for the traveller to fix it
    // themself.
    const initialCount = solo ? 1 : Math.max(trip.traveler_count || MIN_GROUP_TRAVELLERS, MIN_GROUP_TRAVELLERS)
    setTravelerCount(initialCount)
    setAgeGroups(trip.age_groups || [])

    // Keyed on id+trip_type, not just id — without that, correcting once
    // after a Solo↔Group flip would lock the guard for the rest of this
    // trip's life, and flipping back again later would stop re-firing the
    // fix. Guards against re-triggering on the rehydration that follows
    // this same save's own onSaved() call, which is the actual loop this
    // exists to prevent — that one re-runs with identical id AND trip_type.
    const needsCountFix =
      trip.traveler_count == null ||
      (solo && trip.traveler_count !== 1) ||
      (!solo && trip.traveler_count < MIN_GROUP_TRAVELLERS)
    const backfillKey = `${trip.id}:${trip.trip_type}`
    if (needsCountFix && backfilledRef.current !== backfillKey) {
      backfilledRef.current = backfillKey
      tripApi.update(trip.id, { traveler_count: initialCount }).then((updated) => onSaved(updated)).catch(() => {})
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trip?.id, trip?.trip_type])

  function scheduleSave(overrides) {
    if (!trip?.id) return
    setSaving(true)
    setError('')
    const payload = {
      traveler_count: overrides.traveler_count ?? travelerCount,
      age_groups: overrides.age_groups ?? ageGroups,
    }
    tripApi
      .update(trip.id, payload)
      .then((updated) => onSaved(updated))
      .catch((err) => setError(err.message || 'Could not save. Please try again.'))
      .finally(() => setSaving(false))
  }

  function handleTravelerCountChange(next) {
    const clamped = Math.max(isGroup ? MIN_GROUP_TRAVELLERS : 1, next)
    setTravelerCount(clamped)
    scheduleSave({ traveler_count: clamped })
  }
  function toggleAgeGroup(group) {
    const next = ageGroups.includes(group) ? ageGroups.filter((g) => g !== group) : [...ageGroups, group]
    setAgeGroups(next)
    scheduleSave({ age_groups: next })
  }
  function clearAgeGroups() {
    setAgeGroups([])
    scheduleSave({ age_groups: [] })
  }
  if (!trip?.id) return <StepDraftGuard icon={Users} />

  // Solo has nothing that could ever block Continue — travelerCount is
  // locked to 1 with no control to break that. Written out explicitly
  // anyway (rather than just `true`) so the rule stays legible if a real
  // per-solo requirement shows up later.
  const canContinue = isGroup ? travelerCount >= MIN_GROUP_TRAVELLERS : travelerCount === 1

  return (
    <div className="space-y-6">
      {!isGroup ? (
        <SoloNotice />
      ) : (
        <>
          <CounterCard
            icon={Users}
            label="Total travellers"
            sub="Everyone included, you too."
            value={travelerCount}
            onChange={handleTravelerCountChange}
            min={MIN_GROUP_TRAVELLERS}
          />

          {/* aiService.js feeds this to the planner as "Ages present: ...",
              so it shapes the itinerary — a family or friend trip is the
              case most likely to include infants or seniors. */}
          <StepCard>
            <p className="text-sm font-semibold">Who's coming</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {/* "Doesn't matter" rather than "No preference", which is what
                  the two chip groups in PreferencesStep still say. Those ask
                  what the traveller WANTS, so declining to choose is a real
                  preference. This one asks who is actually coming — a fact
                  about the party, not a taste — so "no preference" read as
                  answering a question that was never asked. */}
              <OptionChip active={ageGroups.length === 0} label="Doesn't matter" onClick={clearAgeGroups} />
              {ageGroupOptions.map((group) => (
                <OptionChip key={group} active={ageGroups.includes(group)} label={titleCase(group)} onClick={() => toggleAgeGroup(group)} />
              ))}
            </div>
          </StepCard>
        </>
      )}

      {/* `answered` is pinned true rather than following canContinue —
          this step backfills a valid traveller count the moment it loads,
          so there is never a state where nothing has been saved yet and a
          hint would be the honest thing to show. */}
      <StepStatusBar
        saving={saving}
        error={error}
        ready={canContinue}
        answered
        onSage={onSage}
        continueLabel="Continue to Budget"
        onContinue={onContinue}
      />
    </div>
  )
}

function CounterCard({ icon: Icon, label, sub, value, onChange, max, min = 1 }) {
  const atMax = typeof max === 'number' && value >= max
  const atMin = value <= min
  return (
    <StepCard className="flex items-center justify-between gap-4">
      <div className="flex items-center gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-[#e8e1d1] shadow-[0_6px_16px_rgba(89,105,72,.12)]">
          <Icon size={18} className="text-[var(--sage-deep)]" />
        </span>
        <div>
          <p className="text-sm font-semibold">{label}</p>
          {sub && <p className="text-xs text-[var(--muted)]">{sub}</p>}
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-3">
        <button
          type="button"
          onClick={() => onChange(value - 1)}
          disabled={atMin}
          aria-label="Decrease"
          className="grid size-9 place-items-center rounded-full border border-[#e0d4c0] text-[var(--sage-deep)] transition hover:bg-[#f5efe4] disabled:cursor-not-allowed disabled:opacity-30"
        >
          <Minus size={15} />
        </button>
        <span className="w-6 text-center font-display text-xl tabular-nums">{value}</span>
        <button
          type="button"
          onClick={() => onChange(value + 1)}
          disabled={atMax}
          aria-label="Increase"
          className="grid size-9 place-items-center rounded-full bg-[var(--sage)] text-[var(--ivory)] transition hover:bg-[var(--sage-deep)] disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-[var(--sage)]"
        >
          <Plus size={15} />
        </button>
      </div>
    </StepCard>
  )
}

// Solo's entire body — one line confirming there's nothing to configure,
// same card chrome as everything else in this step rather than a bare
// sentence floating on the section background. Not a skip/auto-advance:
// the traveller still sees this step and its Continue button, it just has
// nothing in it to fill in.
function SoloNotice() {
  return (
    <StepCard className="flex items-center gap-3">
      <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-[#e8e1d1] shadow-[0_6px_16px_rgba(89,105,72,.12)]">
        <Users size={18} className="text-[var(--sage-deep)]" />
      </span>
      <div>
        <p className="text-sm font-semibold">Just you</p>
        <p className="text-xs text-[var(--muted)]">Solo means one traveller — nothing to set here.</p>
      </div>
    </StepCard>
  )
}
