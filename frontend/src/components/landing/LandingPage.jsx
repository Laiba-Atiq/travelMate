'use client'  //It tells Next.js: Don't render this component only on the server. Send its JavaScript to the browser so it can be interactive needed for interactivity like useState, onClick, useEffect, etc. whereas every React component is downloaded as JavaScript and executed in the browser.

import { useState } from 'react'
import Link from 'next/link'
import { AnimatePresence, motion, useScroll, useTransform } from 'framer-motion'
import { ArrowDown, ChevronDown, ChevronRight, Mail, Menu, Plane, X } from 'lucide-react'
import { exploreCountries, fallbackFaqs, fallbackFeatures, navigation } from '@/lib/constants'
import { Logo } from '@/components/ui/Logo'
import { CountryBelt } from '@/features/destinations/components/CountryBelt'
import { resolveFeatureIcon } from '@/lib/featureIcons'
import { GooeyNav } from '@/components/ui/GooeyNav'

// The desktop row is the gooey pill nav; the mobile dropdown stays a plain
// link list (unchanged from before) rather than reusing GooeyNav there —
// its particle overlay is positioned against its own container's
// bounding box on mount, which a toggled `hidden`→`flex` dropdown panel
// doesn't give a stable size to until it's already open.
function Navbar() {
  const [open, setOpen] = useState(false)
  return (
    <header className="pointer-events-none fixed inset-x-0 top-0 z-30 p-2 sm:p-4">
      <nav className="pointer-events-auto mx-auto flex h-[68px] max-w-[1245px] items-center gap-5 rounded-[15px] border border-white/30 bg-stone-700/25 px-5 shadow-[0_12px_34px_rgba(25,28,25,.16)] backdrop-blur-xl sm:px-6">
        <Logo />

        <div className="hidden flex-1 justify-center sm:flex">
          <GooeyNav items={navigation} />
        </div>

        {open && (
          <div className="absolute left-0 top-[76px] flex w-full flex-col gap-1 rounded-[15px] border border-white/15 bg-stone-800/90 p-4 shadow-xl backdrop-blur-xl sm:hidden">
            {navigation.map(({ label, href }) => (
              <a
                key={label}
                href={href}
                onClick={() => setOpen(false)}
                className="rounded-md px-2 py-2 text-sm font-medium text-white/90 transition hover:bg-white/10 hover:text-white"
              >
                {label}
              </a>
            ))}
          </div>
        )}

        <div className="ml-auto hidden items-center gap-4 sm:flex">
          <Link className="min-w-28 rounded-xl border border-white/15 bg-white/[.04] px-5 py-2.5 text-center text-sm font-medium text-white transition hover:bg-white/15" href="/login">Login</Link>
          <Link className="min-w-30 rounded-xl bg-[#73835D] px-5 py-2.5 text-center text-sm font-medium text-white shadow-[inset_0_1px_rgba(255,255,255,.28)] transition hover:-translate-y-0.5 hover:bg-[#859372]" href="/register">Sign Up</Link>
        </div>

        <button className="ml-auto rounded-lg p-2 text-white transition hover:bg-white/10 sm:hidden" onClick={() => setOpen(!open)} aria-label="Toggle navigation">
          {open ? <X /> : <Menu />}
        </button>
      </nav>
    </header>
  )
}

