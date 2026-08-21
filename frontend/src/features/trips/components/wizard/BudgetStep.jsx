'use client'

// Step 5 of the Plan a Trip wizard — budget_min, budget_max, currency.
// All three map straight onto trip columns; there is deliberately NO
// "category allocation" (accommodation/food/transport split) here. The
// planner produces that split itself, as a group-by over the priced lines
// it generates, so asking for one up front would be asking the traveller
// to guess at an answer the plan works out properly.
//
// budget_level (budget/comfort/luxury) used to be a fourth field and is
// gone: the range already implies a standard, so naming it separately was
// a second question about the same thing — and one the traveller could
// answer at odds with their own numbers ("luxury" on a shoestring). The
// planner now derives it from the money, the party size and the nights,
// which is the same arithmetic it already had to do to sanity-check the
// budget. The column and any values already in it stay untouched; nothing
// writes it and aiService no longer reads it.
//
// budget_min/budget_max are ALWAYS stored as the TOTAL for the whole
// party — aiService.js's own prompt says so explicitly ("TOTAL for the
// whole party, not per person"), so that's the one thing this step can
// never change. "Per person / Whole group" below is a display toggle
// only, never persisted (no trip column for it, same transient-input
// shape as Plan a Trip's selected_activities) — switching it converts
// whatever's already typed by traveler_count so the underlying total
// stays the same number, it just re-labels which unit the two fields are
// showing. Only shown once traveler_count > 1: with a solo trip locked to
// exactly one traveller (see TravellersStep), per-person and whole-group
// are the same number, and offering a toggle between two identical values
// is worse than not offering one.
//
// Every number typed here saves debounced, like DestinationStep's text
// fields; currency and budget_level are discrete picks and save
// immediately, like everywhere else in this wizard a click commits.

import { useEffect, useRef, useState } from 'react'
import { ChevronDown, Sparkles, User, Users, Wallet } from 'lucide-react'
import { tripApi } from '@/features/trips/api/tripApi'
import { OptionChip } from '@/features/trips/components/wizard/OptionChip'
import { StepCard, StepDraftGuard, StepStatusBar } from '@/features/trips/components/wizard/StepShell'
import { SAVE_DELAY } from '@/features/trips/components/wizard/wizardHelpers'

// No backend vocabulary for this one (currency is just "any 3-letter ISO
// code" server-side) — a short curated list of real ISO 4217 currencies
// covering the seeded destination countries (CLAUDE.md: Pakistan/Türkiye/
// Japan/Italy/Switzerland) plus the usual reference currencies, each with
// its real name shown next to it — "PKR" on its own is unreadable to
// anyone who doesn't already know the code.
//
// `flag` is a real SVG served straight from /public/flags — plain <img>,
// no bundler and no CSS framework in the path. Two earlier attempts are
// worth not repeating: (1) Unicode flag emoji don't work at all, because
// Windows' emoji font ships no flag glyphs and silently falls back to the
// bare two-letter code; (2) the flag-icons npm package's stylesheet,
// @import'ed into globals.css, silently never made it into the compiled
// bundle — no build error, the classes just resolved to nothing. The SVGs
// themselves came from that package (MIT licensed) and were copied into
// /public/flags, so the dependency itself is gone again. EUR uses the EU
// flag rather than any one member country's, since the Euro isn't one
// nation's currency.
const CURRENCIES = [
  { code: 'PKR', name: 'Pakistani Rupee', flag: '/flags/pk.svg' },
  { code: 'USD', name: 'US Dollar', flag: '/flags/us.svg' },
  { code: 'EUR', name: 'Euro', flag: '/flags/eu.svg' },
  { code: 'GBP', name: 'British Pound', flag: '/flags/gb.svg' },
  { code: 'TRY', name: 'Turkish Lira', flag: '/flags/tr.svg' },
  { code: 'JPY', name: 'Japanese Yen', flag: '/flags/jp.svg' },
  { code: 'CHF', name: 'Swiss Franc', flag: '/flags/ch.svg' },
  { code: 'AED', name: 'UAE Dirham', flag: '/flags/ae.svg' },
]

