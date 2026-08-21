'use client'

// Adapted from React Bits' GooeyNav (reactbits.dev) — same particle/blob
// mechanics as the reference source, retinted to the app's own sage
// palette instead of the original white/black theme, and extended with
// two things the reference component doesn't need for a static demo but a
// real app nav does:
//
// 1. `href`-aware rendering: an item whose href starts with "#" renders as
//    a plain anchor (in-page scroll, used by the landing page's section
//    nav); anything else renders as a Next.js <Link> so route navigation
//    stays client-side instead of a full reload.
// 2. `activeHref`: when the caller passes the current route (AppHeader
//    passes `pathname`), the pill follows it even when the active page
//    changed WITHOUT a click on this nav — browser back/forward, a link
//    elsewhere on the page, a direct reload. That sync is silent (no
//    particle burst) since nothing here was actually clicked; only a real
//    click fires the animation. Landing page's hash-anchor nav doesn't
//    pass this — it's pure click-driven, same as the original component.
import { useRef, useEffect, useState } from 'react'
import Link from 'next/link'
import styles from './GooeyNav.module.css'

function findActiveIndex(items, activeHref) {
  if (activeHref == null) return -1
  return items.findIndex(({ href }) => activeHref === href || activeHref.startsWith(`${href}/`))
}

