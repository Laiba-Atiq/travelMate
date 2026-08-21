// Client-side PDF export — jsPDF, per the plan: no new backend endpoint,
// column or permission, built entirely from data GET /trips/:id already
// returns. Creator only, but that's already enforced by the fact that only
// they can load the trip detail page this is called from in the first
// place — nothing extra to gate here.
//
// The PDF mirrors the on-screen page's own sections in the same order
// (status/dates, feasibility warnings, overview, itinerary), not a
// different document — someone comparing the screen to the PDF should
// recognise it immediately.
//
// TYPOGRAPHY IS DELIBERATELY PLAINER THAN THE SCREEN. The web page can
// carry five text colours and seven sizes because it has whitespace, cards
// and a backdrop doing the separating. On an A4 page that same mixture just
// reads as noise. So this uses ONE family, FOUR sizes and THREE text
// colours, and gets its structure from leading, hanging indents and rules
// instead — which is what actually makes a printed page scannable.
import { jsPDF } from 'jspdf'

const PAGE_WIDTH = 210 // A4, mm
const PAGE_HEIGHT = 297
const MARGIN = 18
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2

// jsPDF's built-in Helvetica encodes through a fixed table and SILENTLY
// DROPS anything outside it — no error, no fallback glyph, the character
// just disappears. Measured on a real export: every em dash, en dash,
// arrow and approximately-sign vanished, so "Morning — Colosseum tour"
// printed as "Morning  Colosseum tour" and the route line lost every
// separator it had.
//
// This matters far more than it sounds, because most of the prose here is
// LLM-written, and models reach for em dashes, curly quotes and ellipses
// constantly. Left unmapped they drop out mid-sentence.
//
// Everything is folded to plain ASCII rather than "close" Unicode, since a
// near-miss substitute is exactly what fails silently again later. The
// final strip is the backstop for anything not listed.
const GLYPHS = [
  // Dashes. U+2011 (non-breaking hyphen) is the one that actually bit: 19 of
  // them in a single itinerary, turning "Check-in" into "Checkin" and
  // "Rome-Florence" into "RomeFlorence".
  [/[\u2010-\u2015\u2043\u2212]/g, '-'],
  // Spaces. U+202F (narrow no-break space) closed "30 h" up into "30h".
  [/[\u00a0\u2000-\u200a\u202f\u205f\u3000]/g, ' '],
  // Zero-width joiners and the BOM carry no width, so they go entirely.
  [/[\u200b-\u200d\ufeff]/g, ''],
  [/[\u2018\u2019\u201a\u201b]/g, "'"],
  [/[\u201c\u201d\u201e\u201f]/g, '"'],
  [/\u2026/g, '...'],
  [/[\u2190-\u21ff]/g, '>'],
  [/\u2248/g, '~'],
  [/[\u2022\u2027]/g, '-'],
  [/\u00d7/g, 'x'],
  // Currency symbols outside Latin-1 would otherwise be stripped, taking the
  // currency off a price and leaving a bare number behind.
  [/\u20ac/g, 'EUR '],
  [/\u20b9/g, 'INR '],
  [/\u20a8/g, 'Rs '],
  [/\u20ba/g, 'TRY '],
  [/\u20bd/g, 'RUB '],
  [/\u20a9/g, 'KRW '],
]

function ascii(value) {
  let out = String(value ?? '')
  for (const [pattern, replacement] of GLYPHS) out = out.replace(pattern, replacement)
  // Keep printable ASCII plus the Latin-1 letters jsPDF does render (the
  // c-cedilla and e-acute in a French place name both survive). Everything
  // else, including the C1 control block, is dropped — there is nothing
  // sensible left to draw.
  out = out.replace(/[^\x20-\x7E\xA0-\xFF]/g, '')
  // Collapse the doubling the substitutions leave behind.
  return out.replace(/[ \t]{2,}/g, ' ').trim()
}

