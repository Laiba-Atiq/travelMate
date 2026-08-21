'use client'

// Step 8 of the Plan a Trip wizard, and the only one that both writes and
// ends. It generates the itinerary, lets the creator review and edit it,
// and then closes the wizard by finalizing the plan.
//
// FEASIBILITY WARNINGS ARE NOT DECORATION. aiService deliberately returns
// feasibility.realistic=false with plain-language warnings instead of
// quietly emitting an impossible plan, and normalises the block so
// `warnings` is always an array. Rendering an unrealistic itinerary as if
// it were a normal one is the exact failure this exists to prevent, so the
// banner sits above the itinerary, not below it, and the ending buttons
// name the risk rather than pretending it isn't there.
//
// Editing is day text and packing only (the backend's EDITABLE_DAY_FIELDS),
// and only while the trip is still a draft — it rejects edits afterwards,
// so the UI stops offering them at exactly the same point rather than
// letting someone type into a field whose save will 400.

import { useEffect, useRef, useState } from 'react'
import {
  AlertTriangle, Check, Loader2, Pencil, RefreshCw,
  Route as RouteIcon, Sparkles, TriangleAlert, Wallet,
} from 'lucide-react'
import { tripApi } from '@/features/trips/api/tripApi'
import { StepCard, StepDraftGuard } from '@/features/trips/components/wizard/StepShell'
import {
  ExpenseLine,
  formatMoney,
  PriceProvenanceBanner,
  TravelLeg,
} from '@/features/trips/components/itinerary/ItineraryParts'
import { SAVE_DELAY } from '@/features/trips/components/wizard/wizardHelpers'

// Matches the backend's EDITABLE_DAY_FIELDS. Anything outside this list is
// generated-only — estimated_cost and destination are the AI's arithmetic
// and routing, not prose to reword.
const DAY_FIELDS = [
  { key: 'morning', label: 'Morning' },
  { key: 'afternoon', label: 'Afternoon' },
  { key: 'evening', label: 'Evening' },
]

const MAX_ACTIVITIES = 40

