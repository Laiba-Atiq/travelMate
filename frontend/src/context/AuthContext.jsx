'use client'

import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { decodeExpiry, refreshAccessToken } from '@/lib/authFetch'

const AuthContext = createContext(null)
const storageKey = 'travelmate_session'

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  // The session lives in localStorage, which cannot be read until after the
  // first client render. Without this flag a route guard cannot tell "not
  // signed in" from "not read yet", and would bounce a signed-in user
  // straight back to /login on every refresh.
  const [ready, setReady] = useState(false)
  const refreshTimer = useRef(null)

  useEffect(() => {
    const saved = window.localStorage.getItem(storageKey)
    if (saved) setSession(JSON.parse(saved))
    setReady(true)
  }, [])

  // authFetch (lib/authFetch.js) writes a renewed accessToken straight to
  // localStorage from outside React — it has no component to hold state
  // in — and announces it with this event, so the copy of the session held
  // HERE for rendering (whose name shows in the header, whether the nav
  // treats you as signed in) doesn't go stale the moment that happens.
  useEffect(() => {
    const sync = (event) => setSession(event.detail)
    window.addEventListener('travelmate:session', sync)
    return () => window.removeEventListener('travelmate:session', sync)
  }, [])

  // Renews the access token about a minute before it actually expires, so
  // a signed-in user active on the site should never hit the 401-then-
  // retry path in authFetch at all — that path is the safety net (a laptop
  // closed mid-session, a tab left open overnight), not the normal way
  // tokens get renewed. A failure here is swallowed on purpose: if the
  // refresh token really has gone bad, the next actual request will hit
  // authFetch's reactive 401 path and force a proper logout there — this
  // timer is a smoothing optimisation, not the thing responsible for
  // catching a genuinely dead session.
  useEffect(() => {
    if (refreshTimer.current) {
      clearTimeout(refreshTimer.current)
      refreshTimer.current = null
    }
    if (!session?.accessToken) return

    const expiresAt = decodeExpiry(session.accessToken)
    if (!expiresAt) return

    const delay = Math.max(expiresAt - Date.now() - 60_000, 5_000)
    refreshTimer.current = setTimeout(() => {
      refreshAccessToken().catch(() => {})
    }, delay)

    return () => {
      if (refreshTimer.current) clearTimeout(refreshTimer.current)
    }
  }, [session?.accessToken])

  const saveSession = (nextSession) => {
    window.localStorage.setItem(storageKey, JSON.stringify(nextSession))
    setSession(nextSession)
  }

  const clearSession = () => {
    window.localStorage.removeItem(storageKey)
    setSession(null)
  }

  return <AuthContext.Provider value={{ session, ready, saveSession, clearSession }}>{children}</AuthContext.Provider>
}

export const useAuth = () => useContext(AuthContext)
