'use client'

// The signed-in user's own account screen. Deliberately narrow: who you are,
// and the two security actions that act on this account. No stats suite —
// the Dashboard already answers "what trips do I have", and duplicating it
// here would be a second place to keep in step for no gain.
//
// Three things are deliberately ABSENT, each because doing it properly is a
// flow of its own rather than a field on this page:
//   email     — changing it needs re-verification, and users.email is UNIQUE,
//               so it needs a collision path too.
//   password  — not editable inline; it goes through the emailed-code flow
//               below, which is the same one /forgot-password uses.
//   deletion  — trips reference users with ON DELETE RESTRICT, so there is a
//               real decision to make about what happens to a person's trips
//               before an account can go anywhere.
//
// No `export const metadata` here, matching the other 'use client' pages:
// Next only allows that export from a Server Component.

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { AtSign, Check, Globe, KeyRound, Loader2, LogOut, Phone, ShieldCheck, User } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { authApi } from '@/features/auth/api/authApi'

const EDITABLE = ['first_name', 'middle_name', 'last_name', 'phone_number', 'nationality']

const formatDate = (value) =>
  value ? new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : null

const fullName = (p) => [p?.first_name, p?.middle_name, p?.last_name].filter(Boolean).join(' ')

export default function ProfilePage() {
  const { session, saveSession, clearSession } = useAuth()
  const router = useRouter()

  const [profile, setProfile] = useState(null)
  const [failure, setFailure] = useState('')
  const [editing, setEditing] = useState(false)
  const [form, setForm] = useState({})
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    if (!session) return
    let live = true
    authApi
      .profile()
      .then((data) => live && setProfile(data))
      .catch((err) => live && setFailure(err.message || 'Could not load your profile.'))
    return () => { live = false }
  }, [session])

  function startEditing() {
    setForm(Object.fromEntries(EDITABLE.map((k) => [k, profile?.[k] ?? ''])))
    setSaveError('')
    setSaved(false)
    setEditing(true)
  }

  async function save(event) {
    event.preventDefault()
    setSaving(true)
    setSaveError('')
    try {
      // Only what actually changed. The backend treats an absent key as "leave
      // alone" and an empty string on a nullable field as "clear it", so
      // sending the untouched fields back would be noise at best.
      const patch = {}
      for (const key of EDITABLE) {
        const next = (form[key] ?? '').trim()
        const current = profile?.[key] ?? ''
        if (next !== current) patch[key] = next
      }
      if (Object.keys(patch).length === 0) {
        setEditing(false)
        return
      }

      const updated = await authApi.updateProfile(patch)
      setProfile(updated)
      setEditing(false)
      setSaved(true)

      // The header renders the name out of the stored session, not out of
      // this page's state — without this it would keep showing the old name
      // and initials until the next sign-in.
      if (session?.user) {
        saveSession({
          ...session,
          user: {
            ...session.user,
            first_name: updated.first_name,
            middle_name: updated.middle_name,
            last_name: updated.last_name,
          },
        })
      }
    } catch (err) {
      setSaveError(err.message || 'Could not save your changes.')
    } finally {
      setSaving(false)
    }
  }

  function signOut() {
    authApi.logout(session?.accessToken)
    clearSession()
    router.replace('/')
  }

  if (failure) {
    return (
      <main className="mx-auto max-w-2xl px-5 py-20 sm:px-8">
        <div className="rounded-2xl border border-[#e3cfc0] bg-[#faf1e6] px-6 py-8 text-center">
          <h1 className="font-display text-xl tracking-tight">We couldn't load your profile</h1>
          <p className="mt-2 text-xs leading-6 text-[var(--muted)]">{failure}</p>
          <p className="mt-3 text-[11px] leading-5 text-[#a3927a]">Auth Service should be running on port 5001.</p>
        </div>
      </main>
    )
  }

  if (!profile) {
    return (
      <main className="mx-auto max-w-2xl animate-pulse px-5 py-16 sm:px-8">
        <div className="h-3 w-24 rounded-full bg-[#e7ddcc]" />
        <div className="mt-4 h-10 w-56 rounded-xl bg-[#e7ddcc]" />
        <div className="mt-10 h-56 rounded-3xl bg-[#e7ddcc]" />
      </main>
    )
  }

  return (
    <main className="mx-auto max-w-2xl px-5 pb-24 pt-12 sm:px-8">
      <p className="eyebrow">Your account</p>
      <h1 className="font-display text-4xl tracking-tight sm:text-5xl">{fullName(profile) || 'Your profile'}</h1>
      <p className="mt-3 text-sm text-[var(--muted)]">
        Member since {formatDate(profile.created_at) || 'recently'}.
      </p>

      {/* ---- Details ---- */}
      <section className="mt-10 rounded-3xl border border-[#e0d4c0] bg-[var(--ivory)] p-6 shadow-[0_14px_36px_rgba(97,76,51,.1)] sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-2xl tracking-tight">Details</h2>
          {!editing && (
            <button
              type="button"
              onClick={startEditing}
              className="rounded-full border-2 border-[#e0d4c0] px-4 py-1.5 text-xs font-semibold text-[#7b6047] transition hover:border-[var(--sage-soft)] hover:text-[var(--sage-deep)]"
            >
              Edit details
            </button>
          )}
        </div>

        {saved && !editing && (
          <p className="mt-3 flex items-center gap-1.5 text-xs font-semibold text-[var(--sage-deep)]">
            <Check size={14} /> Saved.
          </p>
        )}

        {editing ? (
          <form className="mt-6 space-y-4" onSubmit={save} noValidate>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="First name" value={form.first_name} onChange={(v) => setForm({ ...form, first_name: v })} required />
              <Field label="Middle name" value={form.middle_name} onChange={(v) => setForm({ ...form, middle_name: v })} hint="Optional" />
              <Field label="Last name" value={form.last_name} onChange={(v) => setForm({ ...form, last_name: v })} required />
              <Field label="Phone number" value={form.phone_number} onChange={(v) => setForm({ ...form, phone_number: v })} hint="Optional" type="tel" />
              <Field label="Nationality" value={form.nationality} onChange={(v) => setForm({ ...form, nationality: v })} hint="Optional" />
            </div>

            {/* Said plainly rather than left for someone to discover by
                clicking around for a field that isn't there. */}
            <p className="text-xs text-[var(--muted)]">
              Your email address can't be changed here — it identifies your account and would need verifying again.
            </p>

            {saveError && <p className="text-xs text-[#9a4b3d]" role="alert">{saveError}</p>}

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="submit"
                disabled={saving}
                className="flex items-center gap-2 rounded-full bg-[var(--sage)] px-5 py-2.5 text-xs font-semibold text-[var(--ivory)] transition hover:bg-[var(--sage-deep)] disabled:cursor-wait disabled:opacity-70"
              >
                {saving ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
                {saving ? 'Saving…' : 'Save changes'}
              </button>
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="text-xs font-semibold text-[var(--brown)] underline decoration-dotted underline-offset-2"
              >
                Cancel
              </button>
            </div>
          </form>
        ) : (
          <dl className="mt-6 divide-y divide-[#efe6d7]">
            <Row icon={User} label="Name" value={fullName(profile)} />
            <Row
              icon={AtSign}
              label="Email"
              value={profile.email}
              badge={profile.is_verified ? 'Verified' : 'Not verified'}
              badgeTone={profile.is_verified ? 'good' : 'warn'}
            />
            <Row icon={Phone} label="Phone" value={profile.phone_number} />
            <Row icon={Globe} label="Nationality" value={profile.nationality} />
          </dl>
        )}
      </section>

      <ChangePassword email={profile.email} onDone={signOut} />

      {/* ---- Sign out ---- */}
      <section className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-[#e0d4c0] bg-[var(--ivory)] px-6 py-5 shadow-[0_14px_36px_rgba(97,76,51,.1)]">
        <div>
          <p className="text-sm font-semibold">Sign out</p>
          <p className="mt-0.5 text-xs text-[var(--muted)]">Ends this session everywhere it's signed in.</p>
        </div>
        <button
          type="button"
          onClick={signOut}
          className="flex items-center gap-2 rounded-full border-2 border-[#e0d4c0] px-4 py-2 text-xs font-semibold text-[#9a4b3d] transition hover:border-[#d8bfae]"
        >
          <LogOut size={14} /> Sign out
        </button>
      </section>
    </main>
  )
}

function Row({ icon: Icon, label, value, badge, badgeTone }) {
  return (
    <div className="flex items-center gap-4 py-3.5">
      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-[#efe6d7] text-[var(--sage-deep)]">
        <Icon size={16} />
      </span>
      <dt className="w-28 shrink-0 text-xs font-semibold uppercase tracking-[1px] text-[var(--brown)]">{label}</dt>
      <dd className="flex flex-1 flex-wrap items-center gap-2 text-sm">
        {/* An em dash rather than blank space: "not set" and "failed to load"
            should not look identical. */}
        <span className={value ? '' : 'text-[#a3927a]'}>{value || '—'}</span>
        {badge && (
          <span
            className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-[.5px] ${
              badgeTone === 'good'
                ? 'bg-[var(--sage)]/15 text-[var(--sage-deep)]'
                : 'bg-[#f3dcc4] text-[#8c5a22]'
            }`}
          >
            {badge}
          </span>
        )}
      </dd>
    </div>
  )
}

function Field({ label, value, onChange, required = false, hint, type = 'text' }) {
  return (
    <label className="block">
      <span className="text-xs font-semibold uppercase tracking-[1px] text-[var(--brown)]">
        {label}
        {hint && <span className="ml-1.5 font-normal normal-case tracking-normal text-[var(--muted)]">({hint})</span>}
      </span>
      <input
        type={type}
        value={value ?? ''}
        required={required}
        onChange={(e) => onChange(e.target.value)}
        className="mt-1.5 w-full rounded-xl border border-[#e0d4c0] bg-[var(--ivory)] px-3.5 py-2.5 text-sm outline-none transition focus:border-[var(--sage)]"
      />
    </label>
  )
}

// Password change, built on the SAME emailed-code flow /forgot-password uses
// rather than a new endpoint — there is no authenticated change-password
// route, and inventing one would mean a second way to set a password to keep
// in step with the first.
//
// Two consequences are stated plainly in the UI rather than left to surprise
// someone: the code arrives by email, and finishing signs you out, because
// the backend clears the refresh token on reset so every device has to
// re-authenticate. That is correct behaviour for a password change, but only
// if the person expects it.
function ChangePassword({ email, onDone }) {
  const [stage, setStage] = useState('idle') // idle | sent | done
  const [code, setCode] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  async function requestCode() {
    setBusy(true)
    setError('')
    try {
      const result = await authApi.forgotPassword(email)
      setNotice(result.message || 'If an account exists for this email, a reset code has been sent.')
      setStage('sent')
    } catch (err) {
      setError(err.message || 'Could not send the code.')
    } finally {
      setBusy(false)
    }
  }

  async function submit(event) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      await authApi.resetPassword(email, code.trim(), password)
      setStage('done')
      // Give the confirmation a beat to be read before the session ends.
      setTimeout(onDone, 1600)
    } catch (err) {
      setError(err.message || 'Could not change your password.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="mt-6 rounded-3xl border border-[#e0d4c0] bg-[var(--ivory)] p-6 shadow-[0_14px_36px_rgba(97,76,51,.1)] sm:p-8">
      <div className="flex items-center gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-[#efe6d7] text-[var(--sage-deep)]">
          <KeyRound size={16} />
        </span>
        <div>
          <h2 className="font-display text-2xl tracking-tight">Password</h2>
          <p className="mt-0.5 text-xs text-[var(--muted)]">
            We'll email a code to {email} to confirm it's you.
          </p>
        </div>
      </div>

      {stage === 'done' ? (
        <p className="mt-5 flex items-center gap-2 text-sm font-semibold text-[var(--sage-deep)]">
          <ShieldCheck size={16} /> Password changed. Signing you out…
        </p>
      ) : stage === 'idle' ? (
        <button
          type="button"
          onClick={requestCode}
          disabled={busy}
          className="mt-5 flex items-center gap-2 rounded-full bg-[var(--sage)] px-5 py-2.5 text-xs font-semibold text-[var(--ivory)] transition hover:bg-[var(--sage-deep)] disabled:cursor-wait disabled:opacity-70"
        >
          {busy ? <Loader2 size={14} className="animate-spin" /> : <KeyRound size={14} />}
          {busy ? 'Sending…' : 'Change password'}
        </button>
      ) : (
        <form className="mt-5 space-y-4" onSubmit={submit} noValidate>
          {notice && <p className="text-xs text-[var(--muted)]">{notice}</p>}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Code from your email" value={code} onChange={setCode} required />
            <Field label="New password" value={password} onChange={setPassword} required type="password" />
          </div>
          <p className="text-xs text-[var(--muted)]">
            At least 8 characters, with an uppercase letter, a lowercase letter, a number and a symbol.
            Changing it signs you out of every device.
          </p>
          {error && <p className="text-xs text-[#9a4b3d]" role="alert">{error}</p>}
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={busy || !code.trim() || !password}
              className="flex items-center gap-2 rounded-full bg-[var(--sage)] px-5 py-2.5 text-xs font-semibold text-[var(--ivory)] transition hover:bg-[var(--sage-deep)] disabled:cursor-not-allowed disabled:bg-[#e6dbc9] disabled:text-[#a3927a]"
            >
              {busy ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
              {busy ? 'Saving…' : 'Set new password'}
            </button>
            <button
              type="button"
              onClick={() => { setStage('idle'); setCode(''); setPassword(''); setError('') }}
              className="text-xs font-semibold text-[var(--brown)] underline decoration-dotted underline-offset-2"
            >
              Cancel
            </button>
          </div>
        </form>
      )}
    </section>
  )
}
