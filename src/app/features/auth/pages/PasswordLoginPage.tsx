import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { toast } from 'sonner'
import { loginSchema, type LoginFormData } from '@/schemas/authSchema'
import { authService } from '@/services/authService'
import { getLoginAuthError, getSocialSignInError } from '@/lib/authErrors'
import { Button, Input } from '@/app/components/ui'
import { emailEntryOutcome } from '../pipelineOrder'
import { EMAIL_CHANGE_COPY, clearPendingEmailChange, readEmailChangeArrival } from '@/lib/emailChange'
import { CONTACT_GATE_STEPS, logContactMilestone, pendingContactErrand } from '@/app/features/listings/contactFunnel'
import PasswordRequirements from '@/app/components/ui/PasswordRequirements'
import { passwordNeedsSentence } from '@/lib/passwordRules'
import { getRegisterAuthError } from '@/lib/authErrors'
import { createEmailAccount, isProfileSaveFailure, refreshStoredProfile } from '../lib/createEmailAccount'
import ProfileSaveRetry from '../components/ProfileSaveRetry'
import TermsLine from '../components/TermsLine'
import NewAccountTermsSheet from '../components/NewAccountTermsSheet'
import { accountCreation } from '@/lib/accountCreation'
import { isTermsRequired } from '@/lib/termsAcceptance'
import { useEmailSignIn } from '@/app/features/entrar/emailSignIn'
import EmailSignInPanel from '@/app/features/entrar/EmailSignInPanel'

// One door for everyone (docs/new-user-navigation-path.md, step 6): Google is
// the obvious action; "Continuar con correo" reveals email + password on the
// same screen. There is no sign-up vs sign-in choice up front — for Google the
// provider knows; for email, production hides whether an address has an
// account (enumeration protection, measured 2026-08-26), so a mismatch is the
// moment both ways forward are offered: create the account, or recover the
// password. After a successful sign-in the GuestGuard on this route sends the
// person into the pipeline or back to where they came from.

const MISMATCH = 'Ese correo y esa contraseña no coinciden.'

export default function PasswordLoginPage() {
  const location = useLocation()
  // ONB-02 (switch webEmailSignIn): the email door of this page is the drawn
  // «Entra con tu correo» (w-email, m-w-email at phone width).
  const on = useEmailSignIn()
  const drawnEmail = on && new URLSearchParams(location.search).get('correo') === '1'
  if (drawnEmail) return <DrawnEmailStep />
  return <LegacyPasswordLoginPage />
}

/**
 * ONB-02 — the email step as a page. A sign-in here is handed on by the
 * GuestGuard on this route, exactly as before: an unfinished account goes
 * through its steps, a finished one back to where it came from.
 */
function DrawnEmailStep() {
  const location = useLocation()
  const navigate = useNavigate()
  const [arrival] = useState(() => readEmailChangeArrival(location.search))
  useEffect(() => {
    if (arrival.changed) clearPendingEmailChange()
  }, [arrival.changed])
  return (
    <div className="flex flex-1 justify-center px-4 py-8 sm:items-center sm:py-12">
      <div className="w-full max-w-[460px] sm:rounded-2xl sm:bg-white sm:p-8 sm:shadow-large">
        <EmailSignInPanel
          ownBack
          headingLevel="h1"
          initialEmail={arrival.email}
          notice={arrival.changed ? EMAIL_CHANGE_COPY.changedSignIn : null}
          onBack={() => navigate('/app/login')}
          onSignedIn={() => logContactMilestone(CONTACT_GATE_STEPS.signedIn, pendingContactErrand())}
          onCreateAccount={(email) => navigate('/app/register', email ? { state: { email } } : undefined)}
        />
      </div>
    </div>
  )
}