export function AiPlannerStep({ trip, onSaved, onSage = false }) {
  const [activities, setActivities] = useState([])
  const [activityDraft, setActivityDraft] = useState('')
  const [generating, setGenerating] = useState(false)
  const [ending, setEnding] = useState(false)
  const [error, setError] = useState('')
  const [savingEdit, setSavingEdit] = useState(false)
  // Pending line-item changes, keyed by the stable id each priced line
  // carries: { e7: { amount: 12000 }, e9: null }  (null = remove the line).
  // Held locally until "Update total" so a few related changes land as one
  // recompute rather than the total lurching after every keystroke.
  const [expenseEdits, setExpenseEdits] = useState({})
  const [applyingEdits, setApplyingEdits] = useState(false)
  const editTimer = useRef(null)

  useEffect(() => () => { if (editTimer.current) clearTimeout(editTimer.current) }, [])

  if (!trip?.id) return <StepDraftGuard icon={Sparkles} />

  const itinerary = trip.itinerary_json || null
  const currency = trip.currency || 'PKR'
  const isDraft = trip.status === 'draft'

  // Mirrors the backend's requireDestinations: manual mode needs at least
  // one, ai_selected is allowed to be empty because the AI picks them.
  const hasDestinations = trip.destination_mode === 'ai_selected' || (trip.destinations?.length ?? 0) > 0

  function addActivity() {
    const value = activityDraft.trim()
    if (!value || activities.includes(value) || activities.length >= MAX_ACTIVITIES) return
    setActivities([...activities, value])
    setActivityDraft('')
  }

  async function handleGenerate() {
    setGenerating(true)
    setError('')
    try {
      const updated = await tripApi.generateItinerary(trip.id, { selected_activities: activities })
      onSaved(updated)
    } catch (err) {
      setError(err.message || 'Could not generate the itinerary. Please try again.')
    } finally {
      setGenerating(false)
    }
  }

  // Debounced, because this fires per keystroke out of the day editors. The
  // payload is a patch keyed by day number, which is what the backend
  // matches on — day order in the array is irrelevant to it.
  function scheduleItinerarySave(payload) {
    if (editTimer.current) clearTimeout(editTimer.current)
    setSavingEdit(true)
    editTimer.current = setTimeout(async () => {
      try {
        const updated = await tripApi.updateItinerary(trip.id, payload)
        onSaved(updated)
        setError('')
      } catch (err) {
        setError(err.message || 'Could not save your edit.')
      } finally {
        setSavingEdit(false)
      }
    }, SAVE_DELAY)
  }

  const pendingEdits = Object.keys(expenseEdits).length

  function stageAmount(id, value) {
    setExpenseEdits((prev) => ({ ...prev, [id]: { amount: value } }))
  }
  function stageRemoval(id) {
    setExpenseEdits((prev) => ({ ...prev, [id]: null }))
  }
  function discardStaged(id) {
    setExpenseEdits((prev) => {
      const next = { ...prev }
      delete next[id]
      return next
    })
  }

  // Sends every staged change at once. The server recomputes the totals and
  // returns the whole itinerary — nothing is added up here, so the figure on
  // screen is always the one the backend actually stored.
  async function applyExpenseEdits() {
    if (!pendingEdits) return
    setApplyingEdits(true)
    setError('')
    try {
      const payload = {}
      for (const [id, patch] of Object.entries(expenseEdits)) {
        payload[id] = patch === null ? null : { amount: Number(patch.amount) }
      }
      const updated = await tripApi.updateItinerary(trip.id, { expenses: payload })
      onSaved(updated)
      setExpenseEdits({})
    } catch (err) {
      setError(err.message || 'Could not update your costs.')
    } finally {
      setApplyingEdits(false)
    }
  }

  function handleDayEdit(dayNumber, key, value) {
    const nextDays = itinerary.days.map((d) => (d.day === dayNumber ? { ...d, [key]: value } : d))
    onSaved({ ...trip, itinerary_json: { ...itinerary, days: nextDays } })
    scheduleItinerarySave({ days: [{ day: dayNumber, [key]: value }] })
  }

  async function handleEnd() {
    setEnding(true)
    setError('')
    try {
      const updated = await tripApi.finalizePlan(trip.id)
      onSaved(updated)
    } catch (err) {
      setError(err.message || 'Could not finish your trip. Please try again.')
    } finally {
      setEnding(false)
    }
  }

  const mutedText = onSage ? 'text-white/85' : 'text-[var(--muted)]'

  // ---- Nothing generated yet -------------------------------------------
  if (!itinerary) {
    return (
      <div className="space-y-6">
        <StepCard>
          <p className="text-sm font-semibold">Must-do activities</p>
          <p className="mt-0.5 text-xs text-[var(--muted)]">Optional — anything the plan should build around.</p>
          {/* Typed, not picked from a catalog. trips.destinations holds
              free text (you can type a place that isn't in Explore at
              all), so there's no reliable link back to a catalog row's
              must_do_activities to tick. These go to the AI as transient
              input and are never stored either way. */}
          <div className="mt-3 flex max-w-md gap-2">
            <input
              value={activityDraft}
              onChange={(e) => setActivityDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  addActivity()
                }
              }}
              placeholder="e.g. Sunrise at Attabad Lake"
              className="min-w-0 flex-1 rounded-xl border border-[#e0d4c0] bg-[var(--ivory)] px-3.5 py-2.5 text-sm placeholder:text-[#a3927a] focus:border-[var(--sage)] focus:outline-none"
            />
            <button
              type="button"
              onClick={addActivity}
              className="shrink-0 rounded-xl bg-[var(--sage)] px-4 py-2.5 text-xs font-semibold text-[var(--ivory)] transition hover:bg-[var(--sage-deep)]"
            >
              Add
            </button>
          </div>
          {activities.length > 0 && (
            <ul className="mt-3 flex flex-wrap gap-2">
              {activities.map((a) => (
                <li key={a}>
                  <button
                    type="button"
                    onClick={() => setActivities(activities.filter((x) => x !== a))}
                    className="rounded-full border-2 border-[var(--sage)] bg-[var(--sage)] px-3.5 py-1.5 text-xs font-semibold text-[var(--ivory)]"
                    title="Remove"
                  >
                    {a} ✕
                  </button>
                </li>
              ))}
            </ul>
          )}
        </StepCard>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleGenerate}
            disabled={generating || !hasDestinations}
            className={`flex items-center gap-2 rounded-full px-5 py-3 text-sm font-semibold transition ${
              generating || !hasDestinations
                ? 'cursor-not-allowed bg-[#e6dbc9] text-[#a3927a]'
                : onSage
                  ? 'bg-[var(--ivory)] text-[var(--sage-deep)] hover:bg-white'
                  : 'bg-[var(--sage)] text-[var(--ivory)] hover:bg-[var(--sage-deep)]'
            }`}
          >
            {generating ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />}
            {generating ? 'Planning your trip…' : 'Generate my itinerary'}
          </button>
          {!hasDestinations && <p className={`text-sm ${mutedText}`}>Add a destination in Step 2 first.</p>}
          {generating && <p className={`text-sm ${mutedText}`}>This takes a moment — the planner is working out a realistic route.</p>}
        </div>

        {error && <p className={onSage ? 'text-sm text-[#ffd7c9]' : 'text-sm text-[#9a4b3d]'}>{error}</p>}
      </div>
    )
  }

  // ---- Itinerary exists -------------------------------------------------
  const { feasibility, route, travel_notes: travelNotes, days, budget_breakdown: budget, packing_suggestions: packing } = itinerary
  const unrealistic = feasibility?.realistic === false
  const warnings = feasibility?.warnings || []

  // Itineraries generated before costs were itemised have no route_legs and
  // no per-day expenses — just a day total the model made up. They still
  // render; they simply show no line items, and the notice below still
  // tells the reader the figures are estimates, which was true then too.
  const routeLegs = itinerary.route_legs || []
  const legsForDay = (dayNumber) => routeLegs.filter((l) => l.day != null && l.day === dayNumber)
  // A leg the model didn't tag with a day would otherwise vanish from the
  // page while still counting toward the total — worse than showing it
  // somewhere slightly wrong.
  const orphanLegs = routeLegs.filter((l) => l.day == null || !days?.some((d) => d.day === l.day))
  const money = (v) => formatMoney(v, budget?.currency || currency)

  return (
    <div className="space-y-6">
      {/* Above the itinerary on purpose. A warning under a beautifully
          rendered day-by-day plan is one the reader has already stopped
          looking for. */}
      {(unrealistic || warnings.length > 0) && (
        <div className="rounded-2xl border-2 border-[#c2703f] bg-[#fdf1e6] p-5 shadow-[0_18px_42px_rgba(97,76,51,.12)] sm:p-6">
          <p className="flex items-center gap-2 text-sm font-semibold text-[#8c4a22]">
            <TriangleAlert size={16} className="shrink-0" />
            {unrealistic ? "This plan doesn't fully add up" : 'Worth knowing before you commit'}
          </p>
          <ul className="mt-3 space-y-2">
            {warnings.map((w, i) => (
              <li key={i} className="flex gap-2 text-sm leading-6 text-[#6d4222]">
                <span aria-hidden="true" className="mt-2 size-1.5 shrink-0 rounded-full bg-[#c2703f]" />
                {w}
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-[#8c6a4a]">
            You can still continue — adjust an earlier step and regenerate if you'd rather resolve it first.
          </p>
        </div>
      )}

      <PriceProvenanceBanner research={itinerary.price_research} onSage={onSage} />

      {route?.length > 0 && (
        <StepCard>
          <p className="flex items-center gap-2 text-sm font-semibold">
            <RouteIcon size={15} className="text-[var(--sage-deep)]" /> Suggested route
          </p>
          <ol className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-2">
            {route.map((place, i) => (
              <li key={`${place}-${i}`} className="flex items-center gap-2">
                <span className="rounded-full border-2 border-[#e0d4c0] bg-[var(--ivory)] px-3.5 py-1.5 text-xs font-semibold text-[#7b6047]">{place}</span>
                {i < route.length - 1 && <span aria-hidden="true" className="text-[var(--muted)]">→</span>}
              </li>
            ))}
          </ol>
          {travelNotes?.length > 0 && (
            <ul className="mt-4 space-y-2">
              {travelNotes.map((n, i) => (
                <li key={i} className="flex gap-2 text-xs leading-5 text-[var(--muted)]">
                  <span aria-hidden="true" className="mt-1.5 size-1 shrink-0 rounded-full bg-[#dcc9a8]" />
                  {n}
                </li>
              ))}
            </ul>
          )}
        </StepCard>
      )}

      {days?.length > 0 && (
        <div className="space-y-4">
          {days.map((day) => (
            <StepCard key={day.day}>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="text-sm font-semibold">
                  Day {day.day}
                  {day.destination ? <span className="font-normal text-[var(--muted)]"> · {day.destination}</span> : null}
                </p>
                {day.estimated_cost != null && (
                  <p className="text-xs font-semibold text-[var(--sage-deep)]">{formatMoney(day.estimated_cost, currency)}</p>
                )}
              </div>

              <EditableText
                value={day.title || ''}
                onChange={(v) => handleDayEdit(day.day, 'title', v)}
                editable={isDraft}
                className="mt-1 font-display text-lg tracking-tight"
                placeholder="Untitled day"
              />

              {/* Travel first, and inside the day it happens on. This is the
                  whole point of the itemisation change: a day that involves
                  a flight now shows that flight, priced, rather than a total
                  that quietly excluded it. */}
              {legsForDay(day.day).map((leg, i) => (
                <TravelLeg
                  key={`${leg.from}-${leg.to}-${i}`}
                  leg={leg}
                  money={money}
                  editable={isDraft}
                  edits={expenseEdits}
                  onStageAmount={stageAmount}
                  onStageRemoval={stageRemoval}
                  onDiscard={discardStaged}
                />
              ))}

              <dl className="mt-3 space-y-2.5">
                {DAY_FIELDS.map((f) => (
                  <div key={f.key}>
                    <dt className="text-[10px] font-bold uppercase tracking-[1.6px] text-[var(--brown)]">{f.label}</dt>
                    <dd>
                      <EditableText
                        value={day[f.key] || ''}
                        onChange={(v) => handleDayEdit(day.day, f.key, v)}
                        editable={isDraft}
                        className="text-sm leading-6"
                        placeholder="—"
                      />
                    </dd>
                  </div>
                ))}
              </dl>

              {day.expenses?.length > 0 && (
                <ul className="mt-4 space-y-1.5 border-t border-[#e6dbc9] pt-3">
                  {day.expenses.map((e, i) => (
                    <ExpenseLine
                      key={e.id || i}
                      expense={e}
                      money={money}
                      editable={isDraft}
                      edit={expenseEdits[e.id]}
                      staged={e.id in expenseEdits}
                      onStageAmount={stageAmount}
                      onStageRemoval={stageRemoval}
                      onDiscard={discardStaged}
                    />
                  ))}
                </ul>
              )}
            </StepCard>
          ))}

          {orphanLegs.length > 0 && (
            <StepCard>
              <p className="text-sm font-semibold">Other travel</p>
              <p className="mt-0.5 text-xs text-[var(--muted)]">Counted in your total, but not tied to a specific day.</p>
              {orphanLegs.map((leg, i) => (
                <TravelLeg key={i} leg={leg} money={money} />
              ))}
            </StepCard>
          )}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        {budget && (
          <StepCard>
            <p className="flex items-center gap-2 text-sm font-semibold">
              <Wallet size={15} className="text-[var(--sage-deep)]" /> Estimated cost
            </p>
            <dl className="mt-3 space-y-1.5 text-sm">
              {['transport', 'accommodation', 'food', 'activities', 'other'].map((k) =>
                budget[k] == null ? null : (
                  <div key={k} className="flex justify-between gap-4">
                    <dt className="capitalize text-[var(--muted)]">{k}</dt>
                    <dd className="tabular-nums">{money(budget[k])}</dd>
                  </div>
                )
              )}
              <div className="flex justify-between gap-4 border-t border-[#e6dbc9] pt-1.5 font-semibold">
                <dt>Total</dt>
                <dd className="tabular-nums">{money(budget.total)}</dd>
              </div>
            </dl>
            {/* Said plainly because it's the guarantee that matters: this
                total is the sum of the lines above it, not a figure the
                planner asserted. */}
            {budget.item_count > 0 && (
              <p className="mt-2 text-[11px] text-[var(--muted)]">
                Added up from {budget.item_count} priced items{budget.edited_by_user ? ', including your own figures' : ''}.
              </p>
            )}
          </StepCard>
        )}

        {packing?.length > 0 && (
          <StepCard>
            <p className="text-sm font-semibold">Packing suggestions</p>
            <ul className="mt-3 flex flex-wrap gap-2">
              {packing.map((item, i) => (
                <li key={i} className="rounded-full border-2 border-[#e0d4c0] bg-[var(--ivory)] px-3.5 py-1.5 text-xs font-semibold text-[#7b6047]">
                  {item}
                </li>
              ))}
            </ul>
          </StepCard>
        )}
      </div>

      {/* The one place the edit flow is explained. Worth stating plainly:
          nothing you change to a cost line takes effect until it is sent to
          the server, because the server is what adds the lines up — and
          Regenerate does the opposite of applying your edits, it throws them
          away and asks the planner for a fresh itinerary. */}
      {isDraft && (
        <div className="rounded-2xl border-2 border-[#dcc9a8] bg-[#f7f0e3] px-5 py-4">
          <p className="text-sm font-semibold text-[#7b6047]">Editing your plan</p>
          <p className="mt-1 text-xs leading-6 text-[var(--muted)]">
            Change any day's wording straight on the page, and edit or remove any cost line above. Cost
            changes are held until you press <strong>Update total</strong> — that recalculates the
            day totals and the overall cost from the lines that are left.
          </p>
          <p className="mt-1 text-xs leading-6 text-[var(--muted)]">
            <strong>Regenerate</strong> is a different thing: it asks the planner for a brand-new
            itinerary and <strong>discards every edit you've made</strong>. Use it to change the shape
            of the trip, and do your wording and pricing pass afterwards.
          </p>

          <div className="mt-3 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={applyExpenseEdits}
              disabled={!pendingEdits || applyingEdits}
              className={`flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition ${
                !pendingEdits || applyingEdits
                  ? 'cursor-not-allowed bg-[#e6dbc9] text-[#a3927a]'
                  : 'bg-[var(--sage)] text-[var(--ivory)] hover:bg-[var(--sage-deep)]'
              }`}
            >
              {applyingEdits ? <Loader2 size={14} className="animate-spin" /> : <Wallet size={14} />}
              {applyingEdits ? 'Updating…' : 'Update total'}
            </button>
            <p className="text-xs text-[var(--muted)]">
              {pendingEdits
                ? `${pendingEdits} unsaved cost change${pendingEdits === 1 ? '' : 's'}.`
                : 'No unsaved cost changes.'}
            </p>
            {pendingEdits > 0 && (
              <button
                type="button"
                onClick={() => setExpenseEdits({})}
                className="text-xs font-semibold text-[var(--brown)] underline decoration-dotted underline-offset-2"
              >
                Discard changes
              </button>
            )}
          </div>
        </div>
      )}

      {/* ---- Ending ---- */}
      {isDraft ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleEnd}
              disabled={ending}
              className={`flex items-center gap-2 rounded-full px-5 py-3 text-sm font-semibold transition ${
                ending
                  ? 'cursor-not-allowed bg-[#e6dbc9] text-[#a3927a]'
                  : onSage
                    ? 'bg-[var(--ivory)] text-[var(--sage-deep)] hover:bg-white'
                    : 'bg-[var(--sage)] text-[var(--ivory)] hover:bg-[var(--sage-deep)]'
              }`}
            >
              {ending ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />}
              {ending ? 'Finishing…' : 'Finalize my trip'}
            </button>

            <button
              type="button"
              onClick={handleGenerate}
              disabled={generating}
              className={`flex items-center gap-2 rounded-full border-2 px-4 py-2.5 text-xs font-semibold transition ${
                onSage
                  ? 'border-[var(--ivory)]/70 text-[var(--ivory)] hover:bg-white/10'
                  : 'border-[#e0d4c0] text-[#7b6047] hover:border-[var(--sage-soft)] hover:text-[var(--sage-deep)]'
              } ${generating ? 'cursor-not-allowed opacity-60' : ''}`}
            >
              {generating ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
              {generating ? 'Regenerating…' : 'Regenerate'}
            </button>

            {savingEdit && (
              <p className={`flex items-center gap-2 text-sm ${mutedText}`}>
                <Loader2 size={14} className="animate-spin" /> Saving your edit…
              </p>
            )}
          </div>

          <p className={`text-xs ${mutedText}`}>
            This marks your trip as planned and moves it out of your drafts.
          </p>

          {unrealistic && (
            <p className={`flex items-start gap-2 text-xs ${onSage ? 'text-[#ffd7c9]' : 'text-[#9a4b3d]'}`}>
              <AlertTriangle size={13} className="mt-0.5 shrink-0" />
              The warnings above still apply to this plan.
            </p>
          )}
        </div>
      ) : (
        <div className={`flex items-center gap-3 rounded-2xl border-2 px-5 py-4 ${onSage ? 'border-[var(--ivory)]/60 bg-white/10' : 'border-[var(--sage)] bg-[var(--sage)]/10'}`}>
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-[var(--sage)] text-[var(--ivory)]">
            <Check size={17} />
          </span>
          <div>
            <p className={`text-sm font-semibold ${onSage ? 'text-[var(--ivory)]' : 'text-[var(--sage-deep)]'}`}>
              Finalized — your trip is planned.
            </p>
            <p className={`text-xs ${mutedText}`}>It's on your Dashboard now. The itinerary can no longer be edited here.</p>
          </div>
        </div>
      )}

      {error && <p className={onSage ? 'text-sm text-[#ffd7c9]' : 'text-sm text-[#9a4b3d]'}>{error}</p>}
    </div>
  )
}

// Click-to-edit rather than a form field or a per-day edit toggle: the
// itinerary is mostly read, and a page of textareas reads like a form to
// correct rather than a plan to enjoy. Commits on blur, and the parent
// debounces the actual PATCH.
//
// `editable={false}` once the trip leaves draft renders plain text with no
// affordance at all — the backend refuses those edits, so offering them
// would only produce a 400 after the fact.
function EditableText({ value, onChange, editable, className = '', placeholder }) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(value)

  useEffect(() => { setDraft(value) }, [value])

  if (!editable) {
    return <p className={className}>{value || placeholder}</p>
  }

  if (editing) {
    return (
      <textarea
        autoFocus
        rows={2}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => {
          setEditing(false)
          if (draft !== value) onChange(draft)
        }}
        className={`w-full resize-y rounded-lg border border-[var(--sage)] bg-[var(--ivory)] px-2 py-1.5 focus:outline-none ${className}`}
      />
    )
  }

  return (
    <button
      type="button"
      onClick={() => setEditing(true)}
      className={`group flex w-full items-start gap-1.5 rounded-lg px-2 py-1.5 text-left transition hover:bg-[#f5efe4] ${className}`}
    >
      <span className={value ? '' : 'text-[#a3927a]'}>{value || placeholder}</span>
      <Pencil size={12} className="mt-1 shrink-0 text-[var(--muted)] opacity-0 transition group-hover:opacity-100" />
    </button>
  )
}
