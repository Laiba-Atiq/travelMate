'use client'

// A simplified take on Motion Primitives' TransitionPanel (framer-motion
// enter/exit variants), adapted rather than ported 1:1 — and NOT built on
// AnimatePresence, deliberately. That was the first attempt: AnimatePresence
// wrapping a single keyed motion.div, standard textbook usage. Live testing
// showed the outgoing child simply never got removed from the DOM under
// this project's React 19 + framer-motion 11.15 pairing — three tabs
// clicked through left three panels' content stacked on the page at once.
// AppHeader.jsx already documents a neighbouring case of this same
// version pairing breaking framer-motion's imperative APIs; this looks
// like the same family of issue reaching AnimatePresence's exit/unmount
// coordination specifically.
//
// This version sidesteps it entirely: it never asks anything to unmount
// mid-animation. `shownIndex` (what's actually rendered) only changes
// AFTER the exit animation's own duration has elapsed via a plain
// setTimeout, so at any instant there is exactly one panel in the DOM —
// either the outgoing one mid-exit (still mounted, just animating its
// `animate` prop, not being removed) or the incoming one mid-enter (a
// fresh mount with a new `key`, correctness guaranteed by construction
// rather than by trusting library-internal unmount timing.
import { useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'

const DEFAULT_VARIANTS = {
  enter: { opacity: 0, y: -20, filter: 'blur(4px)' },
  center: { opacity: 1, y: 0, filter: 'blur(0px)' },
  exit: { opacity: 0, y: 20, filter: 'blur(4px)' },
}

const DEFAULT_TRANSITION = { duration: 0.22, ease: 'easeInOut' }

export function TransitionPanel({
  activeIndex,
  children,
  variants = DEFAULT_VARIANTS,
  transition = DEFAULT_TRANSITION,
  className = '',
}) {
  const panels = Array.isArray(children) ? children : [children]
  const [shownIndex, setShownIndex] = useState(activeIndex)
  const [phase, setPhase] = useState('center') // 'center' while idle, 'exit' while the outgoing panel is animating away
  const timeoutRef = useRef(null)

  useEffect(() => {
    if (activeIndex === shownIndex) return
    setPhase('exit')
    timeoutRef.current = setTimeout(() => {
      setShownIndex(activeIndex)
      setPhase('center')
    }, (transition.duration || 0.22) * 1000)
    return () => clearTimeout(timeoutRef.current)
    // Only re-run when the requested index changes — shownIndex changing
    // is this effect's own doing, not a new user intent to react to.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeIndex])

  return (
    <div className={`relative ${className}`}>
      <motion.div key={shownIndex} initial="enter" animate={phase} variants={variants} transition={transition}>
        {panels[shownIndex]}
      </motion.div>
    </div>
  )
}