function LegacyPasswordLoginPage() {
  const location = useLocation()
  const navigate = useNavigate()
  const [showEmail, setShowEmail] = useState(
    () => new URLSearchParams(location.search).get('correo') === '1',
  )
  // ?email= prefills the form; ?cambio=1 means the person just confirmed a new
  // email, which ended their session ("Cámbialo", email sign-up fix).
  const [arrival] = useState(() => readEmailChangeArrival(location.search))
  useEffect(() => {
    if (arrival.changed) clearPendingEmailChange()
  }, [arrival.changed])
  const [error, setError] = useState<string | null>(null)
  const [offerWaysForward, setOfferWaysForward] = useState(false)
  const [googleBusy, setGoogleBusy] = useState(false)
  const [creating, setCreating] = useState(false)
  const [showRules, setShowRules] = useState(false)
  const [profileSaveFailed, setProfileSaveFailed] = useState(false)
  // Clickwrap (2026-12-12): a sign-in here that would create a NEW account
  // stops at the terms sheet. Google: the sign-in is held meanwhile; email:
  // nothing exists until CONTINUAR.
  const [termsFor, setTermsFor] = useState<
    { provider: 'google'; email: string | null; errand: ReturnType<typeof pendingContactErrand> } |
    { provider: 'email'; email: string; password: string } | null
  >(null)
  const [finishing, setFinishing] = useState(false)
  // Leaving the page (Back) with a Google sign-in held is a "no" too: it is
  // undone and the hold released, never left half made (hostile review
  // 2026-12-12, note 10).
  const heldGoogle = useRef(false)
  heldGoogle.current = termsFor?.provider === 'google'
  // Back while CONTINUAR is creating the account: the create finishes on its
  // own; undoing it at the same time could delete the sign-in under the new
  // profile (hostile review round 3).
  const finishingRef = useRef(false)
  finishingRef.current = finishing
  useEffect(() => () => {
    if (!heldGoogle.current || finishingRef.current) return
    void authService.abandonNewSocialAccount().catch(() => {}).finally(() => accountCreation.end())
  }, [])
  const {
    register,
    handleSubmit,
    watch,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormData>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: arrival.email },
  })
  const typedPassword = watch('password', '')

  async function onGoogle() {
    setError(null)
    setGoogleBusy(true)
    // Captured first: once signed in, the guard may send the person back and
    // consume the errand before this function resumes.
    const errand = pendingContactErrand()
    // Held so the guard does not send the person on, nor the store sign out
    // the held sign-in, while the terms step may still be needed.
    accountCreation.begin()
    let held = false
    try {
      await authService.signInWithGoogle()
      logContactMilestone(CONTACT_GATE_STEPS.signedIn, errand)
    } catch (err) {
      if (isTermsRequired(err)) {
        held = true
        setTermsFor({ provider: 'google', email: err.email, errand })
        return
      }
      const info = getSocialSignInError(err)
      if (info) toast.error(info.message)
    } finally {
      if (!held) accountCreation.end()
      setGoogleBusy(false)
    }
  }

  async function onTermsAccepted() {
    const pending = termsFor
    if (!pending || finishing) return
    if (pending.provider === 'email') {
      setTermsFor(null)
      await createHere(pending.email, pending.password)
      return
    }
    setFinishing(true)
    try {
      await authService.finishNewSocialAccount()
      logContactMilestone(CONTACT_GATE_STEPS.signedIn, pending.errand)
      await refreshStoredProfile()
    } catch (err) {
      // Not created: undo the held sign-in so nothing is left half made.
      await authService.abandonNewSocialAccount().catch(() => {})
      toast.error(getSocialSignInError(err)?.message ?? 'No pudimos crear tu cuenta. Inténtalo de nuevo.')
    } finally {
      setFinishing(false)
      setTermsFor(null)
      accountCreation.end()
    }
  }

  async function onTermsDeclined() {
    const pending = termsFor
    if (!pending || finishing) return
    setTermsFor(null)
    if (pending.provider === 'google') {
      try {
        await authService.abandonNewSocialAccount()
      } finally {
        accountCreation.end()
      }
    }
  }

  async function onSubmit(data: LoginFormData) {
    setError(null)
    setOfferWaysForward(false)
    const errand = pendingContactErrand()
    try {
      await authService.loginWithEmailAndPassword(data.email, data.password)
      logContactMilestone(CONTACT_GATE_STEPS.signedIn, errand)
    } catch (err) {
      const code = err && typeof err === 'object' && 'code' in err ? (err as { code: string }).code : undefined
      const outcome = emailEntryOutcome(code)
      if (outcome === 'offer-create-or-recover') {
        setError(MISMATCH)
        setOfferWaysForward(true)
        return
      }
      const errorInfo = getLoginAuthError(err)
      setError(errorInfo.message)
      toast.error(errorInfo.message)
    }
  }

  // "Crea tu cuenta con este correo": created right here with what was typed
  // (ADR-046 #9) — the same as the app, no second screen, no second password.
  // Clickwrap (2026-12-12): first the terms sheet; the account is created
  // only after its box is ticked and CONTINUAR pressed.
  function onCreateHere() {
    if (creating) return
    const { email, password } = getValues()
    const missing = passwordNeedsSentence(password)
    if (missing) {
      setError(`Para crear tu cuenta, ${missing.charAt(0).toLowerCase()}${missing.slice(1)}`)
      setShowRules(true)
      return
    }
    setError(null)
    setTermsFor({ provider: 'email', email: email.trim(), password })
  }

  async function createHere(email: string, password: string) {
    if (creating) return
    setCreating(true)
    try {
      await createEmailAccount(email, password, { termsAccepted: true })
      navigate('/app/verify', { replace: true })
    } catch (err) {
      if (isProfileSaveFailure(err)) {
        setOfferWaysForward(false)
        setProfileSaveFailed(true)
        return
      }
      const code = err && typeof err === 'object' && 'code' in err ? (err as { code: string }).code : undefined
      // The address has an account after all, so the sign-in failed on the
      // password — the ordinary typo, said as one (as the app does). Any
      // other failure (connection, disabled…) is said on its own, without
      // the create button and hints (second review 2026-11-02, item 6).
      if (code === 'auth/email-already-in-use') {
        setError(MISMATCH)
      } else {
        setOfferWaysForward(false)
        setError(getRegisterAuthError(err).message)
      }
    } finally {
      setCreating(false)
    }
  }

  return (
    <div className="flex flex-1 items-center justify-center px-4 py-12">
      <div className="w-full max-w-sm">
        <h1 className="text-center font-serif text-[28px] font-normal text-text-primary">
          Entra a Oqupa
        </h1>

        <div className="mt-8 space-y-3">
          <button
            type="button"
            onClick={onGoogle}
            disabled={googleBusy}
            className="flex h-12 w-full items-center justify-center gap-3 rounded-full bg-primary font-sans text-base font-bold uppercase tracking-[1px] text-white transition-colors hover:bg-primary-hover disabled:opacity-60"
          >
            <GoogleMark />
            {googleBusy ? 'Entrando…' : 'Continuar con Google'}
          </button>

          {!showEmail && (
            <button
              type="button"
              onClick={() => setShowEmail(true)}
              className="flex h-12 w-full items-center justify-center rounded-full border-[1.5px] border-secondary font-sans text-base font-medium uppercase text-secondary transition-colors hover:border-secondary-hover hover:text-secondary-hover"
            >
              Continuar con correo
            </button>
          )}
        </div>

        <TermsLine />

        {arrival.changed && (
          <p className="mt-4 rounded-xl bg-background-secondary/60 p-3 text-center text-sm text-text-secondary">
            {EMAIL_CHANGE_COPY.changedSignIn}
          </p>
        )}

        {showEmail && (
          <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4">
            <Input
              label="Correo electrónico"
              type="email"
              autoComplete="email"
              autoFocus
              placeholder="tu@correo.com"
              error={errors.email?.message}
              {...register('email')}
            />
            <Input
              label="Contraseña"
              type="password"
              autoComplete="current-password"
              placeholder="Tu contraseña"
              error={errors.password?.message}
              revealToggle
              {...register('password')}
            />
            {error && <p className="text-sm text-error">{error}</p>}
            {showRules && <PasswordRequirements password={typedPassword} />}
            {profileSaveFailed && <ProfileSaveRetry onDone={() => navigate('/app/verify', { replace: true })} />}
            {offerWaysForward && (
              <div className="rounded-xl bg-background-secondary/60 p-3 text-base">
                <button
                  type="button"
                  onClick={onCreateHere}
                  disabled={creating}
                  className="block min-h-11 w-full text-left font-medium text-secondary hover:text-secondary-hover disabled:opacity-60"
                >
                  {creating ? 'Creando tu cuenta…' : '¿Primera vez en Oqupa? Crea tu cuenta con este correo'}
                </button>
                <Link
                  to="/app/forgot-password"
                  className="flex min-h-11 items-center text-secondary hover:text-secondary-hover"
                >
                  ¿Olvidaste tu contraseña?
                </Link>
                <p className="mt-1 text-sm text-text-secondary">
                  ¿Entraste antes con Google o Apple? Usa «Continuar con Google»; con Apple, entra desde la app de Oqupa.
                </p>
                <p className="mt-1 text-sm text-text-secondary">
                  ¿Entrabas con enlace por correo? Esa cuenta aún no tiene contraseña:
                  créala con &ldquo;¿Olvidaste tu contraseña?&rdquo;.
                </p>
              </div>
            )}
            <Button type="submit" isLoading={isSubmitting} className="w-full">
              Continuar
            </Button>
          </form>
        )}

        <NewAccountTermsSheet
          open={termsFor !== null}
          // "No account with this address" only where it is known (Google
          // found none); an email sign-in may simply have had a wrong password.
          email={termsFor?.provider === 'google' ? termsFor.email : null}
          busy={finishing}
          onContinue={onTermsAccepted}
          onCancel={onTermsDeclined}
        />

        <div className="mt-8 text-center text-sm text-text-secondary">
          <Link to="/app/register" className="text-secondary hover:text-secondary-hover">
            ¿Primera vez en Oqupa? Crea tu cuenta
          </Link>
          {showEmail && (
            <>
              <span className="mx-2 text-text-tertiary">·</span>
              <Link to="/app/forgot-password" className="text-secondary hover:text-secondary-hover">
                ¿Olvidaste tu contraseña?
              </Link>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

function GoogleMark() {
  return (
    <svg className="h-5 w-5" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#fff" d="M21.35 11.1H12v2.9h5.35c-.25 1.4-1.6 4.1-5.35 4.1a6.1 6.1 0 1 1 0-12.2c1.75 0 2.9.75 3.55 1.4l2.4-2.3A9.6 9.6 0 0 0 12 2.4a9.6 9.6 0 1 0 0 19.2c5.55 0 9.2-3.9 9.2-9.4 0-.6-.05-1.05-.15-1.1z" />
    </svg>
  )
}
