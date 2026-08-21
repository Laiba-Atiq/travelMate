'use client'

// The itinerary's read-only building blocks, shared by the two screens that
// render a generated plan: the Plan a Trip wizard's final step, and the trip
// detail page's AI Itinerary tab.
//
// They lived only inside AiPlannerStep before this, which is why the detail
// page showed day prose and a day total but none of the line items, travel
// legs or provenance behind them — the same plan reading as two different
// documents depending on where you opened it. One definition, imported
// twice, is what makes that class of drift impossible rather than merely
// unlikely (same reasoning as StepShell and OptionChip).
//
// Everything here defaults to READ-ONLY. The editing affordances are opt-in
// via `editable`, because only the wizard may offer them: the backend
// refuses itinerary edits once a trip leaves 'draft', so a detail page that
// rendered inputs would only produce a 400 after the fact.

import { useState } from 'react'
import {
  Bus, Car, Footprints, Info, Plane, Route as Route2, Ship, Train, X,
} from 'lucide-react'

// `mode` is free text from the model ("private car", "4WD jeep", "overnight
// bus"), so this matches on a substring rather than an exact value, and
// falls back to a generic route marker for anything unrecognised.
const MODE_ICONS = {
  flight: Plane,
  plane: Plane,
  air: Plane,
  bus: Bus,
  coach: Bus,
  car: Car,
  jeep: Car,
  taxi: Car,
  van: Car,
  train: Train,
  rail: Train,
  ferry: Ship,
  boat: Ship,
  walk: Footprints,
}

export function formatMoney(value, currency) {
  if (value == null) return '—'
  return `${currency} ${Number(value).toLocaleString('en-US', { maximumFractionDigits: 0 })}`
}

// "today" / "yesterday" / "3 days ago" — how recent a price is matters more
// to a traveller than the exact date it was fetched.
export function relativeDay(iso) {
  const then = Date.parse(iso)
  if (!Number.isFinite(then)) return ''
  const days = Math.floor((Date.now() - then) / 86400000)
  if (days <= 0) return 'today'
  if (days === 1) return 'yesterday'
  return `${days} days ago`
}

// Says plainly how the figures below were arrived at. This replaced a fixed
// "these are all estimates" notice, which was honest before grounding existed
// and became a lie the moment some prices were genuinely checked — the
// opposite failure to the one it was written to prevent, and just as bad,
// because it trains people to ignore the line entirely.
//
// Three real states, and they read very differently to someone deciding
// whether to trust a number:
//   nothing researched  — every figure is recollection, say so bluntly
//   some researched     — say how many, and when they were checked
//   research attempted and failed — say that too, rather than let a silent
//                                   failure look like a deliberate choice
export function PriceProvenanceBanner({ research, onSage }) {
  const tone = onSage
    ? 'border-white/40 bg-white/10 text-white/85'
    : 'border-[#dcc9a8] bg-[#f5efe4] text-[#7b6047]'
  const checked = research?.researched_item_count || 0
  const facts = research?.facts?.length || 0
  const sources = research?.sources || []

  return (
    <div className={`rounded-2xl border px-4 py-3 text-xs leading-5 ${tone}`}>
      <div className="flex items-start gap-2">
        <Info size={14} className="mt-0.5 shrink-0" />
        <span>
          {checked > 0 ? (
            <>
              <strong className="font-semibold">
                {checked} {checked === 1 ? 'price was' : 'prices were'} checked online
                {research.checked_at ? ` ${relativeDay(research.checked_at)}` : ''}.
              </strong>{' '}
              Those are marked and linked to where they came from. Everything else is an estimate — confirm before you book.
            </>
          ) : facts > 0 ? (
            <>
              <strong className="font-semibold">These are estimates, not live prices.</strong> Current prices were found for this
              route but weren't used in the plan — regenerating usually picks them up.
            </>
          ) : (
            <>
              <strong className="font-semibold">These are estimates, not live prices.</strong>{' '}
              {research?.skipped_reason
                ? "We couldn't check live prices for this trip, so every figure is a rough planning number."
                : 'Treat every figure as a rough planning number and confirm before you book.'}
            </>
          )}
        </span>
      </div>

      {/* Every page the search actually consulted, not just the ones a price
          came from — the audit trail for how these numbers were arrived at.
          Collapsed by default because it's for checking, not reading. */}
      {sources.length > 0 && (
        <details className="mt-2">
          <summary className="cursor-pointer text-[11px] underline decoration-dotted underline-offset-2">
            Where these prices came from ({sources.length} {sources.length === 1 ? 'source' : 'sources'})
          </summary>
          <ul className="mt-2 space-y-1">
            {sources.map((s, i) => (
              <li key={i} className="truncate">
                <a href={s.url} target="_blank" rel="noopener noreferrer" className="underline decoration-dotted underline-offset-2">
                  {s.title || s.url}
                </a>
              </li>
            ))}
          </ul>
          {research?.from_cache && (
            <p className="mt-2 text-[10px] opacity-70">
              Reused from the last lookup for this route rather than fetched again.
            </p>
          )}
        </details>
      )}
    </div>
  )
}

