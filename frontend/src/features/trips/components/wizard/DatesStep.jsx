'use client'

// Step 3 of the Plan a Trip wizard — start_date, end_date, both on one
// ring-bound calendar rather than two separate date fields. Every pick
// saves immediately (no debounce — a date click is already a discrete,
// deliberate action, same as TripTypeStep's cards or DestinationStep's
// mode toggle, not a keystroke stream that needs settling first).
//
// Picking works in two phases: no departure yet → click sets it and stays
// in "pick a departure" mode until one exists; departure set, no return →
// the calendar visibly asks for the return date next, and every date
// before the departure becomes unclickable rather than lettable-then-
// rejected — the "return can't be before departure" rule is enforced by
// what's clickable, not by an error after the fact, though the inline
// line under the calendar still says so out loud. Once both exist,
// clicking again starts a brand new pair rather than nudging either edge.

import { useEffect, useRef, useState } from 'react'
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react'
import { tripApi } from '@/features/trips/api/tripApi'
import { StepDraftGuard, StepStatusBar } from '@/features/trips/components/wizard/StepShell'

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]
const WEEKDAY_LABELS = ['S', 'M', 'T', 'W', 'T', 'F', 'S']
const RING_COUNT = 6
const FLIP_MS = 650

function pad2(n) {
  return String(n).padStart(2, '0')
}
function toDateStr(year, month, day) {
  return `${year}-${pad2(month + 1)}-${pad2(day)}`
}
function todayDateStr() {
  const d = new Date()
  return toDateStr(d.getFullYear(), d.getMonth(), d.getDate())
}
function shortDate(dateStr) {
  return new Date(`${dateStr}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
}
function shortDateWithYear(dateStr) {
  return new Date(`${dateStr}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}
function buildMonthCells(year, month) {
  const startWeekday = new Date(year, month, 1).getDay()
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const cells = new Array(startWeekday).fill(null)
  for (let d = 1; d <= daysInMonth; d++) cells.push(d)
  return cells
}

export function DatesStep({ trip, onSaved, onContinue, onSage = false }) {
  const [startDate, setStartDate] = useState(trip?.start_date || null)
  const [endDate, setEndDate] = useState(trip?.end_date || null)
  const [hoverDate, setHoverDate] = useState(null)

  const initialView = trip?.start_date ? new Date(`${trip.start_date}T00:00:00`) : new Date()
  const [viewYear, setViewYear] = useState(initialView.getFullYear())
  const [viewMonth, setViewMonth] = useState(initialView.getMonth())

  // { direction: 'next'|'prev', year, month } of the page mid-flip, or
  // null when at rest. The displayed viewYear/viewMonth only actually
  // change once the flip's timer fires — see goToMonth.
  const [flip, setFlip] = useState(null)
  const flipTimerRef = useRef(null)

  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!trip) return
    setStartDate(trip.start_date || null)
    setEndDate(trip.end_date || null)
    const base = trip.start_date ? new Date(`${trip.start_date}T00:00:00`) : new Date()
    setViewYear(base.getFullYear())
    setViewMonth(base.getMonth())
  }, [trip?.id])

  useEffect(() => () => { if (flipTimerRef.current) clearTimeout(flipTimerRef.current) }, [])

  function scheduleSave(nextStart, nextEnd) {
    if (!trip?.id) return
    setSaving(true)
    setError('')
    tripApi
      .update(trip.id, { start_date: nextStart, end_date: nextEnd })
      .then((updated) => onSaved(updated))
      .catch((err) => setError(err.message || 'Could not save. Please try again.'))
      .finally(() => setSaving(false))
  }

  function goToMonth(direction) {
    if (flip) return // one flip at a time
    let y = viewYear
    let m = viewMonth + (direction === 'next' ? 1 : -1)
    if (m > 11) { m = 0; y += 1 }
    if (m < 0) { m = 11; y -= 1 }

    setFlip({ direction, year: y, month: m })
    flipTimerRef.current = setTimeout(() => {
      setViewYear(y)
      setViewMonth(m)
      setFlip(null)
    }, FLIP_MS)
  }

  function handleDayClick(dateStr) {
    if (!startDate || (startDate && endDate)) {
      setStartDate(dateStr)
      setEndDate(null)
      scheduleSave(dateStr, null)
      return
    }
    if (dateStr < startDate) {
      // Only reachable via something other than a plain click on a
      // disabled day (see isDisabledForEnd below) — treated the same as
      // starting over, not as an error, since that's what it functionally is.
      setStartDate(dateStr)
      setEndDate(null)
      scheduleSave(dateStr, null)
      return
    }
    setEndDate(dateStr)
    scheduleSave(startDate, dateStr)
  }

  if (!trip?.id) return <StepDraftGuard icon={Calendar} />

  const today = todayDateStr()
  const hasBothDates = Boolean(startDate && endDate)

  let promptMessage
  if (!startDate) promptMessage = 'Pick your departure date.'
  else if (!endDate) promptMessage = `Departure set — ${shortDate(startDate)}. Now pick your return date — it can't be before then.`
  else promptMessage = null

  const pageProps = { today, startDate, endDate, hoverDate, onDayClick: handleDayClick, onDayHover: setHoverDate }

  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center justify-between px-1 pb-3">
          <button
            type="button"
            onClick={() => goToMonth('prev')}
            disabled={!!flip}
            aria-label="Previous month"
            className="grid size-8 place-items-center rounded-full text-[var(--sage-deep)] transition hover:bg-[#efe6d7] disabled:opacity-40"
          >
            <ChevronLeft size={16} />
          </button>
          <p className="text-xs font-semibold uppercase tracking-[1.3px] text-[var(--brown)]">Departure &amp; return</p>
          <button
            type="button"
            onClick={() => goToMonth('next')}
            disabled={!!flip}
            aria-label="Next month"
            className="grid size-8 place-items-center rounded-full text-[var(--sage-deep)] transition hover:bg-[#efe6d7] disabled:opacity-40"
          >
            <ChevronRight size={16} />
          </button>
        </div>

        {/* perspective is what gives the flip its sense of depth — without
            it the rotateX just squashes flat instead of looking like a
            page tipping away in 3D space. Both pages animate at once, in
            the same direction and duration — the classic flip-clock
            trick: the base page rotates away from rest, the incoming page
            rotates in from the opposite side, and together they read as
            one page turning rather than two separate animations.
            `perspective` is effectively a simulated eye distance: a LARGE
            value (the original 1400px/1200px here) reads as a nearly flat,
            barely-there rotation for a card this size — the actual bug
            behind "no flip, just a subtle shadow change": the rotation was
            real but too shallow to perceive, and only the box-shadow
            visibly reacted to the card's shrinking bounding box as it
            turned. A much closer, smaller value makes the foreshortening
            dramatic and unmistakable instead. */}
        <div className="calendar-flip-stage relative">
          <div aria-hidden="true" className="pointer-events-none absolute -top-3 left-1/2 z-30 flex -translate-x-1/2 gap-4 sm:gap-6">
            {Array.from({ length: RING_COUNT }).map((_, i) => (
              <span
                key={i}
                className="relative h-6 w-4 rounded-[48%] border-2 border-[#73835d] bg-gradient-to-br from-[#f8f3e9] via-[#c6d0b8] to-[#73835d] shadow-[inset_1px_1px_2px_rgba(255,255,255,.95),inset_-1px_-1px_2px_rgba(63,78,49,.24),0_2px_4px_rgba(63,78,49,.2)]"
              >
                <span className="absolute left-1/2 top-1/2 h-3.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-[45%] border border-[#73835d]/70 bg-[#f4ead9] shadow-[inset_0_1px_2px_rgba(63,78,49,.16)]" />
              </span>
            ))}
          </div>
          <CalendarPage
            year={viewYear}
            month={viewMonth}
            // Both branches spelled out in full — Tailwind's class scanner
            // reads this file as plain text at build time, not as
            // evaluated JS, so a class name with a runtime variable
            // spliced into the middle of it (e.g. `animate-[...-${x}-...]`)
            // is never recognised and silently generates no CSS at all.
            className={`calendar-page-flip relative ${
              flip
                ? flip.direction === 'next'
                  ? 'calendar-flip-out-next'
                  : 'calendar-flip-out-prev'
                : ''
            }`}
            {...pageProps}
          />
          {flip && (
            <CalendarPage
              year={flip.year}
              month={flip.month}
              className={`calendar-page-flip absolute inset-0 ${
                flip.direction === 'next'
                  ? 'calendar-flip-in-next'
                  : 'calendar-flip-in-prev'
              }`}
              {...pageProps}
            />
          )}
        </div>

        {promptMessage && <p className="mt-3 text-center text-xs leading-5 text-[var(--muted)]">{promptMessage}</p>}
      </div>

      {hasBothDates && (
        <div className="flex items-center justify-between rounded-2xl border border-[#e0d4c0] bg-[var(--ivory)] px-5 py-4 shadow-[0_10px_26px_rgba(97,76,51,.08)]">
          <p className="font-display text-lg tracking-tight">
            {shortDate(startDate)} – {shortDateWithYear(endDate)}
          </p>
          <p className="text-xs font-semibold uppercase tracking-[1px] text-[var(--brown)]">
            {Math.round((new Date(`${endDate}T00:00:00`) - new Date(`${startDate}T00:00:00`)) / 86400000) + 1} days
          </p>
        </div>
      )}

      {/* This is the step where `answered` and `ready` genuinely differ:
          a departure date alone is enough to have saved something, but
          not enough to move on until there's a return date too.

          Its Continue button also now picks up the ivory-on-sage palette
          the other steps had and this one silently lacked — invisible
          while Dates sits at an odd index (always an ivory section), and
          a wrong-palette button the moment a step is inserted before it. */}
      <StepStatusBar
        saving={saving}
        error={error}
        ready={hasBothDates}
        answered={Boolean(startDate)}
        onSage={onSage}
        hint="Pick your travel dates to continue."
        continueLabel="Continue to Travellers"
        onContinue={onContinue}
      />
    </div>
  )
}

