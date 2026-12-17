import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useLocation } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { toast } from 'sonner'
import { registerSchema, type RegisterFormData } from '@/schemas/authSchema'
import { authService } from '@/services/authService'
import { getRegisterAuthError, getSocialSignInError } from '@/lib/authErrors'
import { Button, Input } from '@/app/components/ui'
import PasswordRequirements from '@/app/components/ui/PasswordRequirements'
import { CONTACT_GATE_STEPS, logContactMilestone, pendingContactErrand } from '@/app/features/listings/contactFunnel'
import { createEmailAccount, isProfileSaveFailure, refreshStoredProfile } from '../lib/createEmailAccount'
import ProfileSaveRetry from '../components/ProfileSaveRetry'
import TermsCheckbox from '../components/TermsCheckbox'
import { accountCreation } from '@/lib/accountCreation'
import { consumeReturnUrl } from '@/lib/utils'
import { useEmailSignUp } from '@/app/features/entrar/emailSignUp'
import { useEntrarStore } from '@/app/features/entrar/entrarStore'

/**
 * ONB-03 (switch webEmailSignUp): this address no longer has a page of its
 * own. It opens the drawn three steps (w-signup …) in the Entrar window over
 * the page she came from, or the map — the old page said whether an address
 * had an account (ONB-02 review #5); the window never does (ADR-026). Off, the
 * old page, exactly as before.
 */
export default function RegisterPage() {
  // Off until the switches are read, like every switched screen: the old page
  // shows meanwhile, and gives way as soon as the switch says on.
  return useEmailSignUp() ? <RegisterInWindow /> : <LegacyRegisterPage />
}

function RegisterInWindow() {
  const navigate = useNavigate()
  const location = useLocation()
  const done = useRef(false)
  useEffect(() => {
    if (done.current) return
    done.current = true
    // The address travels in the page state (ONB-02), or an old ?email= link.
    const handed = (location.state as { email?: unknown } | null)?.email
    const email = new URLSearchParams(location.search).get('email') ?? (typeof handed === 'string' ? handed : undefined)
    navigate(consumeReturnUrl() ?? '/explorar', { replace: true })
    useEntrarStore.getState().openEntrarAt({ view: 'signup', email })
  }, [location, navigate])
  return null
}

function LegacyRegisterPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const [error, setError] = useState<string | null>(null)
  const [profileSaveFailed, setProfileSaveFailed] = useState(false)
  // Clickwrap (Jerson, 2026-12-12): the one acceptance, unticked until the
  // person ticks it; Google, correo and Crear cuenta wait for it.
  const [accepted, setAccepted] = useState(false)
  // Google first, email one tap away — the same screen as sign-in and the
  // app's (email sign-up fix, step 1). Someone who already typed their email
  // on the sign-in screen gets the form open.
  // ONB-02: «Crear mi cuenta con este correo» hands the address over in the
  // page state, out of the address bar (which analytics read).
  const handedEmail = (location.state as { email?: unknown } | null)?.email
  const startEmail = new URLSearchParams(location.search).get('email') ?? (typeof handedEmail === 'string' ? handedEmail : '')
  const [showEmail, setShowEmail] = useState(() => Boolean(startEmail))

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormData>({
    resolver: zodResolver(registerSchema),
    // The entry screen hands over the email the person already typed.
    defaultValues: { email: startEmail },
  })

  const passwordValue = watch('password', '')

  async function onSubmit(data: RegisterFormData) {
    setError(null)
    try {
      await createEmailAccount(data.email, data.password, { termsAccepted: accepted })
      navigate('/app/verify', { replace: true })
    } catch (err) {
      if (isProfileSaveFailure(err)) {
        setProfileSaveFailed(true)
        return
      }
      const errorInfo = getRegisterAuthError(err)
      setError(errorInfo.message)
      toast.error(errorInfo.message)
    }
  }

  return (
    <div className="flex flex-1 items-center justify-center px-4 py-12">
      <div className="w-full max-w-sm">
        <h1 className="text-center font-serif text-[28px] font-normal text-text-primary">
          Crea tu cuenta
        </h1>
        <p className="mt-2 text-center text-base text-text-secondary">
          Empieza a publicar en Oqupa
        </p>

        <div className="mt-8">
          <TermsCheckbox checked={accepted} onChange={setAccepted} />
        </div>

        <button
          type="button"
          disabled={!accepted}
          onClick={async () => {
            if (!accepted) return
            setError(null)
            const errand = pendingContactErrand()
            // Held while the account is created, so the page is not sent on
            // (nor the half-made sign-in signed out) before its profile exists.
            accountCreation.begin()
            try {
              await authService.signInWithGoogle({ termsAccepted: accepted })
              logContactMilestone(CONTACT_GATE_STEPS.signedIn, errand)
              await refreshStoredProfile()
            } catch (err) {
              const info = getSocialSignInError(err)
              if (info) toast.error(info.message)
            } finally {
              accountCreation.end()
            }
          }}
          className={`mt-6 flex h-12 w-full items-center justify-center gap-3 rounded-full font-sans text-base font-bold uppercase tracking-[1px] transition-colors ${
            accepted ? 'bg-primary text-white hover:bg-primary-hover' : 'cursor-not-allowed bg-surface-strong text-ink-tertiary'
          }`}
        >
          <GoogleMark />
          Continuar con Google
        </button>
        {!showEmail && (
          <button
            type="button"
            disabled={!accepted}
            onClick={() => setShowEmail(true)}
            className={`mt-3 flex h-12 w-full items-center justify-center rounded-full border-[1.5px] font-sans text-base font-medium uppercase transition-colors ${
              accepted
                ? 'border-secondary text-secondary hover:border-secondary-hover hover:text-secondary-hover'
                : 'cursor-not-allowed border-black/20 text-ink-tertiary'
            }`}
          >
            Continuar con correo
          </button>
        )}
        {showEmail && (
          <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4">
            <Input
              label="Correo electrónico"
              type="email"
              autoComplete="email"
              placeholder="tu@correo.com"
              error={errors.email?.message}
              {...register('email')}
            />

            <Input
              label="Contraseña"
              type="password"
              autoComplete="new-password"
              placeholder="Mínimo 8 caracteres"
              error={errors.password?.message}
              revealToggle
              {...register('password')}
            />
            <PasswordRequirements password={passwordValue} />

            {error && <p className="text-sm text-error">{error}</p>}
            {profileSaveFailed && <ProfileSaveRetry onDone={() => navigate('/app/verify', { replace: true })} />}

            <Button type="submit" isLoading={isSubmitting} disabled={!accepted} className="w-full">
              Crear cuenta
            </Button>
          </form>
        )}

        <div className="mt-6 text-center">
          <span className="text-base text-text-secondary">
            ¿Ya tienes cuenta?{' '}
          </span>
          <Link
            to="/app/login"
            className="text-base font-medium text-secondary hover:text-secondary-hover"
          >
            Inicia sesión
          </Link>
        </div>
      </div>
    </div>
  )
}

/** Same mark as the sign-in screen's button; follows the label colour so it dims with it. */
function GoogleMark() {
  return (
    <svg className="h-5 w-5" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="currentColor" d="M21.35 11.1H12v2.9h5.35c-.25 1.4-1.6 4.1-5.35 4.1a6.1 6.1 0 1 1 0-12.2c1.75 0 2.9.75 3.55 1.4l2.4-2.3A9.6 9.6 0 0 0 12 2.4a9.6 9.6 0 1 0 0 19.2c5.55 0 9.2-3.9 9.2-9.4 0-.6-.05-1.05-.15-1.1z" />
    </svg>
  )
}
