'use client'

// Step 6 of the Plan a Trip wizard — interests and accommodation_
// preference. Both are multi-select chip vocabularies, both optional, and
// both feed the AI planner directly (aiService.js emits them as
// "Interests: ..." and an accommodation line).
//
// Neither vocabulary is hardcoded here. Both come from
// GET /trips/planner-options, which serves tripService's own INTERESTS and
// ACCOMMODATION arrays — the same arrays its validator rejects unknown
// values against. Hardcoding a copy here would let the UI offer a chip the
// API would 400 on the moment someone edits one list and not the other.
//
// Everything is a discrete click, so every change saves immediately — no
// debounce, matching TravellersStep rather than the text fields in
// DestinationStep.
//
// Continue is never gated. The backend treats both fields as genuinely
// optional (cleanChips returns null for an empty selection rather than
// erroring), so a traveller with no strong feelings either way is a real,
// valid answer — and the AI plans fine without them. Gating here would
// invent a requirement the API doesn't have.
//
// Saving an empty selection stores NULL, not [] — that's cleanChips'
// doing, and it's why rehydration reads `trip.interests || []` rather than
// expecting an array to always be there.

import { useEffect, useState } from 'react'
import { Heart } from 'lucide-react'
import { tripApi } from '@/features/trips/api/tripApi'
import { OptionChip } from '@/features/trips/components/wizard/OptionChip'
import { StepCard, StepDraftGuard, StepStatusBar } from '@/features/trips/components/wizard/StepShell'
import { titleCase } from '@/features/trips/components/wizard/wizardHelpers'

export function PreferencesStep({ trip, onSaved, onContinue, onSage = false }) {
  const [interests, setInterests] = useState(trip?.interests || [])
  const [accommodation, setAccommodation] = useState(trip?.accommodation_preference || [])
  const [interestOptions, setInterestOptions] = useState([])
  const [accommodationOptions, setAccommodationOptions] = useState([])

  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    tripApi
      .plannerOptions()
      .then((data) => {
        setInterestOptions(data.interests || [])
        setAccommodationOptions(data.accommodation_preference || [])
      })
      .catch(() => {})
  }, [])

  // Only re-syncs when a DIFFERENT trip loads under this step — never on
  // our own save responses, which would fight the selection just made.
  useEffect(() => {
    if (!trip) return
    setInterests(trip.interests || [])
    setAccommodation(trip.accommodation_preference || [])
  }, [trip?.id])

  function scheduleSave(overrides) {
    if (!trip?.id) return
    setSaving(true)
    setError('')
    const payload = {
      interests: overrides.interests ?? interests,
      accommodation_preference: overrides.accommodation_preference ?? accommodation,
    }
    tripApi
      .update(trip.id, payload)
      .then((updated) => onSaved(updated))
      .catch((err) => setError(err.message || 'Could not save. Please try again.'))
      .finally(() => setSaving(false))
  }

  function toggleInterest(value) {
    const next = interests.includes(value) ? interests.filter((v) => v !== value) : [...interests, value]
    setInterests(next)
    scheduleSave({ interests: next })
  }
  function clearInterests() {
    setInterests([])
    scheduleSave({ interests: [] })
  }
  function toggleAccommodation(value) {
    const next = accommodation.includes(value) ? accommodation.filter((v) => v !== value) : [...accommodation, value]
    setAccommodation(next)
    scheduleSave({ accommodation_preference: next })
  }
  function clearAccommodation() {
    setAccommodation([])
    scheduleSave({ accommodation_preference: [] })
  }

  if (!trip?.id) return <StepDraftGuard icon={Heart} />

  return (
    <div className="space-y-6">
      {/* Two cards, each just a label and its chips — no per-card
          description line. StepSection already carries the heading and the
          one-line explanation above this component; the labels here exist
          only to tell the two groups apart, same as TravellersStep's
          "Who's coming" / "Gender preference". */}
      <StepCard>
        <p className="text-sm font-semibold">Interests</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <OptionChip active={interests.length === 0} label="No preference" onClick={clearInterests} />
          {interestOptions.map((value) => (
            <OptionChip
              key={value}
              active={interests.includes(value)}
              label={titleCase(value)}
              onClick={() => toggleInterest(value)}
            />
          ))}
        </div>
      </StepCard>

      <StepCard>
        <p className="text-sm font-semibold">Where you'll stay</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <OptionChip active={accommodation.length === 0} label="No preference" onClick={clearAccommodation} />
          {accommodationOptions.map((value) => (
            <OptionChip
              key={value}
              active={accommodation.includes(value)}
              label={titleCase(value)}
              onClick={() => toggleAccommodation(value)}
            />
          ))}
        </div>
      </StepCard>

      {/* ready is unconditionally true — both fields are genuinely
          optional (see the top-of-file note), so nothing here can block
          moving on. */}
      <StepStatusBar
        saving={saving}
        error={error}
        ready
        onSage={onSage}
        continueLabel="Continue to Requirements"
        onContinue={onContinue}
      />
    </div>
  )
}
