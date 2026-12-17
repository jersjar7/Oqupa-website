import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronRight, CircleAlert, KeyRound, LogIn, MailCheck } from 'lucide-react'
import { authService } from '@/services/authService'
import { useAuthStore } from '@/stores/authStore'
import { Input } from '@/app/components/ui'
import Button from '@/app/components/ui/Button'
import { passwordNeedsSentence } from '@/lib/passwordRules'
import { getEmailResendError } from '@/lib/authErrors'
import { EMAIL_CHANGE_COPY, rememberPendingEmailChange, validateNewEmail } from '@/lib/emailChange'
import { createEmailAccount, isProfileSaveFailure } from '@/app/features/auth/lib/createEmailAccount'
import ProfileSaveRetry from '@/app/features/auth/components/ProfileSaveRetry'
import PasswordRuleList from '@/app/features/auth/components/PasswordRuleList'
import TermsCheckbox from '@/app/features/auth/components/TermsCheckbox'
import { accountToast } from '@/app/features/ajustes/accountToast'
import { codeOf, looksLikeEmail } from './emailSignIn'
import { CONTACT_STATES_COPY } from '@/app/features/contact/contactPathStates'
import {
  CONFIRM_POLL_MS,
  RESEND_COOLDOWN_SECONDS,
  SIGNUP_COPY as C,
  fullNameFrom,
  nameFieldErrors,
  signUpOutcome,
  type NamePart,
  type NameParts,
} from './emailSignUp'

/** Which drawing shows: step 1 (w-signup / w-signup-taken), 2 (w-signup-name), 3 (w-verifyemail) or «Cámbialo». */
export type SignUpView = 'form' | 'name' | 'verify' | 'change'

export interface SignUpPanelHandle {
  /** Atrás: step 2 → step 1, Cámbialo → step 3, step 1 → `onBack`. Step 3 has none. */
  back: () => void
  /** Creating the account right now: the window must not close under it. */
  busy: () => boolean
}

interface Props {
  initialEmail?: string
  /** Opened on step 3 for an account that already exists (signed in, email not confirmed). */
  startOn?: 'form' | 'verify'
  /** «¿Ya tienes cuenta? Entrar», «Entrar con mi correo» — with the address typed. */
  onSignIn: (email: string | null) => void
  /** «¿Olvidaste tu contraseña?» on the neutral failure — with the address typed. */
  onForgot: (email: string) => void
  /** Atrás from step 1. */
  onBack?: () => void
  /** Firebase says the email is confirmed: the host decides where she lands. */
  onConfirmed: (uid: string) => void
  /** «Ahora no»: the account stays, unconfirmed; browsing and saving work. */
  onNotNow: () => void
  /** The session ended (the change-of-email link was opened): sign in again, with the new address if there is one. */
  onSessionEnded?: (newEmail: string | null) => void
  /** Which view is up, for the host's header («Paso n de 3», Atrás). */
  onStepChange?: (view: SignUpView) => void
  /**
   * ONB-04 (w-verifygate, C61): opened on step 3 by Contactar for an account
   * whose email is not confirmed. The gate's words — «Confirma tu correo» —
   * with REENVIAR CORREO and Cámbialo; no spam line, no «Ahora no» (the (x)
   * closes it). Everything else is step 3's: it moves on only when Firebase
   * says the email is confirmed.
   */
  gate?: boolean
}

type ChangeOutcome = 'sent' | 'needs-password' | 'wrong-password' | 'invalid' | 'too-many' | 'failed'

/** ADR-026: a new address that already has an account reads exactly like a free one (as Ajustes, ONB-02). */
function changeOutcome(code: string | undefined): ChangeOutcome {
  switch (code) {
    case undefined:
    case 'auth/email-already-in-use':
    case 'auth/email-already-exists':
      return 'sent'
    case 'auth/requires-recent-login':
    case 'auth/user-token-expired':
      return 'needs-password'
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
    case 'auth/invalid-login-credentials':
      return 'wrong-password'
    case 'auth/invalid-email':
    case 'auth/invalid-new-email':
    case 'auth/missing-new-email':
      return 'invalid'
    case 'auth/too-many-requests':
    case 'functions/resource-exhausted':
      return 'too-many'
    default:
      return 'failed'
  }
}

