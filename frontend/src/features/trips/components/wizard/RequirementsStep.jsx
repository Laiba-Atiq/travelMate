'use client'

// Step 7 of the Plan a Trip wizard — special_requirements, the one JSON
// object rather than a column per field. Its six keys (dietary,
// accessibility, mobility, avoid, other, notes) are fixed by the backend:
// tripService's cleanRequirements keeps only those, trims each, drops any
// that end up empty, and stores NULL when all six are. So a blank field
// here isn't stored as "" — it simply isn't stored.
//
// Three inputs, not six. The three catch-all keys (avoid, other, notes)
// were the same question asked three ways and share one box; accessibility
// and mobility were one constraint split in two and share another. See
// toFieldState for how the three retired keys are actively emptied rather
// than merely ignored.
//
// That matters more than it looks. aiService builds its prompt from only
// the keys that were actually filled in, specifically so the model is
// never told "accessibility: none" and then spends the itinerary
// reassuring the traveller about accessibility. Typing "none" or "n/a"
// into a field is therefore actively worse than leaving it empty — hence
// the one line of guidance at the top of the first card, which is there to
// prevent a real failure mode rather than to explain the obvious.
//
// Every field is genuinely optional, so Continue is never gated. But
// unlike PreferencesStep, this step distinguishes "nothing filled in yet"
// from "saved" rather than claiming Saved from the moment it loads —
// there's a real difference between skipping this step and answering it,
// and the status line says which happened.
//
// The suggestion chips are shortcuts into the text, not a vocabulary: the
// field stays the source of truth and stays freely editable, and a chip
// reads as active purely by looking for its phrase in that text. Nothing
// here is validated server-side against a list, so a traveller is never
// boxed into the suggestions — they exist because "Wheelchair access" is
// tedious to type and easy to phrase five different ways.

import { useEffect, useRef, useState } from 'react'
import { ClipboardList } from 'lucide-react'
import { tripApi } from '@/features/trips/api/tripApi'
import { OptionChip } from '@/features/trips/components/wizard/OptionChip'
import { StepCard, StepDraftGuard, StepStatusBar } from '@/features/trips/components/wizard/StepShell'
import { SAVE_DELAY } from '@/features/trips/components/wizard/wizardHelpers'

// Keys and order match REQUIREMENT_KEYS in tripService; labels are the
// short user-facing form of the ones aiService uses in the prompt, so what
// the traveller types lands where they'd expect it to.
const NEEDS_FIELDS = [
  {
    key: 'dietary',
    label: 'Dietary',
    placeholder: 'e.g. one traveller is coeliac',
    suggestions: ['Vegetarian', 'Vegan', 'Halal', 'Gluten-free', 'Nut allergy'],
  },
  // `accessibility` and `mobility` were one question split in two —
  // "ground-floor rooms only" and "no long uphill walks" are the same
  // person describing the same constraint, and they land as adjacent
  // lines in the prompt anyway. Merged under the broader of the two
  // keys; `mobility` is retired the same way `avoid`/`other` were.
  {
    key: 'accessibility',
    label: 'Access needs',
    placeholder: 'e.g. ground-floor rooms; no long uphill walks',
    suggestions: ['Wheelchair access', 'Step-free routes', 'Lift access', 'Limited walking', 'Frequent rest stops'],
  },
]

// Everything that isn't a specific need goes in one free-text box, which
// writes to `notes`. `avoid` and `other` no longer have fields of their
// own — all three were versions of the same question ("Things to avoid" /
// "Other preferences" / "Anything else").
//
// The backend still keeps all three keys and aiService still renders each
// one it finds set, which is exactly why this step now always sends the
// two retired keys empty: a value stranded in either would keep reaching
// the planner from a field nobody can see or edit. Anything already stored
// in them is folded into the notes box on load rather than silently
// dropped.
//
// The placeholder carries the weight `avoid` used to: that key's prompt
// line read "Things to avoid: crowds", where this reads "Additional
// notes: avoid crowds". Slightly less structured for the model, so the
// wording nudges people to say "avoid …" in their own words.
const NOTES_PLACEHOLDER = 'e.g. avoid crowds and very early starts; prefer slower days.'

// `mobility`, `avoid` and `other` have no field but are still in the
// payload, so they're listed explicitly — every key the backend accepts
// has to be sent on each save (see scheduleSave), including the ones
// nothing writes to.
const ALL_KEYS = [...NEEDS_FIELDS.map((f) => f.key), 'mobility', 'avoid', 'other', 'notes']

const EMPTY = ALL_KEYS.reduce((acc, key) => ({ ...acc, [key]: '' }), {})

// Collapses a stored requirements object into this step's field shape.
// Three keys no longer have inputs of their own, so whatever they hold is
// folded into the field that absorbed them and then blanked, letting the
// next save clear them for good: `mobility` joins `accessibility`, and
// `avoid`/`other` join `notes`. Without this, text a traveller entered
// before the merge would keep reaching the planner from a field that is
// no longer on screen for them to change.
function toFieldState(stored) {
  const saved = { ...EMPTY, ...(stored || {}) }
  const join = (...parts) => parts.map((s) => s.trim()).filter(Boolean).join('\n')
  return {
    ...saved,
    accessibility: join(saved.accessibility, saved.mobility),
    mobility: '',
    avoid: '',
    other: '',
    notes: join(saved.avoid, saved.other, saved.notes),
  }
}

