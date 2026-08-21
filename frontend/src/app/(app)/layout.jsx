'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/context/AuthContext'
import { AppHeader } from '@/components/layout/AppHeader'

// The signed-in shell: everything in the (app) route group sits behind it.
// Explore is deliberately NOT in this group — browsing needs no login, so it
// keeps its own layout and only borrows AppHeader.
//
// The guard runs on the client because the session is a localStorage token,
// which the server cannot see. `ready` is what makes that safe: without it
// the first render always looks signed-out and would bounce a signed-in user
// to /login on every refresh.
export default function AppLayout({ children }) {
  const { session, ready } = useAuth()
  const router = useRouter()

  useEffect(() => {
    if (ready && !session) router.replace('/login')
  }, [ready, session, router])

  if (!ready || !session) {
    return (
      <div className="grid min-h-screen place-items-center bg-[#f5efe4]">
        <p className="text-sm text-[var(--muted)]">{ready ? 'Redirecting to sign in…' : 'Loading…'}</p>
      </div>
    )
  }

  return (
    // pt-20/24 matches AppHeader's own footprint now that it's `fixed`
    // (8/16px outer padding + 64px pill) — without it every page's content
    // would start hidden underneath the floating bar. The empty dashboard
    // cancels this back out on its own root, deliberately, so its photo
    // still spans the full viewport under the bar rather than starting
    // below it.
    <div className="min-h-screen bg-[#f5efe4] pt-20 sm:pt-24">
      <AppHeader />
      {children}
    </div>
  )
}
