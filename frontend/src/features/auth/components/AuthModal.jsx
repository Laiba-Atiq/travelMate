'use client'

import { Fragment, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowRight, CheckCircle2, LockKeyhole, Mail, Map, ShieldCheck, User, X } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { authApi } from '@/features/auth/api/authApi'

const fieldSets = {
  login: [{ name: 'email', label: 'Email address', type: 'email', icon: Mail }, { name: 'password', label: 'Password', type: 'password', icon: LockKeyhole }],
  signup: [
    { name: 'first_name', label: 'First name', type: 'text', icon: User }, { name: 'middle_name', label: 'Middle name (optional)', type: 'text', icon: User },
    { name: 'last_name', label: 'Last name', type: 'text', icon: User }, { name: 'email', label: 'Email address', type: 'email', icon: Mail },
    { name: 'phone_number', label: 'Phone number (optional)', type: 'tel', icon: User }, { name: 'nationality', label: 'Nationality (optional)', type: 'text', icon: Map },
    { name: 'password', label: 'Create a password', type: 'password', icon: LockKeyhole },
  ],
  verify: [{ name: 'otp_code', label: '6-digit verification code', type: 'text', icon: ShieldCheck }],
  // Password reset is two steps for the same reason signup is: the code
  // arrives by email, so the address has to be submitted before there's
  // anything to enter.
  forgot: [{ name: 'email', label: 'Email address', type: 'email', icon: Mail }],
  reset: [
    { name: 'otp_code', label: '6-digit reset code', type: 'text', icon: ShieldCheck },
    { name: 'password', label: 'New password', type: 'password', icon: LockKeyhole },
  ],
}

const STEP_TITLES = {
  login: 'Welcome back',
  signup: 'Create your account',
  verify: 'Verify your email',
  forgot: 'Reset your password',
  reset: 'Choose a new password',
}

const REQUIRED_FIELDS = {
  login: ['email', 'password'],
  signup: ['first_name', 'last_name', 'email', 'password'],
  verify: ['otp_code'],
  forgot: ['email'],
  reset: ['otp_code', 'password'],
}

// Five buckets (0-4), one point each for: 8+ chars, 12+ chars, mixed case,
// a digit, a symbol. Colors stay inside the notebook's warm palette (a
// terracotta-to-sage ramp) rather than stock red/green, so the meter reads
// as part of the design instead of a bolted-on browser widget.
const STRENGTH_LEVELS = [
  { label: 'Too weak', color: '#b3543f' },
  { label: 'Weak', color: '#c17d3f' },
  { label: 'Okay', color: '#c2a23f' },
  { label: 'Good', color: '#8a9c56' },
  { label: 'Strong', color: 'var(--sage-deep)' },
]

function passwordStrength(password) {
  if (!password) return 0
  let score = 0
  if (password.length >= 8) score++
  if (password.length >= 12) score++
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score++
  if (/\d/.test(password)) score++
  if (/[^A-Za-z0-9]/.test(password)) score++
  return Math.min(score, 4)
}

