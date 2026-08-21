'use client'

// Adapted from React Bits' TiltedCard (reactbits.dev) — two deliberate
// departures from the reference, both because "code can be altered as
// desired":
//
// 1. `framer-motion` instead of the `motion` package. This project only
//    ever uses framer-motion (11.15, already a dependency everywhere else
//    in the app); it exports the exact same useMotionValue/useSpring APIs
//    the reference imports from `motion/react`, so there's no reason to
//    add a second, near-identical animation library for one component.
// 2. Wraps `children` instead of rendering its own hardcoded <img>. The
//    reference component owns image loading itself, which would mean
//    reimplementing (and keeping in sync with) everything CoverFrame
//    already does — Next/Image optimization, the server-side existsSync
//    check, the client-side onError fallback, and the substitute-image
//    fallback. Wrapping arbitrary children instead means CoverFrame stays
//    the single place a photo is framed, and TiltedCard only ever adds
//    the pointer-driven 3D tilt on top of it.
import { useRef, useState } from 'react'
import { motion, useMotionValue, useSpring } from 'framer-motion'
import styles from './TiltedCard.module.css'

const SPRING = { damping: 30, stiffness: 100, mass: 2 }

export function TiltedCard({
  children,
  captionText = '',
  scaleOnHover = 1.06,
  rotateAmplitude = 10,
  showTooltip = false,
  className = '',
}) {
  const ref = useRef(null)

  const x = useMotionValue(0)
  const y = useMotionValue(0)
  const rotateX = useSpring(useMotionValue(0), SPRING)
  const rotateY = useSpring(useMotionValue(0), SPRING)
  const scale = useSpring(1, SPRING)
  const opacity = useSpring(0)
  const rotateFigcaption = useSpring(0, { stiffness: 350, damping: 30, mass: 1 })

  const [lastY, setLastY] = useState(0)

  function handleMouse(e) {
    if (!ref.current) return
    const rect = ref.current.getBoundingClientRect()
    const offsetX = e.clientX - rect.left - rect.width / 2
    const offsetY = e.clientY - rect.top - rect.height / 2

    rotateX.set((offsetY / (rect.height / 2)) * -rotateAmplitude)
    rotateY.set((offsetX / (rect.width / 2)) * rotateAmplitude)

    x.set(e.clientX - rect.left)
    y.set(e.clientY - rect.top)

    rotateFigcaption.set(-(offsetY - lastY) * 0.6)
    setLastY(offsetY)
  }

  function handleMouseEnter() {
    scale.set(scaleOnHover)
    opacity.set(1)
  }

  function handleMouseLeave() {
    opacity.set(0)
    scale.set(1)
    rotateX.set(0)
    rotateY.set(0)
    rotateFigcaption.set(0)
  }

  return (
    <figure
      ref={ref}
      className={`${styles.figure} ${className}`}
      onMouseMove={handleMouse}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      <motion.div className={styles.inner} style={{ rotateX, rotateY, scale }}>
        {children}
      </motion.div>

      {showTooltip && captionText && (
        <motion.figcaption className={styles.caption} style={{ x, y, opacity, rotate: rotateFigcaption }}>
          {captionText}
        </motion.figcaption>
      )}
    </figure>
  )
}
