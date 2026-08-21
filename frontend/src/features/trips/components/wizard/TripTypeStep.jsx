'use client'

// Step 1 of the Plan a Trip wizard. Deliberately not a radio-button pair —
// the ask was for the wizard to feel interactive and unique rather than a
// stack of form fields. This is the one step every trip passes through, so
// it sets the tone for the other seven: choosing a card visibly "commits"
// — a small checked circle in the corner and a real save, not just a
// checked input. Kept small on purpose: an earlier version used a large
// rotated passport-stamp badge, which read as louder than a single yes/no
// choice needed.
//
// Also the one step that owns creating the draft row itself — every other
// step PATCHes an id this one produces (POST /trips on first pick, PATCH
// /trips/:id if the traveller changes their mind afterward).

import { useState } from 'react'
import { motion } from 'framer-motion'
import { Check, User, Users } from 'lucide-react'
import { tripApi } from '@/features/trips/api/tripApi'
import { StepStatusBar } from '@/features/trips/components/wizard/StepShell'

const OPTIONS = [
  { type: 'solo', icon: User, title: 'Solo', sub: 'Just you, at your pace.' },
  { type: 'group', icon: Users, title: 'Group', sub: 'You, plus the people coming with you.' },
]

// `onSage` is accepted and threaded through like every other step, even
// though this one currently always renders on an ivory section (index 0).
// Relying on "it happens to be an even index" is exactly what left
// DatesStep's Continue button in the wrong palette — the assumption held
// until it didn't, and nothing in the code said it was an assumption.
export function TripTypeStep({ trip, onSaved, onContinue, onSage = false }) {
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const selectedType = trip?.trip_type || null

  async function handleSelect(type) {
    if (type === selectedType || saving) return
    setSaving(true)
    setError('')
    try {
      const updated = trip?.id
        ? await tripApi.update(trip.id, { trip_type: type })
        : await tripApi.create({ trip_type: type })
      onSaved(updated)
    } catch (err) {
      setError(err.message || 'Could not save your trip type. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div>
      <div className="grid gap-5 sm:grid-cols-2">
        {OPTIONS.map((option) => (
          <TripTypeCard
            key={option.type}
            option={option}
            isSelected={selectedType === option.type}
            isDimmed={selectedType != null && selectedType !== option.type}
            disabled={saving}
            onClick={() => handleSelect(option.type)}
          />
        ))}
      </div>

      {/* The only step with its own wording: it CREATES the draft rather
          than updating one, so "Saving…" would undersell what the first
          click actually does. */}
      <StepStatusBar
        saving={saving}
        error={error}
        ready={Boolean(selectedType)}
        onSage={onSage}
        savingLabel={trip?.id ? 'Updating your draft…' : 'Creating your draft…'}
        savedLabel={`${selectedType === 'solo' ? 'Solo' : 'Group'} trip saved.`}
        hint="Pick one to start your draft — you can change this later."
        continueLabel="Continue to Destination"
        onContinue={onContinue}
        continueWhenNotReady="hidden"
        className="mt-5"
      />
    </div>
  )
}

function TripTypeCard({ option, isSelected, isDimmed, disabled, onClick }) {
  const Icon = option.icon
  return (
    <motion.button
      type="button"
      onClick={onClick}
      disabled={disabled}
      whileHover={!isDimmed ? { y: -4 } : undefined}
      whileTap={!disabled ? { scale: 0.98 } : undefined}
      className={`relative overflow-visible rounded-3xl border-2 p-6 text-left transition-[opacity,transform,box-shadow,border-color] duration-300 disabled:cursor-wait ${
        isSelected
          ? 'border-[var(--sage)] bg-[var(--ivory)] shadow-[0_20px_46px_rgba(89,105,72,.22)]'
          : isDimmed
            ? 'scale-[0.98] border-[#e6dbc9] bg-[var(--ivory)] opacity-55 shadow-[0_8px_20px_rgba(97,76,51,.06)]'
            : 'border-[#e6dbc9] bg-[var(--ivory)] shadow-[0_10px_26px_rgba(97,76,51,.08)] hover:border-[var(--sage-soft)] hover:shadow-[0_16px_36px_rgba(97,76,51,.14)]'
      }`}
    >
      {/* A small checked circle in the corner, on both cards at all times —
          empty outline when this one isn't the pick, filled with a check
          the moment it is. Purely a state indicator: the whole card is
          already the click target, so this never needs its own handler. */}
      <span
        aria-hidden="true"
        className={`absolute -right-2.5 -top-2.5 grid size-6 place-items-center rounded-full border-2 transition-colors duration-200 ${
          isSelected ? 'border-[var(--sage)] bg-[var(--sage)]' : 'border-[#dcc9a8] bg-[var(--ivory)]'
        }`}
      >
        {isSelected && (
          <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 420, damping: 20 }}>
            <Check size={12} strokeWidth={3} className="text-[var(--ivory)]" />
          </motion.span>
        )}
      </span>

      <span className="grid size-12 place-items-center rounded-2xl bg-[#efe6d7] text-[var(--sage-deep)]">
        <Icon size={22} />
      </span>
      <h3 className="mt-4 font-display text-2xl tracking-tight">{option.title}</h3>
      <p className="mt-1 text-sm text-[var(--muted)]">{option.sub}</p>
    </motion.button>
  )
}