const EMPTY_NAME: NameParts = { first: '', others: '', paternal: '', maternal: '' }

/**
 * ONB-03 — Crear cuenta in three steps, as concept batch A draws it.
 *
 * Step 1 asks the email and a password that meets the four rules; nothing is
 * created yet. Step 2 asks the name in four fields and the one terms checkbox
 * (clickwrap); «Crear mi cuenta» creates the account with both. A refusal for
 * the address — taken or refused — goes back to step 1 with the same neutral
 * words either way (ADR-026). Step 3 waits for the confirmation link and moves
 * on by itself once Firebase says the email is confirmed; «Ahora no» keeps the
 * account. Email confirmation is never skipped.
 */
const SignUpPanel = forwardRef<SignUpPanelHandle, Props>(function SignUpPanel(
  { initialEmail = '', startOn = 'form', onSignIn, onForgot, onBack, onConfirmed, onNotNow, onSessionEnded, onStepChange, gate = false },
  ref,
) {
  const { firebaseUser, refreshFirebaseUser } = useAuthStore()
  const [view, setView] = useState<SignUpView>(startOn === 'verify' ? 'verify' : 'form')

  // Step 1
  const [email, setEmail] = useState(initialEmail)
  const [password, setPassword] = useState('')
  const [emailError, setEmailError] = useState<string | null>(null)
  const [passwordError, setPasswordError] = useState<string | null>(null)
  const [taken, setTaken] = useState(false)

  // Step 2
  const [parts, setParts] = useState<NameParts>(EMPTY_NAME)
  const [partErrors, setPartErrors] = useState<Partial<Record<NamePart, string>>>({})
  const [accepted, setAccepted] = useState(false)
  const [termsError, setTermsError] = useState<string | null>(null)
  const [createError, setCreateError] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [profileSaveFailed, setProfileSaveFailed] = useState(false)

  // Step 3
  const [created, setCreated] = useState(startOn === 'verify')
  const [sentTo, setSentTo] = useState<string>(() => (startOn === 'verify' ? firebaseUser?.email ?? '' : ''))
  const [changedTo, setChangedTo] = useState<string | null>(null)
  const [cooldown, setCooldown] = useState(0)
  const [sending, setSending] = useState(false)
  const [resendError, setResendError] = useState<string | null>(null)

  // Cámbialo
  const [newEmail, setNewEmail] = useState('')
  const [changeError, setChangeError] = useState<string | null>(null)
  const [needsPassword, setNeedsPassword] = useState(false)
  const [changePassword, setChangePassword] = useState('')
  const [changePasswordError, setChangePasswordError] = useState<string | null>(null)

  const creatingRef = useRef(false)
  creatingRef.current = creating

  function back() {
    if (view === 'name') setView('form')
    else if (view === 'change') setView('verify')
    else if (view === 'form') onBack?.()
  }
  useImperativeHandle(ref, () => ({ back, busy: () => creatingRef.current }))

  useEffect(() => {
    onStepChange?.(view)
  }, [view, onStepChange])

  // The resend countdown.
  useEffect(() => {
    if (cooldown <= 0) return
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000)
    return () => clearTimeout(t)
  }, [cooldown])

  // Step 3 checks by itself — every few seconds and whenever the tab comes
  // back (the link was likely opened in another tab or on the phone). No
  // "ya confirmé" button: people press it before opening the link.
  const confirmedRef = useRef(false)
  const onConfirmedRef = useRef(onConfirmed)
  onConfirmedRef.current = onConfirmed
  // Hostile review r1: the name is written only once the email is confirmed
  // (whoever typed an address has not proved it is hers before that), and a
  // pending change waits for the new address — the old address's own link
  // still confirms the old address.
  const nameRef = useRef('')
  nameRef.current = fullNameFrom(parts)
  const changedToRef = useRef<string | null>(null)
  changedToRef.current = changedTo
  // Hostile review r2: only the account this window created (or was opened
  // for) is ever confirmed or renamed — auth is shared across tabs. And while
  // «Cambia tu correo» is open, the old address does not count either.
  const createdUidRef = useRef<string | null>(startOn === 'verify' ? firebaseUser?.uid ?? null : null)
  const viewRef = useRef(view)
  viewRef.current = view
  const waiting = created && (view === 'verify' || view === 'change')
  useEffect(() => {
    if (!waiting) return
    let cancelled = false
    const check = async () => {
      if (confirmedRef.current) return
      try {
        const fresh = await refreshFirebaseUser()
        if (cancelled || confirmedRef.current || !fresh) return
        // Bound on the first look when creation did not say (a failed profile save).
        if (!createdUidRef.current) createdUidRef.current = fresh.uid
        if (fresh.uid !== createdUidRef.current || !fresh.emailVerified) return
        if (viewRef.current === 'change') return
        const pending = changedToRef.current
        if (pending && (fresh.email ?? '').toLowerCase() !== pending.toLowerCase()) return
        confirmedRef.current = true
        if (nameRef.current) {
          try {
            await authService.updateUserName(fresh.uid, nameRef.current)
          } catch {
            // Not a reason to hold her: the name is asked again where it is needed.
          }
        }
        // The security rules read the token's claim: make it current now.
        try {
          await authService.refreshSession()
        } catch {
          // The next request refreshes it anyway.
        }
        onConfirmedRef.current(fresh.uid)
      } catch {
        // Keep checking; a session that ended is handled below.
      }
    }
    void check()
    const interval = setInterval(check, CONFIRM_POLL_MS)
    const onVisible = () => {
      if (document.visibilityState === 'visible') void check()
    }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('focus', onVisible)
    return () => {
      cancelled = true
      clearInterval(interval)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('focus', onVisible)
    }
  }, [waiting, refreshFirebaseUser])

  // Opening the change-of-email link ends every session of the account
  // (measured on staging 2026-10-24): she signs in again with the new address.
  const endedRef = useRef(false)
  useEffect(() => {
    if (!created || firebaseUser || endedRef.current || confirmedRef.current) return
    endedRef.current = true
    onSessionEnded?.(changedTo)
  }, [created, firebaseUser, changedTo, onSessionEnded])

  // ---------- Step 1 ----------
  function onContinue(e: React.FormEvent) {
    e.preventDefault()
    const badEmail = looksLikeEmail(email) ? null : C.invalidEmail
    // Passwords are never trimmed: a space is a character.
    const weak = passwordNeedsSentence(password)
    setEmailError(badEmail)
    setPasswordError(weak)
    if (badEmail || weak) return
    setView('name')
  }

  // ---------- Step 2 ----------
  function setPart(key: NamePart, value: string) {
    setParts((p) => ({ ...p, [key]: value }))
    setPartErrors((errs) => ({ ...errs, [key]: undefined }))
  }

  async function onCreate(e: React.FormEvent) {
    e.preventDefault()
    if (creating) return
    const errs = nameFieldErrors(parts)
    setPartErrors(errs)
    setTermsError(accepted ? null : C.termsMissing)
    setCreateError(null)
    if (Object.keys(errs).length > 0 || !accepted) return
    const address = email.trim()
    setCreating(true)
    try {
      createdUidRef.current = await createEmailAccount(address, password, { termsAccepted: true })
      setCreated(true)
      setSentTo(address)
      setView('verify')
    } catch (err) {
      if (isProfileSaveFailure(err)) {
        // The account exists; only its profile is missing. The retry saves it
        // (with the name and the acceptance) and sends the link.
        setCreated(true)
        setSentTo(address)
        setProfileSaveFailed(true)
        setView('verify')
        return
      }
      const outcome = signUpOutcome(codeOf(err))
      if (outcome === 'neutral') {
        setTaken(true)
        setView('form')
      } else if (outcome === 'weak') {
        setPasswordError(passwordNeedsSentence(password) ?? C.failed)
        setView('form')
      } else {
        setCreateError(outcome === 'too-many' ? C.tooMany : outcome === 'network' ? C.network : C.failed)
      }
    } finally {
      setCreating(false)
    }
  }

  // ---------- Step 3 ----------
  // «Te enviamos otro enlace.» (w-verifyemail-resent): the page's toasts sit
  // under an open window's backdrop, so inside the window the toast is drawn
  // in the window's own layer, bottom-centre as drawn (design review r1 #1).
  const rootRef = useRef<HTMLDivElement>(null)
  const [resentShown, setResentShown] = useState(false)
  useEffect(() => {
    if (!resentShown) return
    const t = setTimeout(() => setResentShown(false), 3500)
    return () => clearTimeout(t)
  }, [resentShown])
  function showResent() {
    if (rootRef.current?.closest('dialog')) setResentShown(true)
    else accountToast(C.resent)
  }

  const shownAddress = changedTo ?? sentTo
  const ownPassword = changePassword || password

  async function onResend() {
    if (sending || cooldown > 0) return
    setSending(true)
    setResendError(null)
    try {
      if (changedTo) {
        // The link waiting is the change-of-email one: send that again, to the new address.
        try {
          await authService.requestEmailChange(changedTo, ownPassword || undefined)
        } catch (err) {
          if (changeOutcome(codeOf(err)) !== 'sent') throw err
        }
      } else {
        await authService.sendEmailVerificationToCurrentUser()
      }
      showResent()
      setCooldown(RESEND_COOLDOWN_SECONDS)
    } catch (err) {
      setResendError(getEmailResendError(err).message)
    } finally {
      setSending(false)
    }
  }

  function openChange() {
    setNewEmail('')
    setChangeError(null)
    setChangePasswordError(null)
    setView('change')
  }

  async function onSendChange(e: React.FormEvent) {
    e.preventDefault()
    if (sending) return
    const next = newEmail.trim().toLowerCase()
    const invalid = validateNewEmail(shownAddress || firebaseUser?.email, next)
    setChangeError(invalid)
    setChangePasswordError(null)
    if (invalid) return
    if (needsPassword && !ownPassword) {
      setChangePasswordError(EMAIL_CHANGE_COPY.needsPassword)
      return
    }
    setSending(true)
    try {
      let outcome: ChangeOutcome = 'sent'
      try {
        // The password she chose on step 1 proves it is her (the drawing has
        // no field); Firebase may also want it for a recent sign-in.
        await authService.requestEmailChange(next, ownPassword || undefined)
      } catch (err) {
        outcome = changeOutcome(codeOf(err))
      }
      if (outcome === 'sent') {
        rememberPendingEmailChange(next)
        changedToRef.current = next
        setChangedTo(next)
        setResendError(null)
        setView('verify')
      } else if (outcome === 'needs-password') {
        setNeedsPassword(true)
        setChangePasswordError(EMAIL_CHANGE_COPY.needsPassword)
      } else if (outcome === 'wrong-password') {
        setNeedsPassword(true)
        setChangePasswordError(EMAIL_CHANGE_COPY.wrongPassword)
      } else if (outcome === 'invalid') {
        setChangeError(EMAIL_CHANGE_COPY.invalidEmail)
      } else {
        setChangeError(outcome === 'too-many' ? C.tooMany : EMAIL_CHANGE_COPY.failed)
      }
    } finally {
      setSending(false)
    }
  }

  const onProfileSaved = useCallback(() => {
    setProfileSaveFailed(false)
    setView('verify')
  }, [])

  // ---------- Views ----------
  const dialog = rootRef.current?.closest('dialog') ?? null
  return (
    <div ref={rootRef}>
      {renderView()}
      {resentShown && dialog && createPortal(
        <div role="status" className="fixed left-1/2 top-6 z-[60] sm:bottom-8 sm:top-auto flex -translate-x-1/2 items-center gap-2.5 whitespace-nowrap rounded-[14px] bg-ink px-[22px] py-3.5 font-sans text-[15px] text-white shadow-large">
          <Check className="h-5 w-5 shrink-0" strokeWidth={2.4} aria-hidden="true" />
          {C.resent}
        </div>,
        dialog,
      )}
    </div>
  )

  function renderView() {
  if (view === 'change') {
    return (
      <form onSubmit={onSendChange} noValidate>
        <h2 className="mt-2 font-serif text-[22px] font-normal leading-snug text-ink">{C.changeTitle}</h2>
        <p className="mt-1 font-sans text-base text-ink-secondary">{C.changeLine}</p>
        <div className="mt-4 space-y-3.5">
          <Input
            label={C.email}
            type="email"
            autoComplete="email"
            autoFocus
            value={newEmail}
            error={changeError ?? undefined}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => { setNewEmail(e.target.value); setChangeError(null) }}
          />
          {needsPassword && !password && (
            <Input
              label={C.changePassword}
              type="password"
              autoComplete="current-password"
              revealToggle
              value={changePassword}
              error={changePasswordError ?? undefined}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => { setChangePassword(e.target.value); setChangePasswordError(null) }}
            />
          )}
        </div>
        {changePasswordError && (!needsPassword || password) && (
          <p role="alert" className="mt-3 text-sm text-error-strong">{changePasswordError}</p>
        )}
        <div className="mt-6 flex gap-2.5">
          <Button type="button" variant="ghost" className="flex-1" onClick={() => setView('verify')}>{C.cancel}</Button>
          <Button type="submit" variant="main" isLoading={sending} className="flex-1">{C.sendLink}</Button>
        </div>
      </form>
    )
  }

  if (view === 'verify') {
    if (profileSaveFailed) {
      return (
        <div className="pt-2">
          <ProfileSaveRetry onDone={onProfileSaved} />
        </div>
      )
    }
    return (
      <div>
        <div className="mt-3 flex flex-col items-center gap-2.5 text-center">
          <div className="flex h-[76px] w-[76px] items-center justify-center rounded-full bg-green-soft">
            <MailCheck className="h-[38px] w-[38px] text-secondary" strokeWidth={1.8} aria-hidden="true" />
          </div>
          {gate ? (
            <>
              <h2 className="font-serif text-[22px] font-normal leading-snug text-ink">{CONTACT_STATES_COPY.gateTitle}</h2>
              <p className="font-sans text-base text-ink-secondary">
                {CONTACT_STATES_COPY.gateLead} <span className="font-medium text-ink [overflow-wrap:anywhere]">{shownAddress}</span>.
              </p>
            </>
          ) : (
            <>
              <h2 className="font-serif text-[22px] font-normal leading-snug text-ink">{C.verifyTitle}</h2>
              <p className="font-sans text-base text-ink-secondary">
                {C.verifyLead} <span className="font-medium text-ink">{shownAddress}</span>. {C.verifyRest}
              </p>
              <p className="font-sans text-sm text-ink-secondary">{C.spam}</p>
            </>
          )}
        </div>
        {resendError && <p role="alert" className="mt-3 text-center text-sm text-error-strong">{resendError}</p>}
        <Button type="button" variant="main" className="mt-6 w-full" onClick={onResend} disabled={cooldown > 0} isLoading={sending}>
          {cooldown > 0 ? C.resendIn(cooldown) : C.resend}
        </Button>
        <div className="mt-3 flex flex-wrap items-center justify-center gap-x-1.5 font-sans text-[15px]">
          <span className="text-ink-secondary">{C.notYours}</span>
          <button
            type="button"
            onClick={openChange}
            className="inline-flex min-h-11 items-center font-medium text-secondary hover:text-green-d focus:outline-none focus-visible:underline"
          >
            {C.change}
          </button>
        </div>
        {!gate && <button
          type="button"
          onClick={onNotNow}
          className="mx-auto flex min-h-11 items-center font-sans text-[15px] font-medium text-ink hover:text-ink-secondary focus:outline-none focus-visible:underline"
        >
          {C.notNow}
        </button>}
      </div>
    )
  }

  if (view === 'name') {
    const field = (key: NamePart, label: string, extra: Partial<React.ComponentProps<typeof Input>> = {}) => (
      <Input
        id={`signup-${key}`}
        label={label}
        autoComplete={key === 'first' ? 'given-name' : key === 'others' ? 'additional-name' : 'family-name'}
        autoCapitalize="words"
        autoCorrect="off"
        spellCheck={false}
        value={parts[key]}
        error={partErrors[key]}
        onChange={(e: React.ChangeEvent<HTMLInputElement>) => setPart(key, e.target.value)}
        {...extra}
      />
    )
    return (
      <form onSubmit={onCreate} noValidate>
        <h2 className="font-serif text-[28px] font-normal leading-tight text-ink">{C.nameTitle}</h2>
        <p className="mt-1.5 font-sans text-base text-ink-secondary">{C.nameLine}</p>
        <div className="mt-5 grid grid-cols-1 items-start gap-3.5 sm:grid-cols-2">
          {field('first', C.first, { autoFocus: true })}
          <div className="w-full">
            {/* «· opcional» in plain type after the label, as drawn. */}
            <label htmlFor="signup-others" className="mb-1.5 block font-sans text-xs font-medium uppercase text-secondary">
              {C.others}{' '}
              <span className="font-normal normal-case tracking-normal text-ink-secondary">· {C.optional}</span>
            </label>
            {field('others', '', { placeholder: C.othersPlaceholder })}
          </div>
          {field('paternal', C.paternal)}
          {field('maternal', C.maternal)}
        </div>
        <div className="mt-5">
          <TermsCheckbox checked={accepted} onChange={(v) => { setAccepted(v); if (v) setTermsError(null) }} error={termsError} short />
        </div>
        {createError && <p role="alert" className="mt-3 text-sm text-error-strong">{createError}</p>}
        <Button type="submit" variant="main" isLoading={creating} className="mt-6 w-full">{C.create}</Button>
      </form>
    )
  }

  // Step 1 — w-signup, or w-signup-taken after a refusal for the address.
  return (
    <form onSubmit={onContinue} noValidate>
      <h2 className="font-serif text-[28px] font-normal leading-tight text-ink">{C.title}</h2>
      <p className="mt-1.5 font-sans text-base text-ink-secondary">{C.line}</p>
      <div className="mt-5 space-y-3.5">
        <Input
          label={C.email}
          type="email"
          autoComplete="email"
          autoFocus={!initialEmail}
          value={email}
          error={emailError ?? undefined}
          onChange={(e: React.ChangeEvent<HTMLInputElement>) => { setEmail(e.target.value); setTaken(false); setEmailError(null) }}
        />
        {!taken && (
          <Input
            label={C.password}
            type="password"
            autoComplete="new-password"
            autoFocus={Boolean(initialEmail)}
            revealToggle
            value={password}
            error={passwordError ?? undefined}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => { setPassword(e.target.value); setPasswordError(null) }}
          />
        )}
      </div>

      {taken ? (
        <>
          <div role="alert" className="mt-3.5 flex items-start gap-2 rounded-[14px] bg-red-soft px-3.5 py-3 text-error-strong">
            <CircleAlert className="mt-px h-[18px] w-[18px] shrink-0" strokeWidth={2} aria-hidden="true" />
            <span className="font-sans text-[15px] font-medium">{C.taken}</span>
          </div>
          <div className="mt-3.5 rounded-2xl px-4 inset-ring-1 inset-ring-border">
            <button
              type="button"
              onClick={() => onSignIn(email.trim() || null)}
              className="flex min-h-[60px] w-full items-center gap-3 py-2 text-left focus:outline-none focus-visible:underline"
            >
              <LogIn className="h-5 w-5 shrink-0 text-ink" aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="block font-sans text-sm text-ink-secondary">{C.haveAccount}</span>
                <span className="block font-sans text-[15.5px] font-medium text-secondary">{C.enterWithEmail}</span>
              </span>
              <ChevronRight className="h-5 w-5 shrink-0 text-ink-secondary" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onForgot(email.trim())}
              className="flex min-h-[56px] w-full items-center gap-3 border-t border-border py-2 text-left font-sans text-[15.5px] font-medium text-secondary focus:outline-none focus-visible:underline"
            >
              <KeyRound className="h-5 w-5 shrink-0 text-ink" aria-hidden="true" />
              <span className="min-w-0 flex-1">{C.forgot}</span>
              <ChevronRight className="h-5 w-5 shrink-0 text-ink-secondary" aria-hidden="true" />
            </button>
          </div>
          <p className="mt-2.5 font-sans text-sm text-ink-secondary">{C.socialHint}</p>
        </>
      ) : (
        <>
          <div className="mt-3">
            <PasswordRuleList password={password} />
          </div>
          <Button type="submit" variant="main" className="mt-6 w-full">{C.continue}</Button>
          <div className="mt-3 flex flex-wrap items-center justify-center gap-x-1.5 font-sans text-[15px]">
            <span className="text-ink-secondary">{C.haveAccount}</span>
            <button
              type="button"
              onClick={() => onSignIn(email.trim() || null)}
              className="inline-flex min-h-11 items-center font-medium text-secondary hover:text-green-d focus:outline-none focus-visible:underline"
            >
              {C.enter}
            </button>
          </div>
        </>
      )}
    </form>
  )
  }
})

export default SignUpPanel