// WHITE-FLASH FIX: on a fast scroll these sticky, backdrop-blurred cards
// could momentarily show as a flat near-white card instead of their
// blurred, translucent background — a documented Chromium issue where
// `position: sticky` + `backdrop-filter` loses its compositing layer under
// fast scroll and the card's own near-ivory background (rgba(255,253,249))
// shows through unblurred for a frame. `will-change-transform` pins each
// card to its own stable GPU layer instead of letting the browser recycle
// it mid-scroll, and `backface-visibility: hidden` is the other half of
// the standard workaround for this exact bug.
//
// `border-white/70` on a `bg-[#ece3d6]` (beige) section was nearly
// invisible — white-on-beige reads as almost no border at all, which was
// most of why these read as flat next to the saturated hero video and the
// solid-sage destinations band. Fixed with a warm brown-tinted border plus
// a glassy inset top highlight (the same language already used on the auth
// modal's Sign Up button), a soft gradient background instead of a flat
// translucent one, an ambient halo behind the icon, and a gradient index
// numeral instead of a barely-there grey "01". The arrow and a left accent
// bar were tried and then deliberately dropped — everything here is a base
// style, not a hover reveal, so it reads the same whether or not a mouse is
// anywhere near it.
function FeatureCard({ feature, index }) {
  const Icon = resolveFeatureIcon(feature.icon_name)
  return <motion.article
    className="relative sticky grid min-h-52 grid-cols-[48px_1fr] items-center gap-4 overflow-hidden rounded-3xl border border-[rgba(165,111,66,.3)] bg-gradient-to-br from-white/92 via-[rgba(255,253,249,.84)] to-[rgba(240,223,199,.62)] px-6 py-8 shadow-[inset_0_1px_0_rgba(255,255,255,.65),0_18px_50px_rgba(97,76,51,.13)] backdrop-blur-xl transition will-change-transform [backface-visibility:hidden] hover:-translate-y-1.5 hover:border-[rgba(165,111,66,.55)] hover:shadow-[inset_0_1px_0_rgba(255,255,255,.65),0_25px_65px_rgba(97,76,51,.22)] sm:grid-cols-[70px_70px_1fr] sm:gap-6 sm:px-14"
    style={{ top: `${90 + index * 12}px`, zIndex: index + 1 }}
    initial={{ opacity: 0, y: 70 }}
    whileInView={{ opacity: 1, y: 0 }}
    viewport={{ once: true, amount: .35 }}
    transition={{ duration: .65 }}
  >
    <span className="hidden self-start bg-gradient-to-b from-[var(--sage)] to-[var(--brown)] bg-clip-text font-display text-4xl font-semibold leading-none tracking-tight text-transparent sm:block sm:text-5xl">
      0{index + 1}
    </span>

    <div className="relative">
      <div aria-hidden="true" className="absolute -inset-2.5 rounded-full bg-[var(--sage)]/25 blur-md" />
      <div className="relative grid size-12 place-items-center rounded-2xl bg-gradient-to-br from-[var(--sage)] to-[var(--sage-deep)] text-white shadow-[0_6px_16px_rgba(89,105,72,.35)] ring-4 ring-white/70 sm:size-15">
        <Icon size={25} strokeWidth={1.6} />
      </div>
    </div>

    <div>
      <h3 className="font-display text-2xl font-semibold tracking-tight sm:text-3xl">{feature.title}</h3>
      <p className="mt-2 max-w-xl text-xs leading-6 text-[var(--muted)] sm:text-sm">{feature.description}</p>
    </div>
  </motion.article>
}

// The green band stops short of the bottom of the cards on purpose, so the
// belt crosses the boundary into the section below. The cream is the
// section's own background and the sage is an absolute panel over the top
// of it — done this way so the overhang costs the FOLLOWING section
// nothing: it needs no extra top padding and knows nothing about this one.
function DestinationsSection() {
  return <section id="destinations" className="relative overflow-hidden bg-[#ece3d6]">
    <div className="absolute inset-x-0 top-0 h-[calc(100%-180px)] bg-[var(--sage)] sm:h-[calc(100%-220px)]" />
    {/* Decoration, not content — hence aria-hidden and no alt text.
        mix-blend-multiply is what does the blending: the artwork's white
        background multiplies against the sage to become the sage itself,
        leaving only the strokes as a darker green. That is why it sits over
        the green panel rather than the cream strip below it.
        A background-image rather than an <img> on purpose — the file may not
        be saved yet, and a missing background simply draws nothing, whereas
        a missing <img> shows a broken-image icon (its onError fires before
        React hydrates, so a handler would not catch it). */}
    <div
      aria-hidden="true"
      className="pointer-events-none absolute left-[10%] top-8 hidden h-[330px] w-[210px] bg-contain bg-left-top bg-no-repeat opacity-40 mix-blend-multiply lg:block xl:left-[6%] xl:h-[380px] xl:w-[240px]"
      style={{ backgroundImage: 'url(/signpost.png)' }}
    />
    <div className="relative mx-auto max-w-6xl px-8 pb-[70px] pt-24 sm:pb-[90px] sm:pt-28">
      <div className="mb-12 text-center text-[var(--ivory)] sm:mb-14">
        <p className="eyebrow text-[#f0dfc7]">Where next</p>
        <h2 className="font-display text-4xl tracking-tight sm:text-6xl">Explore destinations</h2>
        <p className="mx-auto mt-5 max-w-md text-sm leading-7 text-white/85">A considered collection of places to pause, wander, taste and remember.</p>
        <Link href="/explore" className="mt-7 inline-block text-xs font-bold uppercase tracking-[2.4px] text-[var(--ivory)] underline decoration-[1.5px] underline-offset-[7px] transition hover:text-[#f0dfc7]">All destinations</Link>
      </div>
      <CountryBelt countries={exploreCountries} />
    </div>
  </section>
}