// One hop, rendered inside the day it happens on. `why_this_mode` is shown
// rather than hidden because the model choosing a bus over a flight is a
// decision the traveller is entitled to disagree with — and seeing the
// reasoning is what makes disagreeing possible.
export function TravelLeg({ leg, money, editable, edits = {}, onStageAmount, onStageRemoval, onDiscard }) {
  const Icon = MODE_ICONS[Object.keys(MODE_ICONS).find((k) => leg.mode?.toLowerCase().includes(k))] || Route2
  return (
    <div className="mt-3 rounded-xl border border-[#e6dbc9] bg-[#faf6ee] px-3.5 py-2.5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <p className="flex items-center gap-2 text-sm font-semibold">
          <Icon size={14} className="shrink-0 text-[var(--sage-deep)]" />
          {leg.from} → {leg.to}
          <span className="font-normal text-[var(--muted)]">
            {leg.mode}
            {leg.hours ? ` · ${leg.hours}h` : ''}
          </span>
        </p>
        <p className="text-xs font-semibold tabular-nums text-[var(--sage-deep)]">{money(leg.leg_cost)}</p>
      </div>
      {leg.why_this_mode && <p className="mt-1 text-[11px] leading-5 text-[var(--muted)]">{leg.why_this_mode}</p>}
      {leg.expenses?.length > 0 && (
        <ul className="mt-2 space-y-1">
          {leg.expenses.map((e, i) => (
            <ExpenseLine
              key={e.id || i}
              expense={e}
              money={money}
              editable={editable}
              edit={edits[e.id]}
              staged={e.id in edits}
              onStageAmount={onStageAmount}
              onStageRemoval={onStageRemoval}
              onDiscard={onDiscard}
            />
          ))}
        </ul>
      )}
    </div>
  )
}