function formatAmount(n) {
  return n.toLocaleString('en-US', { maximumFractionDigits: 0 })
}

// Pure so both the inline message and the Continue gate read the exact
// same rule — no risk of the two silently drifting apart.
function validateBudget(minInput, maxInput) {
  const minNum = minInput === '' ? null : Number(minInput)
  const maxNum = maxInput === '' ? null : Number(maxInput)
  if (minNum != null && !(minNum > 0)) return 'Enter a minimum greater than zero.'
  if (maxNum != null && !(maxNum > 0)) return 'Enter a maximum greater than zero.'
  if (minNum != null && maxNum != null && maxNum < minNum) return 'Enter a maximum higher than your minimum.'
  return ''
}

export function BudgetStep({ trip, onSaved, onContinue, onSage = false }) {
  const travelerCount = trip?.traveler_count || 1

  const [minInput, setMinInput] = useState(trip?.budget_min != null ? String(trip.budget_min) : '')
  const [maxInput, setMaxInput] = useState(trip?.budget_max != null ? String(trip.budget_max) : '')
  const [currency, setCurrency] = useState(trip?.currency || 'PKR')
  // Display-only, never saved — see the top-of-file note.
  const [perspective, setPerspective] = useState('group')
  const [currencyOpen, setCurrencyOpen] = useState(false)

  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const saveTimer = useRef(null)
  const currencyRef = useRef(null)

  // A native <select> can't render a flag next to each option in any
  // browser — background-images inside <option> are silently ignored, not
  // just on Windows. That's why this is a real dropdown built out of
  // buttons instead, closed the usual way: a click anywhere outside it.
  useEffect(() => {
    if (!currencyOpen) return
    function handleClickOutside(e) {
      if (currencyRef.current && !currencyRef.current.contains(e.target)) setCurrencyOpen(false)
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [currencyOpen])

  useEffect(() => {
    if (!trip) return
    setMinInput(trip.budget_min != null ? String(trip.budget_min) : '')
    setMaxInput(trip.budget_max != null ? String(trip.budget_max) : '')
    setCurrency(trip.currency || 'PKR')
    // Always reloads as the canonical whole-group total — there's nowhere
    // the previous session's toggle choice could have been remembered.
    setPerspective('group')
  }, [trip?.id])

  useEffect(() => () => { if (saveTimer.current) clearTimeout(saveTimer.current) }, [])

  const validationMessage = validateBudget(minInput, maxInput)

  function scheduleSave(overrides, { immediate = false } = {}) {
    if (!trip?.id) return
    if (saveTimer.current) clearTimeout(saveTimer.current)

    const nextMinInput = overrides.minInput ?? minInput
    const nextMaxInput = overrides.maxInput ?? maxInput
    const nextPerspective = overrides.perspective ?? perspective
    const nextCurrency = overrides.currency ?? currency

    // Never saves while what's on screen doesn't parse — a half-typed
    // "maximum lower than minimum" moment shouldn't overwrite a
    // perfectly good budget that was already saved.
    if (validateBudget(nextMinInput, nextMaxInput)) return

    const factor = nextPerspective === 'person' ? travelerCount : 1
    const minNum = nextMinInput === '' ? null : Math.round(Number(nextMinInput) * factor)
    const maxNum = nextMaxInput === '' ? null : Math.round(Number(nextMaxInput) * factor)

    // budget_level is deliberately absent. The column still exists and old
    // trips may still carry a value, but nothing sets it any more and
    // aiService no longer reads it — the planner derives the standard from
    // these numbers instead (see its levelLine).
    const payload = {
      budget_min: minNum,
      budget_max: maxNum,
      currency: nextCurrency,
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

  function handleMinChange(e) {
    const v = e.target.value
    setMinInput(v)
    scheduleSave({ minInput: v })
  }
  function handleMaxChange(e) {
    const v = e.target.value
    setMaxInput(v)
    scheduleSave({ maxInput: v })
  }
  function handleCurrencySelect(code) {
    setCurrency(code)
    setCurrencyOpen(false)
    scheduleSave({ currency: code }, { immediate: true })
  }
  // Converts what's typed so the underlying TOTAL is unchanged across the
  // toggle — switching view, not editing the budget. Nothing to save
  // here: the total this represents hasn't moved.
  function handlePerspectiveChange(next) {
    if (next === perspective) return
    const factor = travelerCount || 1
    const convert = (value) => {
      if (value === '') return value
      const n = Number(value)
      if (!Number.isFinite(n)) return value
      const result = next === 'person' ? n / factor : n * factor
      return String(Math.round(result * 100) / 100)
    }
    setPerspective(next)
    setMinInput((v) => convert(v))
    setMaxInput((v) => convert(v))
  }

  if (!trip?.id) return <StepDraftGuard icon={Wallet} />

  const factor = perspective === 'person' ? travelerCount : 1
  const totalMin = minInput === '' ? null : Number(minInput) * factor
  const totalMax = maxInput === '' ? null : Number(maxInput) * factor
  const days =
    trip.start_date && trip.end_date
      ? Math.round((new Date(`${trip.end_date}T00:00:00`) - new Date(`${trip.start_date}T00:00:00`)) / 86400000) + 1
      : null

  const summaryParts = []
  if (days) summaryParts.push(`${days} day${days === 1 ? '' : 's'}`)
  summaryParts.push(`${travelerCount} traveller${travelerCount === 1 ? '' : 's'}`)
  if (totalMin != null && totalMax != null) summaryParts.push(`${currency} ${formatAmount(totalMin)}–${formatAmount(totalMax)}`)
  else if (totalMin != null) summaryParts.push(`${currency} ${formatAmount(totalMin)}+`)
  else if (totalMax != null) summaryParts.push(`${currency} up to ${formatAmount(totalMax)}`)

  const canContinue = minInput !== '' && maxInput !== '' && !validationMessage
  const selectedCurrency = CURRENCIES.find((c) => c.code === currency) || CURRENCIES[0]

  return (
    <div className="space-y-6">
      <StepCard>
        {/* No card title here — StepSection already renders "Budget" and
            its own description above this component; repeating "Your
            budget / A range, not an exact number" underneath it was just
            saying the same thing twice.

            Currency first — it's the unit the two numbers below are even
            in, so picking it before typing them (rather than after) means
            the traveller never has to go back and reinterpret a figure
            they already entered in the wrong currency's terms. Real flag
            SVGs from /public/flags, not emoji and not a CSS icon font —
            see the CURRENCIES list above for why both of those failed. */}
        <div ref={currencyRef} className="relative max-w-[240px]">
          <label className="text-xs font-semibold text-[#7b6047]">Currency</label>
          <button
            type="button"
            onClick={() => setCurrencyOpen((o) => !o)}
            className="mt-1 flex w-full items-center gap-2 rounded-xl border border-[#e0d4c0] bg-[var(--ivory)] px-3 py-2.5 text-sm transition focus:border-[var(--sage)] focus:outline-none"
          >
            <img src={selectedCurrency.flag} alt="" className="h-3.5 w-5 shrink-0 rounded-[2px] object-cover" />
            <span className="flex-1 text-left">{selectedCurrency.code} — {selectedCurrency.name}</span>
            <ChevronDown size={14} className={`shrink-0 text-[var(--muted)] transition-transform ${currencyOpen ? 'rotate-180' : ''}`} />
          </button>

          {currencyOpen && (
            <div className="absolute z-20 mt-1 max-h-64 w-full overflow-y-auto rounded-xl border border-[#e0d4c0] bg-[var(--ivory)] py-1 shadow-[0_18px_42px_rgba(97,76,51,.18)]">
              {CURRENCIES.map((c) => (
                <button
                  key={c.code}
                  type="button"
                  onClick={() => handleCurrencySelect(c.code)}
                  className={`flex w-full items-center gap-2 px-3 py-2 text-left text-sm transition ${
                    c.code === currency ? 'bg-[#f5efe4] font-semibold text-[var(--sage-deep)]' : 'hover:bg-[#f5efe4]'
                  }`}
                >
                  <img src={c.flag} alt="" className="h-3.5 w-5 shrink-0 rounded-[2px] object-cover" />
                  {c.code} — {c.name}
                </button>
              ))}
            </div>
          )}
        </div>

        {travelerCount > 1 && (
          <div className="mt-4 flex flex-wrap gap-2">
            <OptionChip active={perspective === 'group'} icon={Users} label="Whole group" onClick={() => handlePerspectiveChange('group')} />
            <OptionChip active={perspective === 'person'} icon={User} label="Per person" onClick={() => handlePerspectiveChange('person')} />
          </div>
        )}

        <div className="mt-4 grid grid-cols-2 gap-3">
          <div>
            <label className="text-xs font-semibold text-[#7b6047]">Minimum</label>
            <div className="mt-1 flex items-center gap-2 rounded-xl border border-[#e0d4c0] bg-[var(--ivory)] px-3.5 py-2.5 focus-within:border-[var(--sage)]">
              <span className="shrink-0 text-xs font-semibold text-[var(--muted)]">{currency}</span>
              <input
                type="number"
                min="0"
                inputMode="decimal"
                value={minInput}
                onChange={handleMinChange}
                placeholder="0"
                className="w-full min-w-0 bg-transparent text-sm focus:outline-none"
              />
            </div>
          </div>
          <div>
            <label className="text-xs font-semibold text-[#7b6047]">Maximum</label>
            <div className="mt-1 flex items-center gap-2 rounded-xl border border-[#e0d4c0] bg-[var(--ivory)] px-3.5 py-2.5 focus-within:border-[var(--sage)]">
              <span className="shrink-0 text-xs font-semibold text-[var(--muted)]">{currency}</span>
              <input
                type="number"
                min="0"
                inputMode="decimal"
                value={maxInput}
                onChange={handleMaxChange}
                placeholder="0"
                className="w-full min-w-0 bg-transparent text-sm focus:outline-none"
              />
            </div>
          </div>
        </div>

        {validationMessage && <p className="mt-2 text-xs text-[#9a4b3d]">{validationMessage}</p>}

        {!validationMessage && perspective === 'person' && totalMin != null && totalMax != null && (
          <p className="mt-3 flex items-center gap-1.5 text-xs text-[var(--muted)]">
            <Sparkles size={13} className="shrink-0 text-[var(--sage-deep)]" />
            ≈ {currency} {formatAmount(totalMin)}–{formatAmount(totalMax)} total for {travelerCount} travellers
          </p>
        )}
      </StepCard>

      {/* Live summary — updates with every keystroke, not just on save, so
          it reads as a running receipt rather than a confirmation that
          lags behind what's on screen. */}
      <div
        className={`rounded-2xl border border-dashed px-5 py-3 text-center text-sm font-semibold tracking-tight ${
          onSage ? 'border-white/40 bg-white/10 text-[var(--ivory)]' : 'border-[#dcc9a8] bg-[#f5efe4] text-[var(--sage-deep)]'
        }`}
      >
        {summaryParts.join(' · ')}
      </div>

      {/* The hint is blanked while a validation message is showing — that
          message already sits under the amount fields above, and saying
          "set a minimum and a maximum" underneath "enter a maximum higher
          than your minimum" would be both redundant and wrong. */}
      <StepStatusBar
        saving={saving}
        error={error}
        ready={canContinue}
        onSage={onSage}
        savedLabel="Budget saved."
        hint={validationMessage ? '' : 'Set a minimum and a maximum to continue.'}
        continueLabel="Continue to Preferences"
        onContinue={onContinue}
      />
    </div>
  )
}
