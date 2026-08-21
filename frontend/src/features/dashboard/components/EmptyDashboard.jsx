'use client'

import Link from 'next/link'
import { motion } from 'framer-motion'
import { ChevronRight } from 'lucide-react'
import { Logo } from '@/components/ui/Logo'

// The two ways in for someone with nothing planned yet.
//
// Icons are the PNGs dropped into public/icons — used as-is rather than a
// lucide substitute, per instruction. Native sizes differ (64/64px) so each
// is rendered at a fixed display size inside a matching badge, keeping the
// row visually even regardless of source.
const actions = [
  { href: '/plan-a-trip', icon: '/icons/icons8-trip-64.png', title: 'Plan a Trip', description: 'Build a personalised itinerary.' },
  { href: '/explore', icon: '/icons/icons8-location-64.png', title: 'Explore Destinations', description: 'Discover places worth building a trip around.' },
]

// Framer-motion note (see CLAUDE.md): only DECLARATIVE initial/animate props
// are used here — imperative useAnimation() controls are the thing that
// silently no-ops under React 19.2 + framer-motion 11.15, which is why the
// country belt on the landing page had to be rebuilt without them.
export function EmptyDashboard({ firstName }) {
  return (
    // -mt-20/24 cancels the top padding (app)/layout.jsx now carries for
    // every OTHER page, now that AppHeader is `fixed` rather than in the
    // page flow. This is the one screen that wants the opposite of that
    // padding: the photo genuinely starting at the very top of the
    // viewport, with the glass bar floating directly over it rather than
    // sitting in a padded gap above it.
    <div id="top" className="-mt-20 sm:-mt-24">
      <section className="relative flex min-h-screen flex-col overflow-hidden px-5 sm:px-8">
        {/* bg3.png is already half sage sky, half warm beige fog — the exact
            two-tone the landing page is built on — so it carries the
            palette on its own with no colour overlay needed. A slow ambient
            zoom (reusing the dashboard-bg-zoom keyframe already defined in
            globals.css) keeps an otherwise-static empty screen feeling
            alive rather than like a dead end. */}
        <div
  aria-hidden="true"
  className="absolute inset-0 bg-[url('/bg3.png')] bg-cover bg-center opacity-500 [animation:dashboard-bg-zoom_32s_ease-in-out_infinite_alternate]"
/>
        {/* Just enough of a top-down hush to keep the translucent AppHeader
            legible over the photo's brightest sky — the header itself is
            untouched. Not a content scrim; the three options and the copy
            below rely on their own soft glow, not a darkened panel. */}
        <div aria-hidden="true" className="absolute inset-x-0 top-0 h-40 bg-gradient-to-b from-black/22 to-transparent" />

        {/* Same two-part split as the populated dashboard's own hero now
            uses: this text block gets `flex-1` (claims the space above
            whatever comes after it) and centres ITSELF inside that space
            with `pt-24` (bumped from pt-16 for more air under the fixed
            navbar), rather than the whole hero — text AND the three tiles
            — being centred as one tight block, which is what read as
            rushed: everything bunched into a small span in the middle of a
            full-viewport photo. The eyebrow stays the same static "Your
            travel journal" the populated dashboard uses; the name comes
            back on the heading instead, the way the populated dashboard's
            own hero puts its name on the heading rather than the eyebrow
            too. */}
        <div className="relative z-10 mx-auto flex w-full max-w-2xl flex-1 flex-col items-center justify-center pt-32 text-center">
          <motion.p
            className="text-[10px] font-bold uppercase tracking-[2.8px] text-[var(--sage-deep)] [text-shadow:0_1px_14px_rgba(255,253,249,.9)]"
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
          >
            Your travel journal
          </motion.p>

          <motion.h1
            className="mt-3 font-display text-3xl tracking-tight text-[var(--ink)] [text-shadow:0_2px_20px_rgba(255,253,249,.85)] sm:text-4xl"
            initial={{ opacity: 0, y: 22 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.1 }}
          >
            Where do you want to go next, {firstName || 'traveller'}?
          </motion.h1>

          {/* Sage-deep + a cream glow — the eyebrow's own treatment,
              not the white-on-dark-shadow one tried before. That version
              was legible in my own testing but apparently still wasn't
              landing reliably; this combination is the one already proven
              visible across every other line on this page (eyebrow, h1,
              and its twin on the populated dashboard), so it's a safer bet
              than a third new color. Kept at a normal sentence size rather
              than literally copying the eyebrow's 10px/uppercase/tracked
              treatment — that reads fine for a three-word label, not for a
              full clause this long. */}
          <motion.p
            className="mx-auto mt-4 max-w-lg text-sm font-semibold leading-7 text-[var(--ivory)] [text-shadow:0_1px_3px_rgba(0,0,0,.95),0_2px_18px_rgba(0,0,0,.9)] sm:text-base"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.2 }}
          >
           Start with a destination, or a new itinerary
          </motion.p>
        </div>

        {/* The three tiles are now their own block, pinned toward the
            bottom of the photo (bg3's own bright fog) rather than stacked
            directly under the subtitle — real air between the two groups
            instead of one crowded stack, and a bit more room between the
            tiles themselves (gap-14/gap-10, up from gap-12/gap-8).

            This block has no flex-grow — it takes exactly its own natural
            height and sits flush against the very bottom of the section
            (nothing follows it, and the text block above soaks up ALL
            other space via flex-1). Cutting pt (tried first) turned out to
            be a no-op for the icons specifically: shortening the block from
            the TOP shifts the whole block down by the same amount it
            removes from the icon's own offset-from-the-top, so the two
            cancel exactly and the icon's absolute position never moves —
            confirmed by measuring before/after, not just assumed. pb is the
            lever that actually works, because nothing sits below it to
            cancel the shift: cutting it moves the block's required height
            down without giving anything back above the icon. */}
        <div className="relative z-10 mx-auto w-full max-w-5xl pb-8 pt-2 sm:pb-12">
          {/* Deliberately NOT a card grid — no shared border, fill or panel
              behind the three of them. Each is just a soft glass badge and a
              label floating on the photo, so the mountain fog stays visible
              in the gaps between them, the way the landing page never
              boxes its own photography either. */}
          <div className="grid w-full grid-cols-1 gap-14 sm:grid-cols-3 sm:gap-10">
            {actions.map(({ href, icon, title, description }, index) => (
              <motion.div
                key={href}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.55, delay: 0.35 + index * 0.12 }}
              >
                <Link href={href} className="group flex flex-col items-center">
                  <span className="relative mb-5 grid size-24 place-items-center">
                    {/* A round disc, not a rectangular box — but a genuinely
                        opaque beige/ivory fill with a real border this time,
                        not a near-transparent tint. The earlier bg-white/35
                        version let the bright fog in bg3.png show straight
                        through it, so on the two tiles that land over that
                        brightest part of the photo the icon nearly vanished
                        into the background it was meant to sit on top of. */}
                    <span aria-hidden="true" className="absolute inset-0 rounded-full border-2 border-[#dcc9a8] bg-[var(--ivory)]/95 shadow-[0_18px_44px_rgba(45,38,26,.28)] transition duration-500 group-hover:scale-110 group-hover:border-[var(--sage-soft)]" />
                    <img src={icon} alt="" aria-hidden="true" className="relative size-9 object-contain transition duration-500 group-hover:scale-110" />
                  </span>

                  <h3 className="text-center font-display text-xl font-semibold tracking-tight text-[var(--ink)] [text-shadow:0_1px_3px_rgba(255,253,249,.95),0_2px_18px_rgba(255,253,249,.85)]">
                    {title}
                  </h3>
                  {/* items-center on the Link (above) only centers this
                      whole block as a column — it doesn't center wrapped
                      TEXT inside it. At max-w-[24ch] these descriptions
                      wrap to 2-3 lines, and without text-center each line
                      sat flush-left inside its own box instead of
                      centering individually. */}
                  <p className="mt-1.5 max-w-[24ch] text-center text-sm font-semibold leading-5 text-[var(--ink)] [text-shadow:0_1px_3px_rgba(255,253,249,.95),0_2px_16px_rgba(255,253,249,.9)]">
                    {description}
                  </p>

                  <span className="mt-3 flex items-center gap-1 text-xs font-semibold text-[var(--sage-deep)] opacity-0 transition duration-300 group-hover:translate-x-1 group-hover:opacity-100">
                    Open <ChevronRight size={14} />
                  </span>
                </Link>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Same footer language as the landing page — Logo, a line of
          copyright, back to top — so the app shell doesn't read as a
          different product once you're signed in. */}
      <footer className="flex flex-col gap-4 bg-[#f1e7da] px-7 py-7 text-xs text-[var(--muted)] sm:flex-row sm:items-center sm:justify-between sm:px-16">
        <Logo dark />
        <span>© {new Date().getFullYear()} TravelMate. Made for meaningful miles.</span>
        <a className="font-semibold text-[#765239]" href="#top">Back to top ↑</a>
      </footer>
    </div>
  )
}