export function AuthModal({ mode, onClose }) {
  const router = useRouter()
  const close = onClose || (() => router.push('/'))
  const [step, setStep] = useState(mode)
  const [form, setForm] = useState({})
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [loading, setLoading] = useState(false)
  const [resending, setResending] = useState(false)
  const { saveSession } = useAuth()

  useEffect(() => { setStep(mode); setForm({}); setError(''); setMessage('') }, [mode])
  useEffect(() => { const escape = (event) => event.key === 'Escape' && close(); window.addEventListener('keydown', escape); return () => window.removeEventListener('keydown', escape) }, [])

  const fields = fieldSets[step] || fieldSets.login
  const required = REQUIRED_FIELDS[step] || []
  const description =
    step === 'verify' ? `We sent a verification code to ${form.email || 'your email address'}.`
    : step === 'reset' ? `Enter the code sent to ${form.email || 'your email'} and pick a new password.`
    : step === 'forgot' ? "Enter your email and we'll send you a code to reset your password."
    : step === 'login' ? 'Pick up right where your plans left off.'
    : 'A more considered way to see the world starts here.'

  // Re-sends the signup code. Separate from the form's submit because it's a
  // different action on the same step — the form verifies a code, this asks
  // for a new one. Without it an account whose email never arrived (or was
  // lost) had no route forward at all: registering again returns "email
  // already exists" and /verify-email consumes codes rather than issuing them.
  async function resendCode() {
    if (!form.email) return setError('Enter the email you signed up with first.')
    setError(''); setMessage(''); setResending(true)
    try {
      const result = await authApi.resendVerification(form.email)
      setMessage(result.message || 'If that account exists and needs verifying, a new code is on its way.')
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setResending(false)
    }
  }

  async function submit(event) {
    event.preventDefault(); setError(''); setMessage('')
    if (required.some((key) => !form[key]?.trim())) return setError('Please complete the required fields to continue.')
    setLoading(true)
    try {
      if (step === 'signup') { const result = await authApi.register(form); setMessage(result.message || 'Account created. Check your email for your code.'); setStep('verify') }
      else if (step === 'verify') { const result = await authApi.verifyEmail(form.email, form.otp_code); setMessage(result.message || 'Email verified. You can now sign in.'); window.setTimeout(() => { setStep('login'); setForm((current) => ({ email: current.email })) }, 900) }
      // Moves to the code step regardless of whether that email is
      // registered, because the response is identical either way by design —
      // branching on it here would leak exactly what the backend refuses to.
      else if (step === 'forgot') { const result = await authApi.forgotPassword(form.email); setMessage(result.message || 'If an account exists for this email, a reset code is on its way.'); setStep('reset') }
      else if (step === 'reset') {
        const result = await authApi.resetPassword(form.email, form.otp_code, form.password)
        setMessage(result.message || 'Password reset. Please sign in with your new password.')
        // Keeps the email so they aren't retyping it to sign in, and drops
        // the code and password, which are now spent.
        window.setTimeout(() => { setStep('login'); setForm((current) => ({ email: current.email })) }, 900)
      }
      // Signing in has to LAND somewhere. Saving the session alone left the
      // modal open on a success message with nothing behind it.
      //
      // A FULL navigation, not router.replace. This form is also rendered
      // by the @modal parallel route (app/@modal/(.)login), and on a soft
      // navigation Next keeps whatever a slot is already showing —
      // default.jsx only applies to a hard load. router.replace therefore
      // swapped the page underneath and left the modal sitting on top of
      // the dashboard. A real navigation tears the slot down, and reloading
      // once after sign-in also guarantees the provider re-reads the
      // session from localStorage rather than racing the state update.
      else {
        const result = await authApi.login(form.email, form.password)
        saveSession(result.data || result)
        setMessage(result.message || 'Welcome back to TravelMate.')
        window.location.assign('/dashboard')
      }
    } catch (requestError) { setError(requestError.message.includes('fetch') ? 'We could not reach the Auth Service. Please ensure it is running and try again.' : requestError.message) }
    finally { setLoading(false) }
  }

return <AnimatePresence><motion.div className="fixed inset-0 z-50 grid place-items-center bg-[#29251f]/65 p-3 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(event) => event.target === event.currentTarget && close()}>
  <motion.section className="relative aspect-square w-[min(98vw,96vh,960px)] bg-[url('/form.png')] bg-[length:150%] bg-center bg-no-repeat" initial={{ opacity: 0, y: 24, scale: .98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 20, scale: .98 }} transition={{ type: 'spring', damping: 24, stiffness: 240 }}>
    {/* Previously text-colored with no background, sitting right where the
        artwork's corner branch sprig is drawn — a mid-brown icon on a
        busy tan/brown illustration, so it read as part of the page rather
        than a control. A permanent dark chip (not just a hover fill) gives
        it contrast against ANY of the artwork behind it, and moving it
        further into the corner clears the sprig entirely. */}
    <button className="absolute right-[6%] top-[6%] z-20 grid size-7 place-items-center rounded-full bg-[#3b2c1e]/90 text-[#f7ecd8] shadow-[0_3px_10px_rgba(0,0,0,.35)] ring-1 ring-[#f7ecd8]/25 transition hover:rotate-90 hover:bg-[#2a1f15] sm:size-9" onClick={close} aria-label="Close authentication"><X size={15} className="sm:size-[18px]" /></button>
    <div className="absolute left-[32%] top-[12.5%] z-10 w-[43%] text-[#573d28]">
      <p className="text-center font-display text-[14px] italic tracking-tight sm:text-[25px]">{STEP_TITLES[step] || STEP_TITLES.login}</p>
      {step !== 'signup' && <p className="mx-auto mt-1 max-w-[88%] text-center text-[7px] leading-[1.4] text-[#775f48] sm:text-[10px]">{description}</p>}

    <form className={`${step === 'signup' ? 'mt-[3%]' : 'mt-[5%]'}`} onSubmit={submit} noValidate>
      <div className={`grid gap-[2%] ${step === 'signup' ? 'grid-cols-2' : 'grid-cols-1'}`}>
        {fields.map(({ name, label, type, icon: Icon }) => {
          const wide = step === 'signup' && ['last_name', 'email', 'password'].includes(name)
          // Only a password being CHOSEN gets a strength meter — signup and
          // reset. Login's "password" field is for an existing one, where
          // scoring it has nothing to measure.
          const isNewPassword = (step === 'signup' || step === 'reset') && name === 'password'
          const strength = isNewPassword ? passwordStrength(form.password) : 0
          return (
            <Fragment key={name}>
              <label className={`relative flex min-h-[31px] items-center gap-1 rounded-[5px] border border-[#927250]/45 bg-transparent px-2 text-[#806448] transition focus-within:border-[#647651] focus-within:bg-[#fffaf0]/20 focus-within:shadow-[0_0_0_1px_rgba(100,118,81,.2)] sm:min-h-[51px] sm:gap-2 sm:rounded-lg sm:px-3 ${wide ? 'col-span-2' : ''}`}>
                <Icon size={11} className="shrink-0 sm:size-[16px]" />
                <input className="peer min-w-0 flex-1 bg-transparent pt-2.5 text-[7px] text-[#493321] outline-none sm:pt-3.5 sm:text-xs" type={type} value={form[name] || ''} placeholder=" " onChange={(event) => setForm({ ...form, [name]: event.target.value })} maxLength={name === 'otp_code' ? 6 : undefined} />
                <span className="pointer-events-none absolute left-7 top-2.5 text-[7px] text-[#765c44] transition peer-focus:top-0.5 peer-focus:text-[5px] peer-focus:text-[#5e704d] peer-[:not(:placeholder-shown)]:top-0.5 peer-[:not(:placeholder-shown)]:text-[5px] sm:left-9 sm:top-4 sm:text-[10px] sm:peer-focus:top-1 sm:peer-focus:text-[7px] sm:peer-[:not(:placeholder-shown)]:top-1 sm:peer-[:not(:placeholder-shown)]:text-[7px]">{label}</span>
              </label>
              {isNewPassword && form.password && (
                // mt-1/mb-1.5 are fixed units, not percentages, on purpose:
                // this meter's ONLY separation from the button used to be
                // the button's own margin-top, and vertical margin
                // percentages resolve against the containing block's WIDTH
                // (a real CSS rule, not a typo) — on this square modal,
                // capped by 96vh on a typical viewport, that width is
                // smaller than it looks, so 5% computed to roughly 15px.
                // Against a few px of bar plus 5-8px text, that read as the
                // meter sitting on the button rather than above it. A fixed
                // gap on both sides of the meter can't shrink that way.
                <div className="col-span-2 mt-1 mb-1.5 flex items-center gap-1.5 px-0.5 sm:mt-1.5 sm:mb-2 sm:gap-2">
                  <div className="flex flex-1 gap-[3px]">
                    {[0, 1, 2, 3].map((segment) => (
                      <span
                        key={segment}
                        className="h-[3px] flex-1 rounded-full transition-colors duration-300 sm:h-[4px]"
                        style={{ backgroundColor: segment < strength ? STRENGTH_LEVELS[strength].color : 'rgba(146,114,80,.22)' }}
                      />
                    ))}
                  </div>
                  <span className="shrink-0 text-[5px] font-semibold tracking-wide sm:text-[8px]" style={{ color: STRENGTH_LEVELS[strength].color }}>
                    {STRENGTH_LEVELS[strength].label}
                  </span>
                </div>
              )}
            </Fragment>
          )
        })}
      </div>

      {error && <p className="mt-[2%] rounded bg-red-100/90 px-1.5 py-1 text-[5px] text-red-800 sm:text-[9px]" role="alert">{error}</p>}
      {message && <p className="mt-[2%] flex items-center gap-1 rounded bg-green-100/90 px-1.5 py-1 text-[5px] text-green-800 sm:text-[9px]" role="status"><CheckCircle2 size={9} />{message}</p>}

      {/* mt-[3%] -> mt-2 sm:mt-3 (was briefly mt-[5%]): a PERCENTAGE here
          was the actual bug — margin-top:% resolves against the containing
          block's WIDTH, not height, so on this square modal it shrank right
          along with the meter's own gap above (same root cause, see the
          comment on the meter block). A fixed unit can't collapse that way,
          and it stacks with the meter's own mb-1.5/mb-2 for real separation
          on signup; on login, where there's no meter, it's still a clear
          gap on its own. */}
      <button className="mt-4 flex min-h-[31px] w-full items-center justify-center gap-1 rounded-[5px] bg-[var(--sage-deep)] text-[7px] font-semibold text-[#fffaf0] shadow-[0_4px_8px_rgba(68,80,54,.22)] transition hover:-translate-y-0.5 hover:bg-[var(--sage)] disabled:cursor-wait disabled:opacity-70 sm:mt-5 sm:min-h-[46px] sm:gap-2 sm:rounded-lg sm:text-xs" disabled={loading}>
        {loading ? 'Please wait' : <>{step === 'login' ? 'Sign in' : step === 'signup' ? 'Create account' : step === 'verify' ? 'Verify email' : step === 'forgot' ? 'Send reset code' : 'Set new password'} <ArrowRight size={11} className="sm:size-[15px]" /></>}
      </button>

      {/* type="button" matters: inside a <form> the default is submit, which
          would fire the verify request instead of asking for a new code. */}
      {step === 'verify' && (
        <p className="mt-[2%] text-center text-[5px] text-[#715d49] sm:text-[9px]">
          Didn&apos;t get the code?{' '}
          <button type="button" onClick={resendCode} disabled={resending} className="font-semibold text-[#5b6b48] hover:underline disabled:opacity-60">
            {resending ? 'Sending…' : 'Resend code'}
          </button>
        </p>
      )}

      {step === 'login' && (
        <p className="mt-[2%] text-center text-[5px] text-[#715d49] sm:text-[9px]">
          <button type="button" onClick={() => { setError(''); setMessage(''); setStep('forgot') }} className="font-semibold text-[#5b6b48] hover:underline">
            Forgot your password?
          </button>
        </p>
      )}
    </form>

    <p className="mt-[2%] text-center text-[5px] text-[#715d49] sm:text-[9px]">
      {/* The reset steps go back in-place rather than to /login, so a typed
          email survives the trip back — routing away would discard it. */}
      {step === 'forgot' || step === 'reset'
        ? <button className="font-semibold text-[#5b6b48] hover:underline" onClick={() => { setError(''); setMessage(''); setStep('login') }}>Return to sign in</button>
        : step === 'verify'
        ? <button className="font-semibold text-[#5b6b48] hover:underline" onClick={() => router.push('/login')}>Return to sign in</button>
        : <>
            {step === 'login' ? 'New to TravelMate?' : 'Already have an account?'}{' '}
            <button className="font-semibold text-[#5b6b48] hover:underline" onClick={() => router.push(step === 'login' ? '/register' : '/login')}>
              {step === 'login' ? 'Create one' : 'Sign in'}
            </button>
          </>
      }
    </p>
    </div>
  </motion.section>
</motion.div></AnimatePresence>
}
