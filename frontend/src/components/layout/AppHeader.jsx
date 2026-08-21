'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { ChevronDown, LogOut, User } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { authApi } from '@/features/auth/api/authApi'
import { GooeyNav } from '@/components/ui/GooeyNav'

// The sections from the plan. Labels, not icons: "Plan a Trip" and
// "Explore" are not sections anyone can identify from a glyph, and an
// icon-only bar would need hover tooltips that do not exist on touch.
const sections = [
  { label: 'Dashboard', href: '/dashboard' },
  { label: 'Plan a Trip', href: '/plan-a-trip' },
  { label: 'Explore', href: '/explore' },
]

// Shared by the signed-in shell AND by Explore, which stays public. Explore
// is reachable either way, so it must not look like a different app
// depending on whether you happen to be signed in.
//
// Same floating dark-glass pill as the landing page's navbar — and now,
// like the landing page's, genuinely `fixed`. An earlier version used
// `sticky` instead specifically to dodge the consequence of `fixed`: taking
// the header out of the page flow means whatever renders below it has to
// carry its own top padding, or the fixed bar just sits on top of it rather
// than pushing it down. But `sticky` still reserves its own row — the photo
// on Dashboard's empty state started BELOW that row rather than extending
// underneath it, which is what read as a separate pale belt rather than the
// glass pill floating directly over the photo. `fixed` is the only way to
// get the real thing. The two layouts that render this ((app)/layout.jsx,
// explore/layout.jsx) now add the matching top padding everything else
// needs; the empty dashboard cancels it back out deliberately, so its photo
// still spans the full viewport under the bar.
export function AppHeader() {
  const { session, clearSession } = useAuth()
  const pathname = usePathname()
  const router = useRouter()
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef(null)

  useEffect(() => {
    if (!menuOpen) return
    const dismiss = (event) => { if (!menuRef.current?.contains(event.target)) setMenuOpen(false) }
    document.addEventListener('mousedown', dismiss)
    return () => document.removeEventListener('mousedown', dismiss)
  }, [menuOpen])

  const user = session?.user
  const initials = user ? `${user.first_name?.[0] || ''}${user.last_name?.[0] || ''}`.toUpperCase() : ''

  // Clearing localStorage alone was NOT signing out. The refresh token stayed
  // valid on the server until it expired, so anyone holding a copy — a shared
  // machine, a browser backup, an extension — could keep minting access
  // tokens for someone who had already signed out. POST /logout exists and
  // nulls refresh_token_hash; it simply was never called.
  //
  // Deliberately not awaited. The local session is cleared regardless, so a
  // slow or failed request can't leave someone stuck signed in on the device
  // in front of them. authApi.logout swallows its own errors for the same
  // reason.
  const signOut = () => {
    authApi.logout(session?.accessToken)
    clearSession()
    setMenuOpen(false)
    router.replace('/')
  }

  return (
    <header className="fixed inset-x-0 top-0 z-30 p-2 sm:p-4">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-4 rounded-[15px] border border-white/30 bg-stone-700/25 px-5 shadow-[0_12px_34px_rgba(25,28,25,.16)] backdrop-blur-xl sm:px-6">
        <Link href={session ? '/dashboard' : '/'} className="inline-flex shrink-0 items-center gap-2.5 text-lg font-semibold tracking-tight text-white">
          <img src="/logo.png" alt="" width={34} height={34} className="h-[34px] w-auto shrink-0 rounded-full object-contain" />
          <span className="hidden sm:inline">TravelMate</span>
        </Link>

        {/* Signed out, the only section that exists is Explore, so showing
            them all would be advertising dead links. Gooey pill nav —
            desktop only; its particle overlay is absolutely positioned
            against this container's own bounding box, which breaks inside
            the mobile row's horizontally-scrolling strip below, so that
            one stays a plain link list. */}
        <div className="mx-auto hidden md:block">
          <GooeyNav
            items={session ? sections : sections.filter((s) => s.href === '/explore')}
            activeHref={pathname}
          />
        </div>

        <div className="ml-auto flex items-center gap-2 md:ml-0">
          {session ? (
            <div className="relative" ref={menuRef}>
              <button
                type="button"
                onClick={() => setMenuOpen((open) => !open)}
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                className="flex items-center gap-1.5 rounded-full py-1 pl-1 pr-2 transition hover:bg-white/10"
              >
                <span className="grid size-8 place-items-center rounded-full bg-[var(--sage)] text-xs font-semibold text-[var(--ivory)]">
                  {initials || <User size={15} />}
                </span>
                <ChevronDown size={15} className={`text-white/70 transition ${menuOpen ? 'rotate-180' : ''}`} />
              </button>

              {/* Kept light/opaque on purpose, unlike the bar itself — this
                  is a popover of dense text (name, email, menu items), and
                  a glass panel would fight its own legibility. */}
              {menuOpen && (
                <div role="menu" className="absolute right-0 top-12 w-56 overflow-hidden rounded-xl border border-[#e2d6c2] bg-[var(--ivory)] py-1 shadow-[0_16px_40px_rgba(25,22,18,.28)]">
                  <div className="border-b border-[#efe6d7] px-4 py-3">
                    <p className="truncate text-sm font-semibold">{[user?.first_name, user?.last_name].filter(Boolean).join(' ')}</p>
                    <p className="truncate text-xs text-[var(--muted)]">{user?.email}</p>
                  </div>
                  <Link href="/profile" role="menuitem" onClick={() => setMenuOpen(false)} className="flex items-center gap-2.5 px-4 py-2.5 text-sm transition hover:bg-[#f5efe4]">
                    <User size={15} /> Profile
                  </Link>
                  <button type="button" role="menuitem" onClick={signOut} className="flex w-full items-center gap-2.5 px-4 py-2.5 text-left text-sm text-[#9a4b3d] transition hover:bg-[#f5efe4]">
                    <LogOut size={15} /> Sign out
                  </button>
                </div>
              )}
            </div>
          ) : (
            <>
              <Link className="min-w-28 rounded-xl border border-white/15 bg-white/[.04] px-5 py-2.5 text-center text-sm font-medium text-white transition hover:bg-white/15" href="/login">Login</Link>
              <Link className="min-w-30 rounded-xl bg-[#73835D] px-5 py-2.5 text-center text-sm font-medium text-white shadow-[inset_0_1px_rgba(255,255,255,.28)] transition hover:-translate-y-0.5 hover:bg-[#859372]" href="/register">Sign Up</Link>
            </>
          )}
        </div>
      </div>

      {/* Below md the section links move to their own row rather than into a
          hamburger — three items fit, and a menu you have to open hides the
          app's whole structure behind a tap. Its own small glass strip, same
          treatment as the bar above, rather than a seam glued to its
          underside — the bar above no longer has a flat bottom edge to glue
          it to now that both float independently. */}
      {session && (
        <nav className="mx-auto mt-2 flex max-w-6xl items-center gap-5 overflow-x-auto rounded-[12px] border border-white/25 bg-stone-700/25 px-5 py-2 backdrop-blur-xl md:hidden">
          {sections.map(({ label, href }) => {
            const active = pathname === href || pathname.startsWith(`${href}/`)
            return (
              <Link key={href} href={href} className={`whitespace-nowrap py-1 text-sm transition ${active ? 'font-semibold text-white' : 'text-white/75'}`}>
                {label}
              </Link>
            )
          })}
        </nav>
      )}
    </header>
  )
}
