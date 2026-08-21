import { authFetch } from '@/lib/authFetch'

const baseUrl = process.env.NEXT_PUBLIC_AUTH_API_URL || 'http://localhost:5001'

async function request(path, body) {
  const response = await fetch(`${baseUrl}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const payload = await response.json().catch(() => ({}))
  if (!response.ok || payload.success === false) throw new Error(payload.message || 'Something went wrong. Please try again.')
  return payload
}

export const authApi = {
  register: (details) => request('/register', details),
  verifyEmail: (email, otpCode) => request('/verify-email', { email, otp_code: otpCode }),
  // Recovery for an account created but never verified — the code never
  // arrived, or was lost. Without it those accounts are stranded: registering
  // again returns "email already exists", and /verify-email consumes a code
  // rather than issuing one.
  resendVerification: (email) => request('/resend-verification', { email }),
  login: (email, password) => request('/login', { email, password }),
  // Always resolves with the same generic message whether or not the account
  // exists — the backend does that deliberately so the endpoint can't be used
  // to discover which emails are registered. The UI must not imply otherwise.
  forgotPassword: (email) => request('/forgot-password', { email }),
  resetPassword: (email, otpCode, newPassword) =>
    request('/reset-password', { email, otp_code: otpCode, newPassword }),

  // The two authenticated profile calls. These go through authFetch rather
  // than `request` above: it attaches the access token and silently renews
  // it on a 401, so a profile open in a tab past the 15-minute token life
  // still saves instead of failing.
  profile: () => authFetch(`${baseUrl}/profile`),
  // Send only what changed — every field on the backend is optional, and an
  // empty string on one of the nullable ones means "clear it".
  updateProfile: (data) => authFetch(`${baseUrl}/profile`, { method: 'PATCH', body: JSON.stringify(data) }),

  // Revokes the refresh token server-side. Needs the access token, so it
  // can't go through `request` above, which sends no Authorization header.
  //
  // Never throws: signing out must clear this device even when the network
  // is down or the token has already expired. A failure here leaves a stale
  // refresh token on the server until it expires, which is the situation
  // that existed for every sign-out before this — bad, but not a reason to
  // trap someone in a session they asked to leave.
  logout: async (accessToken) => {
    if (!accessToken) return
    try {
      await fetch(`${baseUrl}/logout`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
      })
    } catch {
      // Intentionally swallowed — see above.
    }
  },
}