// Four sizes, and leading derived from the size rather than hand-picked per
// call — the old version had 9 and 9.5pt sitting next to each other, which
// isn't a distinction anyone can see, only one that makes the page restless.
const SIZE = { title: 18, heading: 12, body: 10, small: 8.5 }
const lead = (size) => size * 0.52 // pt -> comfortable mm leading

// Three text colours. The old MUTED was too light to hold up at small sizes
// in print, where there's no backlight doing half the work.
const INK = [58, 51, 43]
const SAGE = [77, 92, 62]
const MUTED = [104, 96, 85]
const WARNING = [138, 90, 36]
const RULE = [214, 202, 180]

const STATUS_LABEL = { draft: 'Draft', planned: 'Upcoming', ongoing: 'Ongoing', completed: 'Completed' }

const formatDate = (value) =>
  value ? new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : null

const num = (value) => Number(value).toLocaleString('en-US', { maximumFractionDigits: 0 })
const formatMoney = (value, currency) => (value == null ? null : `${currency || 'PKR'} ${num(value)}`)
const titleCase = (value) => String(value).replace(/(^|\s)\w/g, (c) => c.toUpperCase())

export function downloadTripPdf(trip) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const currency = trip.itinerary_json?.budget_breakdown?.currency || trip.currency || 'PKR'
  let y = MARGIN

  // Pagination lives in ONE place — a line that would run past the bottom
  // margin starts a fresh page instead of the text silently spilling off
  // the edge, which is the failure mode PDF layouts hit if you just write
  // at a fixed y with no bounds check.
  const ensureSpace = (needed) => {
    if (y + needed > PAGE_HEIGHT - MARGIN) {
      doc.addPage()
      y = MARGIN
    }
  }

  const setStyle = (size, color, weight) => {
    doc.setFont('helvetica', weight)
    doc.setFontSize(size)
    doc.setTextColor(...color)
  }

  // `hanging` is what makes wrapped bullets and labelled lines readable:
  // continuation lines sit under the TEXT, not under the marker, so the
  // left edge of the prose stays a straight line down the page.
  const write = (text, { size = SIZE.body, color = INK, weight = 'normal', indent = 0, hanging = 0 } = {}) => {
    setStyle(size, color, weight)
    const gap = lead(size)
    const width = CONTENT_WIDTH - indent - hanging
    const lines = doc.splitTextToSize(ascii(text), width)
    lines.forEach((line, i) => {
      ensureSpace(gap)
      doc.text(line, MARGIN + indent + (i === 0 ? 0 : hanging), y)
      y += gap
    })
  }

  // A bold lead-in followed by ordinary prose, wrapped as one block. Used
  // for the day parts, where "Morning" needs to be findable at a glance but
  // shouldn't cost a whole line of its own eight times over.
  const labelled = (label, body, { indent = 2 } = {}) => {
    const size = SIZE.body
    const gap = lead(size)
    const prefix = `${ascii(label)}  `
    setStyle(size, INK, 'bold')
    const prefixWidth = doc.getTextWidth(prefix)
    setStyle(size, INK, 'normal')

    const lines = doc.splitTextToSize(ascii(body), CONTENT_WIDTH - indent - prefixWidth)
    lines.forEach((line, i) => {
      ensureSpace(gap)
      if (i === 0) {
        setStyle(size, SAGE, 'bold')
        doc.text(prefix, MARGIN + indent, y)
        setStyle(size, INK, 'normal')
      }
      doc.text(line, MARGIN + indent + prefixWidth, y)
      y += gap
    })
  }

  // Label left, figure hard right. Numbers you might compare belong in a
  // column, not buried at the end of a sentence.
  const row = (label, value, { weight = 'normal', color = INK } = {}) => {
    const gap = lead(SIZE.body)
    ensureSpace(gap)
    setStyle(SIZE.body, color, weight)
    doc.text(ascii(label), MARGIN, y)
    doc.text(ascii(value), MARGIN + CONTENT_WIDTH, y, { align: 'right' })
    y += gap
  }

  // A priced line: description left, figure hard right, with the label
  // wrapped to whatever room the figure leaves. Provenance rides along as a
  // short marker rather than a URL, because a link nobody can click is just
  // clutter on paper — the source NAME is still the useful half.
  const AMOUNT_COLUMN = 34 // mm reserved on the right for the figure
  const costRow = (expense, indent) => {
    const size = SIZE.small
    const gap = lead(size)
    const marker =
      expense.basis === 'researched' ? 'checked'
      : expense.basis === 'derived' ? 'calculated'
      : expense.basis === 'user' ? 'your figure'
      : null
    const label = [expense.description, marker ? `(${marker}${expense.source ? `: ${expense.source}` : ''})` : null]
      .filter(Boolean)
      .join(' ')
    const amount =
      expense.currency_original && expense.currency_original !== expense.currency
        ? `${expense.currency_original} ${num(expense.amount_original)} ~ ${currency} ${num(expense.amount)}`
        : `${currency} ${num(expense.amount)}`

    const lines = doc.splitTextToSize(ascii(`- ${label}`), CONTENT_WIDTH - indent - AMOUNT_COLUMN)
    lines.forEach((line, i) => {
      ensureSpace(gap)
      setStyle(size, MUTED, 'normal')
      doc.text(line, MARGIN + indent + (i === 0 ? 0 : 2.5), y)
      if (i === 0) doc.text(ascii(amount), MARGIN + CONTENT_WIDTH, y, { align: 'right' })
      y += gap
    })
  }

  // One hop, printed inside the day it happens on. `why_this_mode` is kept
  // because the planner choosing a bus over a flight is a decision the
  // traveller is entitled to disagree with, and seeing the reasoning is what
  // makes disagreeing possible.
  const travelLeg = (leg, indent = 2) => {
    const gap = lead(SIZE.body)
    ensureSpace(gap * 2)
    const where = `${leg.from} > ${leg.to}`
    const how = [leg.mode, leg.hours ? `${leg.hours}h` : null].filter(Boolean).join(', ')
    setStyle(SIZE.body, INK, 'bold')
    doc.text(ascii(where), MARGIN + indent, y)
    const whereWidth = doc.getTextWidth(ascii(where) + '  ')
    if (how) {
      setStyle(SIZE.small, MUTED, 'normal')
      doc.text(ascii(how), MARGIN + indent + whereWidth, y)
    }
    if (leg.leg_cost != null) {
      setStyle(SIZE.small, INK, 'bold')
      doc.text(ascii(`${currency} ${num(leg.leg_cost)}`), MARGIN + CONTENT_WIDTH, y, { align: 'right' })
    }
    y += gap
    if (leg.why_this_mode) {
      write(leg.why_this_mode, { size: SIZE.small, color: MUTED, indent: indent + 2, hanging: 0 })
    }
    for (const expense of leg.expenses || []) costRow(expense, indent + 2)
  }

  const rule = () => {
    ensureSpace(2)
    doc.setDrawColor(...RULE)
    doc.setLineWidth(0.3)
    doc.line(MARGIN, y, MARGIN + CONTENT_WIDTH, y)
    y += 2
  }

  const heading = (text) => {
    y += 5
    ensureSpace(14)
    rule()
    y += 3.5
    write(text, { size: SIZE.heading, color: SAGE, weight: 'bold' })
    y += 1.5
  }

  // ---- Header -----------------------------------------------------
  const places = Array.isArray(trip.destinations) ? trip.destinations : []
  const title = trip.title || (places.length ? places.join(', ') : trip.country || 'Untitled trip')

  write('TRAVELMATE', { size: SIZE.small, color: MUTED, weight: 'bold' })
  y += 1
  write(title, { size: SIZE.title, weight: 'bold' })
  y += 1

  const facts = [
    `${STATUS_LABEL[trip.status] || trip.status} / ${trip.trip_type === 'group' ? 'Group' : 'Solo'} trip`,
    places.length ? `${places.join(', ')}${trip.country ? `, ${trip.country}` : ''}` : null,
    trip.start_date || trip.end_date ? `${formatDate(trip.start_date) || '?'} to ${formatDate(trip.end_date) || '?'}` : null,
  ].filter(Boolean)
  for (const fact of facts) write(fact, { size: SIZE.body, color: MUTED })

  // ---- Feasibility warnings ----------------------------------------
  // Not optional, not tucked under the itinerary section — same rule as
  // the on-screen page: an unrealistic plan never renders as a normal one.
  const feasibility = trip.itinerary_json?.feasibility
  if (feasibility && (feasibility.realistic === false || feasibility.warnings?.length)) {
    heading(feasibility.realistic === false ? "This plan doesn't fully add up" : 'Worth knowing before you go')
    for (const warning of feasibility.warnings || []) {
      write(`-  ${warning}`, { color: WARNING, indent: 1, hanging: 4 })
      y += 1
    }
  }

  // ---- Overview -----------------------------------------------------
  heading('Overview')
  if (trip.budget_min || trip.budget_max) {
    row(
      'Budget',
      `${formatMoney(trip.budget_min, currency) || '?'} - ${formatMoney(trip.budget_max, currency) || '?'}`
    )
  }
  if (trip.traveler_count) row('Travellers', String(trip.traveler_count))
  if (trip.origin_city) row('Starting from', trip.origin_city)
  if (trip.interests?.length) write(`Interests: ${trip.interests.map(titleCase).join(', ')}`, { color: MUTED })
  if (trip.accommodation_preference?.length) {
    write(`Accommodation: ${trip.accommodation_preference.map(titleCase).join(', ')}`, { color: MUTED })
  }

  const requirements = trip.special_requirements || {}
  const activeRequirements = Object.entries(requirements).filter(([, v]) => v && String(v).trim())
  if (activeRequirements.length) {
    y += 3
    write('Special requirements', { weight: 'bold' })
    for (const [key, value] of activeRequirements) {
      labelled(`${titleCase(key)}:`, value)
    }
  }

  // ---- Itinerary ------------------------------------------------------
  const itinerary = trip.itinerary_json
  if (itinerary) {
    if (itinerary.route?.length) {
      heading('Route')
      // Same stops the on-screen sidebar's Route panel shows — origin and
      // return only appear when the trip actually has one set.
      const stops = [trip.origin_city, ...itinerary.route, trip.origin_city ? `Back to ${trip.origin_city}` : null]
        .filter(Boolean)
        .join('  >  ')
      write(stops)
      if (itinerary.travel_notes?.length) y += 2
      for (const note of itinerary.travel_notes || []) {
        write(`-  ${note}`, { size: SIZE.small, color: MUTED, indent: 1, hanging: 4 })
      }
    }

    if (itinerary.days?.length) {
      heading('Day by day')
      const routeLegs = itinerary.route_legs || []
      const legsForDay = (n) => routeLegs.filter((l) => l.day != null && l.day === n)

      itinerary.days.forEach((day, index) => {
        // A day is a unit — never split its heading from its first line.
        ensureSpace(30)
        if (index > 0) y += 3.5
        const cost = day.estimated_cost != null ? `${currency} ${num(day.estimated_cost)}` : ''
        const label = `Day ${day.day}${day.title ? `  ${day.title}` : ''}`
        const gap = lead(SIZE.body)
        ensureSpace(gap)
        setStyle(SIZE.body, SAGE, 'bold')
        doc.text(ascii(label), MARGIN, y)
        if (cost) {
          setStyle(SIZE.small, MUTED, 'normal')
          doc.text(ascii(cost), MARGIN + CONTENT_WIDTH, y, { align: 'right' })
        }
        y += gap
        if (day.destination) write(day.destination, { size: SIZE.small, color: MUTED })
        y += 0.5

        // Travel first, and inside the day it happens on — a day involving a
        // flight shows that flight, priced, rather than a day total that
        // quietly excluded it.
        for (const leg of legsForDay(day.day)) travelLeg(leg)

        if (day.morning) labelled('Morning', day.morning)
        if (day.afternoon) labelled('Afternoon', day.afternoon)
        if (day.evening) labelled('Evening', day.evening)

        // The day's own spending, itemised. This is the whole reason the
        // totals can be trusted: every figure above is a sum of these.
        for (const expense of day.expenses || []) costRow(expense, 2)
      })

      // A leg the planner didn't tag with a day would otherwise vanish from
      // the page while still counting toward the total.
      const orphanLegs = routeLegs.filter(
        (l) => l.day == null || !itinerary.days.some((d) => d.day === l.day)
      )
      if (orphanLegs.length) {
        y += 3.5
        write('Other travel', { weight: 'bold' })
        write('Counted in your total, but not tied to a specific day.', { size: SIZE.small, color: MUTED })
        for (const leg of orphanLegs) travelLeg(leg)
      }
    }

    const bb = itinerary.budget_breakdown
    if (bb?.total != null) {
      heading('Cost estimate')
      // Same caption as the on-screen Cost Estimate section, for the same
      // reason: every figure here is a party-wide total (the AI prompt is
      // explicit about that), not a per-traveller share.
      write(
        trip.traveler_count
          ? `Total for all ${trip.traveler_count} traveller${trip.traveler_count === 1 ? '' : 's'}, not per person.`
          : 'Total for the whole trip, not per person.',
        { size: SIZE.small, color: MUTED }
      )
      // Same disclosure the screen carries. A saved trip is exactly as
      // entitled to say which figures were checked and which were guessed.
      const research = itinerary.price_research
      const checked = research?.researched_item_count || 0
      write(
        checked > 0
          ? `${checked} of these were checked online; the rest are estimates. Confirm before you book.`
          : 'These are estimates, not live prices. Confirm before you book.',
        { size: SIZE.small, color: MUTED }
      )
      y += 2
      for (const [label, value] of [
        ['Transport', bb.transport],
        ['Accommodation', bb.accommodation],
        ['Food', bb.food],
        ['Activities', bb.activities],
        ['Other', bb.other],
      ]) {
        if (value == null) continue
        row(label, `${currency} ${num(value)}`)
      }
      y += 1
      rule()
      y += 2.5
      row('Total', `${currency} ${num(bb.total)}`, { weight: 'bold', color: SAGE })
      if (bb.item_count > 0) {
        write(`Added up from ${bb.item_count} priced items${bb.edited_by_user ? ', including your own figures' : ''}.`, {
          size: SIZE.small,
          color: MUTED,
        })
      }
    }

    if (itinerary.packing_suggestions?.length) {
      heading('Packing suggestions')
      write(itinerary.packing_suggestions.join(', '))
    }
  } else {
    heading('AI Itinerary')
    write('No itinerary generated yet.', { color: MUTED })
  }

  // ---- Footer on every page ------------------------------------------
  const pageCount = doc.internal.getNumberOfPages()
  for (let page = 1; page <= pageCount; page++) {
    doc.setPage(page)
    doc.setDrawColor(...RULE)
    doc.setLineWidth(0.3)
    doc.line(MARGIN, PAGE_HEIGHT - 14, MARGIN + CONTENT_WIDTH, PAGE_HEIGHT - 14)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(SIZE.small)
    doc.setTextColor(...MUTED)
    doc.text(ascii(`TravelMate / generated ${new Date().toLocaleDateString('en-GB')}`), MARGIN, PAGE_HEIGHT - 9)
    doc.text(`${page} / ${pageCount}`, MARGIN + CONTENT_WIDTH, PAGE_HEIGHT - 9, { align: 'right' })
  }

  const slug = ascii(title).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') || 'trip'
  doc.save(`travelmate-${slug}.pdf`)
}