// The FAQ section. An accordion rather than a wall of open text: the
// questions are the point of the section — someone scanning for one of
// them should see all five at once, not scroll past four answers to reach
// the fifth. One open at a time, and the first opens by default so the
// section never reads as an inert list of headings.
function FaqSection({ faqs }) {
  const [openId, setOpenId] = useState(faqs[0]?.id ?? null)

  if (!faqs.length) return null

  return (
    <section id="faq" className="bg-[#ece3d6] px-6 py-24 sm:px-[6vw]">
      <div className="mx-auto max-w-3xl">
        <div className="text-center">
          <p className="eyebrow">A little clarity</p>
          <h2 className="font-display text-4xl tracking-tight sm:text-6xl">
            Frequently asked
            <br />
            questions.
          </h2>
        </div>

        <div className="mt-12 divide-y divide-[#d9cbb4] border-y border-[#d9cbb4]">
          {faqs.map((faq) => {
            const isOpen = faq.id === openId
            return (
              <div key={faq.id}>
                <h3>
                  <button
                    type="button"
                    onClick={() => setOpenId(isOpen ? null : faq.id)}
                    aria-expanded={isOpen}
                    className="flex w-full items-center justify-between gap-6 py-5 text-left transition hover:text-[var(--sage-deep)]"
                  >
                    <span className="font-display text-lg tracking-tight sm:text-xl">{faq.question}</span>
                    <ChevronDown
                      size={19}
                      aria-hidden="true"
                      className={`shrink-0 text-[var(--brown)] transition-transform duration-300 ${isOpen ? 'rotate-180' : ''}`}
                    />
                  </button>
                </h3>

                {/* Height is animated rather than toggled, so the answer
                    unfolds instead of snapping in. `auto` is what lets a
                    long answer size itself; framer-motion resolves it. */}
                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.32, ease: [0.22, 0.61, 0.36, 1] }}
                      className="overflow-hidden"
                    >
                      <p className="max-w-2xl pb-6 pr-10 text-sm leading-7 text-[var(--muted)]">{faq.answer}</p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}

export function LandingPage({ features = fallbackFeatures, faqs = fallbackFaqs }) {
  const { scrollY } = useScroll()
  const textY = useTransform(scrollY, [0, 720], [0, -95])
  const textOpacity = useTransform(scrollY, [0, 530], [1, 0])
  const videoY = useTransform(scrollY, [0, 800], [0, 105])
  return <main id="top"><Navbar />
    <section className="relative grid h-screen min-h-[620px] place-items-center overflow-hidden text-[#fffdf9]"><motion.video className="absolute -inset-x-1/4 -inset-y-[7%] size-[150%] max-w-none object-cover object-[50%_59%] sm:-inset-x-[5%] sm:size-[110%] sm:object-[50%_56%]" style={{ y: videoY }} autoPlay loop muted playsInline preload="auto"><source src="/travelmate-hero.mp4" type="video/mp4" /></motion.video><div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(32,29,23,.51),rgba(31,31,25,.14)_55%,rgba(26,25,20,.22)),linear-gradient(0deg,rgba(25,25,20,.34),transparent_45%)]" /><motion.div className="relative mt-[5vh] w-[90vw] max-w-5xl text-center" style={{ y: textY, opacity: textOpacity }}><motion.p className="mb-4 text-[10px] font-bold uppercase tracking-[2.4px] text-[#f9e9d5]" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: .35 }}>Travel with intention</motion.p><motion.h1 className="font-display text-6xl leading-[.98] tracking-[-.06em] drop-shadow-lg sm:text-8xl lg:text-[8rem]" initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: .55, duration: 1 }}>Plan the Journey<br />of a Lifetime</motion.h1><motion.p className="mx-auto my-7 max-w-lg text-sm leading-7 text-white/90 sm:text-base" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: .9 }}>An AI-powered companion that turns the way you want to feel into a journey made entirely for you.</motion.p></motion.div><a className="absolute bottom-7 flex items-center gap-2 text-[10px] uppercase tracking-[1.4px]" href="#features">Scroll to explore <ArrowDown size={16} /></a></section>
    <section id="features" className="bg-[#ece3d6] px-5 py-24 sm:px-[6vw] sm:py-30"><div className="mx-auto mb-14 flex max-w-6xl flex-col justify-between gap-5 sm:flex-row sm:items-end"><div><p className="eyebrow">Everything in its place</p><h2 className="font-display text-4xl tracking-tight sm:text-6xl">From daydream<br />to departure.</h2></div><p className="max-w-xs text-sm leading-6 text-[var(--muted)]">Made to make travel feel less like logistics and more like possibility.</p></div><div className="mx-auto max-w-5xl pb-16">{features.map((feature, index) => <FeatureCard feature={feature} index={index} key={feature.id} />)}</div></section>
    <DestinationsSection />
    <FaqSection faqs={faqs} />
    {/* <section id="contact" className="relative grid min-h-[620px] place-items-center overflow-hidden bg-[#65755e] px-6 py-24 text-center text-[#fdf8ef]"><video className="absolute inset-0 size-full object-cover object-center" autoPlay loop muted playsInline preload="metadata" aria-hidden="true"><source src="/travelmate-hero.mp4" type="video/mp4" /></video><div className="absolute inset-0 bg-[linear-gradient(115deg,rgba(49,62,43,.82),rgba(61,73,52,.58)_54%,rgba(45,40,31,.7)),linear-gradient(0deg,rgba(37,44,33,.5),transparent_55%)]" /><div className="relative z-10"><p className="eyebrow text-[#f0dfc7]">Let's start somewhere</p><h2 className="font-display text-5xl tracking-tight sm:text-7xl">Every great journey<br />begins with a hello.</h2><p className="mx-auto mt-6 max-w-md text-sm leading-7 text-white/90">We are building a more generous way to explore the world. Questions, ideas, and kind words are always welcome.</p><a href="mailto:laibatiq@gmail.com" className="mx-auto mt-8 flex max-w-sm items-center gap-4 rounded-2xl border border-white/35 bg-stone-950/20 p-4 text-left shadow-xl backdrop-blur-md transition hover:-translate-y-1 hover:bg-white/25"><span className="grid size-10 place-items-center rounded-xl bg-[#ead7ba] text-[var(--brown)]"><Mail size={18} /></span><span><small className="block text-[10px] uppercase tracking-wider text-white/75">Get in touch</small><strong className="block text-sm">Laiba Atiq</strong><em className="block text-xs not-italic text-white/85">laibatiq@gmail.com</em></span><ChevronRight className="ml-auto" size={19} /></a></div></section> */}
    <section id="contact" className="relative grid min-h-[620px] place-items-center overflow-hidden bg-[#96a58a] px-6 py-24 text-center text-[#fdf8ef]"><Plane className="absolute left-[-10%] top-[20%] animate-[fly_24s_linear_infinite] opacity-30" /><Plane className="absolute bottom-[18%] left-[-15%] scale-75 animate-[fly_24s_linear_infinite_-12s] opacity-30" /><div className="relative"><p className="eyebrow text-[#efe0ca]">Let’s start somewhere</p><h2 className="font-display text-5xl tracking-tight sm:text-7xl">Every great journey<br />begins with a hello.</h2><p className="mx-auto mt-6 max-w-md text-sm leading-7 text-white/85">We are building a more generous way to explore the world. Questions, ideas, and kind words are always welcome.</p><a href="mailto:laibatiq@gmail.com" className="mx-auto mt-8 flex max-w-sm items-center gap-4 rounded-2xl border border-white/30 bg-white/15 p-4 text-left backdrop-blur transition hover:-translate-y-1 hover:bg-white/25"><span className="grid size-10 place-items-center rounded-xl bg-[#ead7ba] text-[var(--brown)]"><Mail size={18} /></span><span><small className="block text-[10px] uppercase tracking-wider text-white/70">Get in touch</small><strong className="block text-sm">Laiba Atiq</strong><em className="block text-xs not-italic text-white/80">laibatiq@gmail.com</em></span><ChevronRight className="ml-auto" size={19} /></a></div></section>    <footer className="flex flex-col gap-4 bg-[#f1e7da] px-7 py-7 text-xs text-[var(--muted)] sm:flex-row sm:items-center sm:justify-between sm:px-16"><Logo dark /><span>© {new Date().getFullYear()} TravelMate. Made for meaningful miles.</span><a className="font-semibold text-[#765239]" href="#top">Back to top ↑</a></footer>
  </main>
}
