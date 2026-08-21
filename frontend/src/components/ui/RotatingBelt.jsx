'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'

// A belt that actually travels — extracted from the landing page's country
// belt once a second consumer (the Dashboard's per-category trip belts)
// needed the exact same mechanism. The hard-won parts live here ONCE:
// everything below is unchanged from the original, just parameterised
// instead of hardcoded to countries.
//
// HOW THE INFINITE LOOP WORKS
// The track holds THREE consecutive copies of `items` and the index is
// kept inside the middle copy. That guarantees a full list of cards
// already exists off-screen on both sides, so a press slides into real
// cards rather than into empty space.
//
// When a press carries the index out of the middle copy, the index is
// rewound by one list length with the transition switched off. The cards
// under the window are identical either way, so the correction cannot be
// seen — and the belt can then run in one direction forever.
//
// WHY A CSS TRANSITION RATHER THAN FRAMER-MOTION
// A first attempt drove the track with framer-motion's useAnimation. Its
// controls never bound to the element — the transform stayed `none`
// through both set() and start(), so the belt did not move at all
// (framer-motion 11.15 against React 19.2). A transform transition is
// exactly what CSS is for, it is GPU-composited, and a timer gives the
// same completion signal without a library in the path.
//
// The rewind specifically runs on a TIMER rather than `transitionend`. That
// event only fires if the transition actually runs, and it does not run
// when the element is off-screen, the tab is backgrounded, or the
// transition is interrupted. Any single miss would leave the belt
// permanently locked mid-press — which is exactly what happened in
// testing. A timer always fires, so the belt cannot wedge.
const GAP = 20
const COPIES = 3
const DURATION = 550
const EASE = `transform ${DURATION}ms cubic-bezier(.22,.61,.36,1)`

export function RotatingBelt({ items, itemKey, renderItem, basisClassName, ariaLabel, maxVisible }) {
  const total = items.length
  // Without this, a category with only 1-2 real items still got the
  // infinite-loop treatment: 3 copies of the same 1-2 cards, which at a
  // 4-per-row breakpoint means the SAME card appears twice in one glance —
  // it looks like a bug, because it is one. `maxVisible` is the caller's
  // own largest per-row count (whatever its `basisClassName` tops out at);
  // once there are more real items than that, there is something genuine
  // to reveal and the belt behaves as before. Left undefined, nothing
  // changes — this defaults to always allowing rotation, so a caller that
  // doesn't pass it (the country belt) is unaffected.
  const canRotate = maxVisible == null || total > maxVisible
  const trackRef = useRef(null)
  const cardRef = useRef(null)
  const busy = useRef(false)

  const [step, setStep] = useState(0)
  const [index, setIndex] = useState(canRotate ? total : 0) // start inside the middle copy
  // Off for the very first paint and for the rewind, so neither the initial
  // jump to the middle copy nor the loop correction is ever animated.
  const [animated, setAnimated] = useState(false)

  // Card widths come from CSS, not from here, so the belt never renders at
  // zero width. This only reads the resulting width back to know how far a
  // single press should travel.
  useEffect(() => {
    const measure = () => {
      if (!cardRef.current) return
      setAnimated(false)
      setStep(cardRef.current.getBoundingClientRect().width + GAP)
    }
    measure()
    const observer = new ResizeObserver(measure)
    if (trackRef.current) observer.observe(trackRef.current)
    return () => observer.disconnect()
  }, [])

  const timer = useRef(null)
  useEffect(() => () => clearTimeout(timer.current), [])

  const go = useCallback(
    (direction) => {
      // The `disabled` attribute on the buttons below is what actually
      // stops a click reaching this in the normal case — a disabled
      // button dispatches no click event at all. This is a second guard
      // for anything that might call go() directly.
      if (!canRotate || busy.current || step <= 0) return
      busy.current = true
      setAnimated(true)

      const target = index + direction
      setIndex(target)

      timer.current = setTimeout(() => {
        const rewound = target >= total * 2 ? target - total : target < total ? target + total : target
        if (rewound !== target) {
          setAnimated(false)
          setIndex(rewound)
        }
        busy.current = false
      }, DURATION + 20)
    },
    [index, step, total, canRotate]
  )

  if (total === 0) return null

  const arrow =
    'grid size-11 place-items-center rounded-full bg-[var(--ivory)] text-[var(--ink)] shadow-[0_8px_24px_rgba(28,26,21,.28)] transition hover:scale-105 hover:bg-white active:scale-95 disabled:pointer-events-none disabled:opacity-30 disabled:shadow-none disabled:hover:scale-100'

  // When rotation is off, render the real items exactly once — not
  // `total * COPIES` of them. Duplicating a 2-item list into 6 cards was
  // the actual bug being fixed here; a single real pass means there is
  // nothing to duplicate in the first place, and the transform is pinned
  // to 0 rather than being index-driven.
  const renderCount = canRotate ? total * COPIES : total

  return (
    <div className="relative">
      {/* The window. The track is wider than this and slides beneath it.
          Padding + a matching negative margin, not just `overflow-hidden`
          on its own: every card carries its own box-shadow (and grows a
          bigger one on hover, plus a lift via translate-y), and a shadow
          extends OUTSIDE an element's box — with zero room between the
          cards and this window's own edge, that shadow was getting clipped
          flush at the top and bottom, and what little showed in the 20px
          gap between cards was close enough to bleed into its neighbour's,
          reading as one smudged strip rather than two clean per-card
          shadows. The padding gives the shadow somewhere to actually
          render; the equal-and-opposite negative margin cancels the size
          change back out, so the visible card row and the arrow buttons'
          vertical centering land exactly where they did before. */}
      <div ref={trackRef} className="-mx-8 -my-10 overflow-hidden px-8 py-10 sm:-mx-10 sm:-my-12 sm:px-10 sm:py-12">
        <div
          className="flex w-full will-change-transform"
          style={{
            gap: GAP,
            transform: canRotate ? `translate3d(${-index * step}px,0,0)` : 'none',
            transition: canRotate && animated ? EASE : 'none',
          }}
        >
          {Array.from({ length: renderCount }, (_, position) => {
            const item = items[position % total]
            return (
              <div
                key={canRotate ? `${Math.floor(position / total)}-${itemKey(item)}` : itemKey(item)}
                ref={position === 0 ? cardRef : undefined}
                // A percentage flex-basis resolves against the track's own
                // width, which is the window's width — so the card count per
                // screen stays a CSS decision. They overflow the track on
                // purpose; shrink-0 stops flex compressing them back in.
                className={`shrink-0 ${basisClassName}`}
              >
                {/* Raw position, not a pre-decided boolean — how many of the
                    3 copies' worth of cards deserve eager image loading is a
                    call each skin makes for itself (the country belt wants
                    its first 4; a differently-sized card grid may want a
                    different cutoff). */}
                {renderItem(item, position)}
              </div>
            )
          })}
        </div>
      </div>

      <button
        type="button"
        onClick={() => go(-1)}
        disabled={!canRotate}
        aria-label={`Previous ${ariaLabel}`}
        className={`${arrow} absolute -left-4 top-1/2 z-20 -translate-y-1/2 sm:-left-5`}
      >
        <ChevronLeft size={20} />
      </button>
      <button
        type="button"
        onClick={() => go(1)}
        disabled={!canRotate}
        aria-label={`Next ${ariaLabel}`}
        className={`${arrow} absolute -right-4 top-1/2 z-20 -translate-y-1/2 sm:-right-5`}
      >
        <ChevronRight size={20} />
      </button>
    </div>
  )
}