// A single priced line, carrying its own provenance.
//
// Only researched and derived lines are marked. Estimates get nothing —
// they're the majority, and forty identical "estimate" badges would be noise
// rather than disclosure; the banner at the top covers them collectively.
// What earns a mark is a figure someone can go and verify, which is exactly
// the distinction a traveller needs when deciding how much to trust a number.
//
// 'checked' means a price taken straight from a page. 'calculated' means one
// worked out from a researched input (a road leg costed off a real fuel
// price) — neither a quote nor a guess, and flattening it into either would
// misrepresent it.
// A single priced line, carrying its own provenance — and, while the trip is
// still a draft, editable.
//
// Only researched and derived lines are marked. Estimates get nothing —
// they're the majority, and forty identical "estimate" badges would be noise
// rather than disclosure; the banner at the top covers them collectively.
// What earns a mark is a figure someone can go and verify, which is exactly
// the distinction a traveller needs when deciding how much to trust a number.
//
// 'checked' means a price taken straight from a page. 'calculated' means one
// worked out from a researched input (a road leg costed off a real fuel
// price). 'your figure' means the traveller replaced it by hand — at which
// point the source is deliberately gone, because a number you typed was not
// published by Skyscanner and must not carry its name.
export function ExpenseLine({ expense, money, editable, edit, staged, onStageAmount, onStageRemoval, onDiscard }) {
  const researched = expense.basis === 'researched' || expense.basis === 'derived'
  const isUser = expense.basis === 'user'
  const removing = staged && edit === null
  const amended = staged && edit !== null

  return (
    <li className={`flex items-baseline justify-between gap-3 text-xs ${removing ? 'opacity-45' : ''}`}>
      <span className={`text-[var(--muted)] ${removing ? 'line-through' : ''}`}>
        {expense.description}
        {researched && (
          <span className="ml-1.5 rounded-full bg-[var(--sage)]/15 px-1.5 py-px text-[9px] font-bold uppercase tracking-[.5px] text-[var(--sage-deep)]">
            {expense.basis === 'derived' ? 'calculated' : 'checked'}
          </span>
        )}
        {isUser && (
          <span className="ml-1.5 rounded-full bg-[var(--brown)]/15 px-1.5 py-px text-[9px] font-bold uppercase tracking-[.5px] text-[var(--brown)]">
            your figure
          </span>
        )}
        {/* The source, where the number came from and when — the whole
            point of keeping provenance on the record. Rendered as a real
            link when there's a URL, because "checked online" that can't be
            opened is just a claim. Everything here came from the search
            results, never from the model, so there are no invented
            citations to link to. */}
        {researched && expense.source && (
          <span className="ml-1.5 whitespace-nowrap">
            {expense.source_url ? (
              <a
                href={expense.source_url}
                target="_blank"
                rel="noopener noreferrer"
                className="underline decoration-dotted underline-offset-2 hover:text-[var(--sage-deep)]"
                title={expense.checked_at ? `Checked ${new Date(expense.checked_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}` : undefined}
              >
                {expense.source}
              </a>
            ) : (
              <span className="italic">{expense.source}</span>
            )}
            {expense.checked_at && (
              <span className="ml-1 text-[10px] opacity-70">· {relativeDay(expense.checked_at)}</span>
            )}
          </span>
        )}
        {/* Shown only when a conversion actually happened, so the rate that
            produced the second figure is auditable rather than implied. */}
        {expense.fx_rate && !amended && (
          <span className="ml-1.5 text-[10px] opacity-70">@ {expense.fx_rate}</span>
        )}
        {staged && (
          <button
            type="button"
            onClick={() => onDiscard(expense.id)}
            className="ml-1.5 text-[10px] font-semibold text-[var(--brown)] underline decoration-dotted underline-offset-2"
          >
            undo
          </button>
        )}
      </span>

      <span className="flex shrink-0 items-center gap-1.5 tabular-nums">
        {editable && expense.id ? (
          <>
            <input
              type="number"
              min="0"
              step="1"
              disabled={removing}
              value={amended ? edit.amount : Math.round(expense.amount ?? 0)}
              onChange={(e) => onStageAmount(expense.id, e.target.value)}
              aria-label={`Cost for ${expense.description || 'this item'}`}
              className={`w-24 rounded-md border px-1.5 py-0.5 text-right text-xs tabular-nums outline-none transition disabled:opacity-50 ${
                amended ? 'border-[var(--brown)] bg-[#fdf6ea]' : 'border-[#e0d4c0] bg-[var(--ivory)] focus:border-[var(--sage)]'
              }`}
            />
            <button
              type="button"
              onClick={() => (removing ? onDiscard(expense.id) : onStageRemoval(expense.id))}
              title={removing ? 'Keep this line' : 'Remove this line'}
              className="rounded p-0.5 text-[var(--muted)] transition hover:text-[#9a4b3d]"
            >
              <X size={12} />
            </button>
          </>
        ) : (
          /* The original figure leads. A source that said USD 120 said USD
             120 — the converted number is a convenience, not the fact. */
          <span>
            {expense.currency_original && expense.currency_original !== (expense.currency || '') ? (
              <>
                {expense.currency_original} {Number(expense.amount_original).toLocaleString('en-US', { maximumFractionDigits: 0 })}
                <span className="ml-1 text-[var(--muted)]">≈ {money(expense.amount)}</span>
              </>
            ) : (
              money(expense.amount)
            )}
          </span>
        )}
      </span>
    </li>
  )
}