// The stored value is one free-text string per key; the chips treat it as
// a comma-separated list purely so they can add and remove their own
// phrase without disturbing anything the traveller typed themselves.
function splitPhrases(value) {
  return value.split(',').map((s) => s.trim()).filter(Boolean)
}

export function RequirementsStep({ trip, onSaved, onContinue, onSage = false }) {
  const [requirements, setRequirements] = useState(() => toFieldState(trip?.special_requirements))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const saveTimer = useRef(null)

  // Only re-syncs when a DIFFERENT trip loads — never on our own save
  // responses, which would fight the text being typed.
  useEffect(() => {
    if (!trip) return
    setRequirements(toFieldState(trip.special_requirements))
  }, [trip?.id])

  useEffect(() => () => { if (saveTimer.current) clearTimeout(saveTimer.current) }, [])

  function scheduleSave(next, { immediate = false } = {}) {
    if (!trip?.id) return
    if (saveTimer.current) clearTimeout(saveTimer.current)

    const run = async () => {
      setSaving(true)
      setError('')
      try {
        // Sends all six keys every time, not a partial patch — the backend
        // replaces the whole object, so omitting a key that was just
        // cleared would leave the old value in place instead of removing
        // it. Empty strings are what cleanRequirements drops.
        const updated = await tripApi.update(trip.id, { special_requirements: next })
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

  function setField(key, value, options) {
    const next = { ...requirements, [key]: value }
    setRequirements(next)
    scheduleSave(next, options)
  }

  // Typing debounces; a chip is a discrete click and commits at once —
  // same split as DestinationStep's text fields versus its mode toggle.
  function handleChange(key, value) {
    setField(key, value)
  }
  function toggleSuggestion(key, phrase) {
    const parts = splitPhrases(requirements[key])
    const match = parts.findIndex((p) => p.toLowerCase() === phrase.toLowerCase())
    const next = match >= 0 ? parts.filter((_, i) => i !== match) : [...parts, phrase]
    setField(key, next.join(', '), { immediate: true })
  }

  if (!trip?.id) return <StepDraftGuard icon={ClipboardList} />

  const hasAny = ALL_KEYS.some((key) => requirements[key].trim())

  return (
    <div className="space-y-6">
      <StepCard>
        <p className="text-sm font-semibold">Needs</p>
        <p className="mt-0.5 text-xs text-[var(--muted)]">Leave blank what doesn't apply.</p>
        <div className="mt-4 space-y-5">
          {NEEDS_FIELDS.map((field) => {
            const parts = splitPhrases(requirements[field.key])
            return (
              <div key={field.key}>
                <label className="text-xs font-semibold text-[#7b6047]">{field.label}</label>
                <div className="mt-1.5 flex flex-wrap gap-2">
                  {field.suggestions.map((phrase) => (
                    <OptionChip
                      key={phrase}
                      active={parts.some((p) => p.toLowerCase() === phrase.toLowerCase())}
                      label={phrase}
                      onClick={() => toggleSuggestion(field.key, phrase)}
                    />
                  ))}
                </div>
                <input
                  value={requirements[field.key]}
                  onChange={(e) => handleChange(field.key, e.target.value)}
                  placeholder={field.placeholder}
                  className="mt-2 w-full rounded-xl border border-[#e0d4c0] bg-[var(--ivory)] px-3.5 py-2.5 text-sm placeholder:text-[#a3927a] focus:border-[var(--sage)] focus:outline-none"
                />
              </div>
            )
          })}
        </div>
      </StepCard>

      {/* No field label inside this card — with one box left, the card
          heading IS its label, and printing "Anything else" twice in a row
          was the merge showing through. */}
      <StepCard>
        <p className="text-sm font-semibold">Anything else</p>
        <textarea
          rows={3}
          value={requirements.notes}
          onChange={(e) => handleChange('notes', e.target.value)}
          placeholder={NOTES_PLACEHOLDER}
          className="mt-3 w-full resize-y rounded-xl border border-[#e0d4c0] bg-[var(--ivory)] px-3.5 py-2.5 text-sm leading-6 placeholder:text-[#a3927a] focus:border-[var(--sage)] focus:outline-none"
        />
      </StepCard>

      {/* ready is always true — every field is optional — but `answered`
          tracks whether anything was actually entered, so an untouched
          step says so instead of claiming to have saved nothing. */}
      <StepStatusBar
        saving={saving}
        error={error}
        ready
        answered={hasAny}
        onSage={onSage}
        hint="Nothing to add? Continue straight on."
        continueLabel="Continue to AI Trip Planner"
        onContinue={onContinue}
      />
    </div>
  )
}
