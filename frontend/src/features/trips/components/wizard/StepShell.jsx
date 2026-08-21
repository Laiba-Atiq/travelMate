'use client'

// The chrome every Plan a Trip wizard step shares: the card each group of
// controls sits in, the "no draft yet" placeholder, and the status row at
// the bottom of a step.
//
// All three previously lived as private copies inside each step file — the
// status row in all six, the placeholder in five, the card styling in
// eight places across three files. Beyond the obvious cost (one visual
// tweak meaning six matching edits), the copies had already drifted in a
// way nobody could see: DatesStep's Continue button never got the
// ivory-on-sage variant the other steps have, so it would have rendered in
// the wrong palette the moment a step was inserted before it and Dates
// landed on a sage section. Centralising the `onSage` logic is what makes
// that class of drift impossible rather than merely unlikely.

import { Check, ChevronRight, Loader2 } from 'lucide-react'

// The standard ivory panel a group of controls sits in. `className` is
// appended, not merged, so callers can add layout (TravellersStep's
// counter rows add their own flex) without restating the chrome.
export function StepCard({ children, className = '' }) {
  return (
    <div className={`rounded-2xl border border-white/80 bg-[var(--ivory)] p-5 shadow-[0_18px_42px_rgba(97,76,51,.12)] sm:p-6 ${className}`}>
      {children}
    </div>
  )
}

// Shown by a step that needs a trip row to save into before it can offer
// anything. Only the icon differs per step, so only the icon is a prop.
export function StepDraftGuard({ icon: Icon }) {
  return (
    <div className="rounded-2xl border border-dashed border-[#dcc9a8] bg-[var(--ivory)] px-6 py-10 text-center shadow-[0_10px_28px_rgba(97,76,51,.06)]">
      <span className="mx-auto grid size-11 place-items-center rounded-2xl bg-[#efe6d7] text-[var(--sage-deep)]">
        <Icon size={20} />
      </span>
      <p className="mt-3 text-sm text-[var(--muted)]">Choose Solo or Group in Step 1 first — this step needs a draft to save into.</p>
    </div>
  )
}

// The row closing every step: save feedback on the left, Continue on the
// right.
//
// `answered` and `ready` are deliberately separate, because in DatesStep
// they genuinely differ — picking only a start date is enough to have
// saved something ("Saved." shows) but not enough to move on (Continue
// stays disabled until there's an end date too). Everywhere else they're
// the same value, so `answered` defaults to `ready`.
//
// `continueWhenNotReady` preserves a real difference between the steps
// rather than flattening it: TripType and Destination HIDE the button
// until the step is answered (their hint text takes its place on the same
// row), while the rest show it disabled. Both were deliberate and
// already-approved looks, so this keeps each exactly as it was instead of
// quietly restyling four steps.
export function StepStatusBar({
  saving,
  error,
  ready,
  answered = ready,
  onSage = false,
  savingLabel = 'Saving…',
  savedLabel = 'Saved.',
  hint = '',
  continueLabel,
  onContinue,
  continueWhenNotReady = 'disabled',
  className = '',
}) {
  const idle = !saving && !error

  const savingLine = saving && (
    <p className={`flex items-center gap-2 ${onSage ? 'text-white/85' : 'text-[var(--muted)]'}`}>
      <Loader2 size={14} className="animate-spin" /> {savingLabel}
    </p>
  )
  const errorLine = !saving && error && <p className={onSage ? 'text-[#ffd7c9]' : 'text-[#9a4b3d]'}>{error}</p>
  const savedLine = idle && answered && (
    <p className={`flex items-center gap-1.5 font-semibold ${onSage ? 'text-[var(--ivory)]' : 'text-[var(--sage-deep)]'}`}>
      <Check size={15} /> {savedLabel}
    </p>
  )
  const hintLine = idle && !answered && hint && <p className={onSage ? 'text-white/85' : 'text-[var(--muted)]'}>{hint}</p>

  // The one place the sage/ivory palette flip for this button is decided,
  // for every step at once — the drift noted at the top of this file.
  const continueButton = (extraClass = '', disabled = false) => (
    <button
      type="button"
      onClick={onContinue}
      disabled={disabled}
      className={`flex items-center gap-1 rounded-full px-4 py-2 text-xs font-semibold transition ${extraClass} ${
        disabled
          ? 'cursor-not-allowed bg-[#e6dbc9] text-[#a3927a]'
          : onSage
            ? 'bg-[var(--ivory)] text-[var(--sage-deep)] hover:bg-white'
            : 'bg-[var(--sage)] text-[var(--ivory)] hover:bg-[var(--sage-deep)]'
      }`}
    >
      {continueLabel} <ChevronRight size={14} />
    </button>
  )

  if (continueWhenNotReady === 'hidden') {
    return (
      <div className={`flex min-h-[32px] flex-wrap items-center gap-2 text-sm ${className}`}>
        {savingLine}
        {errorLine}
        {idle && answered && (
          <>
            {savedLine}
            {ready && continueButton('ml-auto')}
          </>
        )}
        {hintLine}
      </div>
    )
  }

  return (
    <div className={`flex min-h-[32px] flex-wrap items-center gap-2 text-sm ${className}`}>
      <div className="flex-1">
        {savingLine}
        {errorLine}
        {savedLine}
        {hintLine}
      </div>
      {continueButton('', !ready)}
    </div>
  )
}
