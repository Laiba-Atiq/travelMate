'use client'

import { useState } from 'react'
import Image from 'next/image'

// The single place a photo is framed — destinations AND, since trips don't
// own a cover column of their own, trip cards too (see tripService's
// attachCoverPhotos, which resolves a path from the destinations catalog at
// read time). Everything is 3:2 — cards sit 3 or 4 to a row, and 3:2 is
// both the shape that reads best at that width and the ratio the source
// photos already come in.
//
// `cover` can arrive two ways: pre-verified (Explore's server components
// call lib/coverPhoto.js's fs check before ever handing this a path, so
// `cover` is already null for anything unsaved) or unverified (the
// Dashboard fetches trips client-side, where node:fs isn't available to
// check first, and a trip's resolved path may point at a destination photo
// that hasn't been saved yet either). `onError` is what makes the second
// case safe: this component defends itself and falls back to the same
// placeholder rather than assuming its caller already checked.
//
// The placeholder is a real photo now, not a gradient-and-icon card: a
// substitute image dropped into public/destinations covers any
// destination that isn't seeded yet (a real catalog destination missing
// its photo file, or — same visual result — a trip whose destination or
// country isn't in the catalog at all, e.g. someone typed somewhere
// TravelMate doesn't curate). It's never swapped for some OTHER, unrelated
// destination's real photo standing in as a decoy — the backend
// deliberately stopped doing that (tripService.attachCoverPhotos matches
// by exact destination name only now, no country-level fallback) — so the
// only two states here are "the real photo" and "the shared substitute,"
// never a real photo of somewhere else. A small label on top of the
// substitute is what actually communicates that distinction to whoever's
// looking, rather than leaving it ambiguous whether an unfamiliar-looking
// photo is the real place. The gradient-and-text version still applies for
// the rare case the substitute image itself fails to load, since that has
// to degrade to *something*.
const SUBSTITUTE_COVER = '/destinations/substitute.png'

export function CoverFrame({ cover, alt, sizes = '(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw', priority = false, ratio = 'aspect-[3/2]', className = '' }) {
  const [broken, setBroken] = useState(false)
  const [substituteBroken, setSubstituteBroken] = useState(false)
  const showPlaceholder = !cover || broken

  return (
    <div className={`relative overflow-hidden bg-[#e7ddcc] ${ratio} ${className}`}>
      {showPlaceholder && substituteBroken ? (
        <div className="absolute inset-0 grid place-items-center bg-[linear-gradient(135deg,#e7ddcc,#d9cdb6_60%,#cdbfa6)]">
          <span className="text-[10px] font-semibold uppercase tracking-[1.6px] text-[#a8977c]">Photo coming soon</span>
        </div>
      ) : (
        <>
          <Image
            src={showPlaceholder ? SUBSTITUTE_COVER : cover}
            alt={alt}
            fill
            sizes={sizes}
            priority={priority}
            onError={() => (showPlaceholder ? setSubstituteBroken(true) : setBroken(true))}
            className="object-cover transition duration-700 group-hover:scale-[1.04]"
          />
          {showPlaceholder && (
            <span className="absolute left-2 top-2 rounded-full bg-black/55 px-2.5 py-1 text-[9px] font-semibold uppercase tracking-[1px] text-white backdrop-blur-sm">
              Destination image coming soon
            </span>
          )}
        </>
      )}
    </div>
  )
}