// One month page — rendered twice during a flip (see DatesStep's render:
// the base page gets the "flip-out" animation, a second absolutely-
// positioned instance gets "flip-in"). Binding rings stay in a fixed layer
// fixed overlay — "whole card flips together" was the explicit call here,
// so they travel with whichever page they're printed on, the way a real
// page's binding holes would.
function CalendarPage({ year, month, className, today, startDate, endDate, hoverDate, onDayClick, onDayHover }) {
  const cells = buildMonthCells(year, month)
  const rangeEnd = endDate || (startDate ? hoverDate : null)

  return (
    <div
      className={`${className} rounded-[26px] border border-white/80 bg-[var(--ivory)] p-5 shadow-[0_18px_42px_rgba(97,76,51,.14)] [backface-visibility:hidden] [transform-origin:top_center] [will-change:transform] sm:p-6`}
    >
      <p className="text-center font-display text-lg font-semibold tracking-tight">
        {MONTH_NAMES[month]} {year}
      </p>

      <div className="mt-4 grid grid-cols-7 text-center text-[10px] font-bold uppercase tracking-wide text-[var(--brown)]">
        {WEEKDAY_LABELS.map((d, i) => (
          <span key={i}>{d}</span>
        ))}
      </div>

      <div className="mt-1 grid grid-cols-7 gap-y-1">
        {cells.map((day, i) => {
          if (day == null) return <span key={i} aria-hidden="true" />
          const dateStr = toDateStr(year, month, day)
          const isPast = dateStr < today
          const isDisabledForEnd = Boolean(startDate && !endDate && dateStr < startDate)
          const disabled = isPast || isDisabledForEnd
          // Start and end get different colours (sage / brown) so the two
          // circled dates read as distinct roles at a glance, not just
          // "two highlighted days" — matters most once a range spans
          // several weeks and the two circles aren't sitting next to each
          // other. A same-day trip (start === end) shows sage, checked
          // first below: it's fundamentally "the trip is this day," not a
          // departure-and-return pair.
          const isStart = dateStr === startDate
          const isEnd = dateStr === endDate
          const inRange = Boolean(startDate && rangeEnd && dateStr > startDate && dateStr < rangeEnd)

          return (
            <div key={i} className="grid place-items-center py-0.5">
              <button
                type="button"
                disabled={disabled}
                onClick={() => onDayClick(dateStr)}
                onMouseEnter={disabled ? undefined : () => onDayHover(dateStr)}
                onMouseLeave={disabled ? undefined : () => onDayHover(null)}
                className={`grid size-8 place-items-center rounded-full text-xs font-semibold transition-colors sm:size-9 ${
                  isStart
                    ? 'bg-[var(--sage)] text-[var(--ivory)] shadow-[0_4px_10px_rgba(89,105,72,.35)]'
                    : isEnd
                      ? 'bg-[var(--brown)] text-[var(--ivory)] shadow-[0_4px_10px_rgba(165,111,66,.35)]'
                      : inRange
                        ? 'bg-[var(--sage)]/[.15] text-[var(--sage-deep)]'
                        : disabled
                          ? 'cursor-not-allowed text-[#d9cbae]'
                          : 'text-[var(--ink)] hover:bg-[#f5efe4]'
                }`}
              >
                {day}
              </button>
            </div>
          )
        })}
      </div>
    </div>
  )
}