export function GooeyNav({
  items,
  activeHref = null,
  initialActiveIndex = 0,
  animationTime = 600,
  particleCount = 15,
  particleDistances = [60, 10],
  particleR = 90,
  timeVariance = 300,
  colors = [1, 2, 3, 1, 2, 3, 1, 4],
  className = '',
}) {
  const containerRef = useRef(null)
  const navRef = useRef(null)
  const filterRef = useRef(null)
  const hasMountBurstRef = useRef(false)
  const [activeIndex, setActiveIndex] = useState(() => {
    const derived = findActiveIndex(items, activeHref)
    return derived >= 0 ? derived : initialActiveIndex
  })

  const noise = (n = 1) => n / 2 - Math.random() * n

  const getXY = (distance, pointIndex, totalPoints) => {
    const angle = ((360 + noise(8)) / totalPoints) * pointIndex * (Math.PI / 180)
    return [distance * Math.cos(angle), distance * Math.sin(angle)]
  }

  const createParticle = (i, t, d, r) => {
    const rotate = noise(r / 10)
    return {
      start: getXY(d[0], particleCount - i, particleCount),
      end: getXY(d[1] + noise(7), particleCount - i, particleCount),
      time: t,
      scale: 1 + noise(0.2),
      color: colors[Math.floor(Math.random() * colors.length)],
      rotate: rotate > 0 ? (rotate + r / 20) * 10 : (rotate - r / 20) * 10,
    }
  }

  const bubbleTime = animationTime * 2 + timeVariance

  const makeParticles = (element) => {
    const d = particleDistances
    const r = particleR
    element.style.setProperty('--time', `${bubbleTime}ms`)

    for (let i = 0; i < particleCount; i++) {
      const t = animationTime * 2 + noise(timeVariance * 2)
      const p = createParticle(i, t, d, r)
      element.classList.remove(styles.active)

      setTimeout(() => {
        const particle = document.createElement('span')
        const point = document.createElement('span')
        particle.className = styles.particle
        particle.style.setProperty('--start-x', `${p.start[0]}px`)
        particle.style.setProperty('--start-y', `${p.start[1]}px`)
        particle.style.setProperty('--end-x', `${p.end[0]}px`)
        particle.style.setProperty('--end-y', `${p.end[1]}px`)
        particle.style.setProperty('--time', `${p.time}ms`)
        particle.style.setProperty('--scale', `${p.scale}`)
        particle.style.setProperty('--color', `var(--gooey-color-${p.color}, var(--sage))`)
        particle.style.setProperty('--rotate', `${p.rotate}deg`)

        point.className = styles.point
        particle.appendChild(point)
        element.appendChild(particle)
        requestAnimationFrame(() => element.classList.add(styles.active))
        setTimeout(() => {
          try {
            element.removeChild(particle)
          } catch {
            // already gone — fine
          }
        }, t)
      }, 30)
    }
  }

  const updateEffectPosition = (element) => {
    if (!containerRef.current || !filterRef.current) return
    const containerRect = containerRef.current.getBoundingClientRect()
    const pos = element.getBoundingClientRect()
    Object.assign(filterRef.current.style, {
      left: `${pos.x - containerRect.x}px`,
      top: `${pos.y - containerRect.y}px`,
      width: `${pos.width}px`,
      height: `${pos.height}px`,
    })
  }

  const handleClick = (e, index) => {
    if (activeIndex === index) return
    // handleKeyDown passes a synthetic { currentTarget: <li> }; a real
    // click's currentTarget is the <a>/<Link> itself (that's what the
    // onClick is bound to) — its parent is the <li> either way, since
    // that's the JSX structure below.
    const aEl = e.currentTarget
    const liEl = aEl.tagName === 'LI' ? aEl : aEl.parentElement

    setActiveIndex(index)
    updateEffectPosition(aEl)
    // The pill's own grow animation (`li.active::after`) reads --time via
    // CSS, so it must be set on the <li> itself (custom properties don't
    // inherit from a child) — this is what makes it settle to full size
    // exactly as the particle burst finishes, not on some fixed guess.
    liEl.style.setProperty('--time', `${bubbleTime}ms`)

    if (filterRef.current) {
      filterRef.current.querySelectorAll(`.${styles.particle}`).forEach((p) => filterRef.current.removeChild(p))
    }

    if (filterRef.current) makeParticles(filterRef.current)
  }

  const handleKeyDown = (e, index) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      const liEl = e.currentTarget.parentElement
      if (liEl) handleClick({ currentTarget: liEl }, index)
    }
  }

  // Keeps the pill glued to the active item across mount and resize.
  useEffect(() => {
    if (!navRef.current || !containerRef.current) return
    const activeLi = navRef.current.querySelectorAll('li')[activeIndex]
    if (activeLi) updateEffectPosition(activeLi)

    // Route-driven navs (AppHeader, via `activeHref`) can live in a layout
    // that gets torn down and remounted by a route change of its own —
    // Explore sits in a separate top-level layout from the rest of the
    // signed-in app specifically so it stays reachable signed-out, and
    // crossing that boundary destroys this whole component mid-burst,
    // however far its animation got. The freshly-mounted instance on the
    // other side would otherwise just appear already-filled with no
    // confetti at all. Replaying the burst once, right after mount, makes
    // that transition look the same as a same-layout click instead of
    // silently dropping the animation depending on which page you came
    // from. Pure click-driven navs (the landing page, no `activeHref`)
    // never get remounted out from under a click, so they don't need
    // this — and skipping it there avoids a burst firing on every cold
    // page load for no reason.
    if (!hasMountBurstRef.current) {
      hasMountBurstRef.current = true
      if (activeHref != null && activeLi && filterRef.current) {
        activeLi.style.setProperty('--time', `${bubbleTime}ms`)
        makeParticles(filterRef.current)
      }
    }

    const resizeObserver = new ResizeObserver(() => {
      const currentActiveLi = navRef.current?.querySelectorAll('li')[activeIndex]
      if (currentActiveLi) updateEffectPosition(currentActiveLi)
    })
    resizeObserver.observe(containerRef.current)
    return () => resizeObserver.disconnect()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeIndex])

  // Route-driven sync — see the file header. Deliberately no particle
  // burst here, only an instant reposition.
  //
  // Also re-runs when `items` itself changes shape, not just when
  // `activeHref` does — AppHeader renders this with a NARROWER `items`
  // (Explore only) until AuthContext finishes reading the session out of
  // localStorage, which cannot happen before the first client render. A
  // fresh load lands here with that narrow array, activeIndex derives
  // against IT (Explore is index 0 there), and once `items` grows to the
  // full four sections a moment later, index 0 means Dashboard instead —
  // with no re-derivation, the pill stayed stuck on Dashboard regardless
  // of the actual route. `items` is a new array reference every render
  // (AppHeader rebuilds it via .filter()), so the dependency has to be a
  // stable string of hrefs, not the array itself, or this would refire on
  // every render.
  const itemsKey = items.map((item) => item.href).join('|')
  useEffect(() => {
    const idx = findActiveIndex(items, activeHref)
    if (idx < 0 || idx === activeIndex) return
    setActiveIndex(idx)
    const li = navRef.current?.querySelectorAll('li')[idx]
    if (li) updateEffectPosition(li)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeHref, itemsKey])

  return (
    <div className={`${styles['gooey-nav-container']} ${className}`} ref={containerRef}>
      <nav>
        <ul ref={navRef}>
          {items.map((item, index) => {
            const isActive = activeIndex === index
            const isHash = item.href?.startsWith('#')
            const linkProps = {
              onClick: (e) => handleClick(e, index),
              onKeyDown: (e) => handleKeyDown(e, index),
            }
            return (
              // The `.active` CSS class carries the real, authored style.
              // The inline style alongside it is a belt-and-suspenders
              // duplicate of the same two properties, set through React's
              // own per-render commit rather than a class the browser has
              // to resolve — it costs nothing and removes any dependency
              // on cascade recomputation correctly picking up a class that
              // changes after the item's first paint.
              <li
                key={item.href}
                className={isActive ? styles.active : ''}
                style={isActive ? { color: 'var(--ivory)', fontWeight: 600 } : undefined}
              >
                {isHash ? (
                  <a href={item.href} {...linkProps}>{item.label}</a>
                ) : (
                  <Link href={item.href} {...linkProps}>{item.label}</Link>
                )}
              </li>
            )
          })}
        </ul>
      </nav>
      <span className={`${styles.effect} ${styles.filter}`} ref={filterRef} />
    </div>
  )
}
