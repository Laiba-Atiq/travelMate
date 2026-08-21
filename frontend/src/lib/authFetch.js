// CLIENT ONLY — reads localStorage and the window object, so this must
// never be imported from a server component (mirrors the "SERVER ONLY"
// convention in lib/coverPhoto.js, just the opposite direction).
//
// A fetch wrapper for any authenticated backend call, shared across every
// service's api module. Written generically, so any authenticated request
// goes through it rather than re-deriving the token handling.
//
// WHY THIS EXISTS: the access token Auth Service issues lives only 15
// minutes — deliberately short, so a leaked token can't be replayed for
// long (see ACCESS_TOKEN_EXPIRY in auth-service/.env). That part is normal;
// real sites do the same. What makes it invisible on a real site is that
// nothing there is left to chance: a 401 is treated as "the access token
// expired", not "the session ended", and gets silently traded for a new
// one using the refresh token (7 days, REFRESH_TOKEN_EXPIRY) before the
// caller ever sees a failure. Only once the refresh token itself is
// rejected does this force a real logout.
const storageKey = 'travelmate_session'
const authBaseUrl = process.env.NEXT_PUBLIC_AUTH_API_URL || 'http://localhost:5001'

function readSession() {
  const raw = window.localStorage.getItem(storageKey)
  return raw ? JSON.parse(raw) : null
}

function writeSession(session) {
  window.localStorage.setItem(storageKey, JSON.stringify(session))
  // AuthContext keeps its own React copy of the session for rendering
  // (whose name shows in the header, whether the nav treats you as signed
  // in). That copy is useState, so it has no way to notice a plain
  // localStorage.setItem happening out here — this event is how it finds
  // out an accessToken changed under it.
  window.dispatchEvent(new CustomEvent('travelmate:session', { detail: session }))
}

// Not a trust operation — the signature isn't verified, this just reads a
// claim out of OUR OWN already-issued token to know when to renew it, the
// same way a client would read any other field it already trusts.
export function decodeExpiry(token) {
  try {
    const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')))
    return payload.exp ? payload.exp * 1000 : null // exp is seconds since epoch; callers want ms
  } catch {
    return null
  }
}

// Concurrent 401s (a screen firing a couple of requests close together)
// must not each trigger their own refresh call — everyone waiting on the
// SAME in-flight refresh instead of a stampede of duplicate requests to
// Auth Service the moment a token turns over. Exported so AuthContext can
// also call this PROACTIVELY, on a timer, before a token ever expires —
// the 401-triggered path below exists as the safety net for that, not as
// the primary mechanism.
let refreshPromise = null

export async function refreshAccessToken() {
  const session = readSession()
  if (!session?.refreshToken) throw new Error('No refresh token available.')

  if (!refreshPromise) {
    refreshPromise = fetch(`${authBaseUrl}/refresh-token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: session.refreshToken }),
    })
      .then((res) => res.json().catch(() => ({})).then((payload) => ({ res, payload })))
      .then(({ res, payload }) => {
        if (!res.ok || payload.success === false) throw new Error(payload.message || 'Could not refresh session.')
        // /refresh-token does not rotate the refresh token itself — only
        // accessToken comes back, so everything else in the stored session
        // (refreshToken, user) carries over untouched.
        const updated = { ...session, accessToken: payload.data.accessToken }
        writeSession(updated)
        return updated
      })
      .finally(() => { refreshPromise = null })
  }

  return refreshPromise
}

// Reached only when the REFRESH token itself is rejected — expired past
// its 7 days, or invalidated by logging in elsewhere (a login overwrites
// it; single active session per user, by design). A hard navigation, not a
// router push: it guarantees every bit of React state still holding the
// dead session gets torn down, not just the URL — the same fix the login
// flow itself needed earlier, for the same reason.
function forceLogout() {
  window.localStorage.removeItem(storageKey)
  window.dispatchEvent(new CustomEvent('travelmate:session', { detail: null }))
  window.location.assign('/login')
}

// The general-purpose authenticated fetch. `url` is the full request URL —
// each service's api module owns composing its own baseUrl, this just
// attaches the token and handles renewal. Returns `payload.data` on
// success and throws an Error carrying `.status` on failure, same contract
// every api module already expects.
export async function authFetch(url, options = {}, isRetry = false) {
  const session = readSession()
  const response = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(session?.accessToken ? { Authorization: `Bearer ${session.accessToken}` } : {}),
      ...options.headers,
    },
  })

  if (response.status === 401 && session?.refreshToken && !isRetry) {
    try {
      await refreshAccessToken()
    } catch {
      forceLogout()
      throw new Error('Your session has expired. Please sign in again.')
    }
    // Retried exactly once, with the fresh token. If THIS also 401s, that
    // is not treated as "try again" — something else is wrong (e.g. a
    // JWT_SECRET mismatch making every token invalid regardless of age),
    // and looping refresh attempts against that would never resolve.
    return authFetch(url, options, true)
  }

  const payload = await response.json().catch(() => ({}))
  if (!response.ok || payload.success === false) {
    const err = new Error(payload.message || 'Something went wrong. Please try again.')
    err.status = response.status
    throw err
  }
  return payload.data
}
