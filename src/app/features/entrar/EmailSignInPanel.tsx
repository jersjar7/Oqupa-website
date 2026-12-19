import { forwardRef, useImperativeHandle, useState } from 'react'
import { ArrowLeft, ChevronRight, KeyRound, UserPlus } from 'lucide-react'
import { authService } from '@/services/authService'
import { Input } from '@/app/components/ui'
import Button from '@/app/components/ui/Button'
import { getLoginAuthError } from '@/lib/authErrors'
import { emailEntryOutcome } from '@/app/features/auth/pipelineOrder'
import ForgotPanel from './ForgotPanel'
import { EMAIL_SIGNIN_COPY as C, codeOf, looksLikeEmail } from './emailSignIn'
import ErrorLine from '@/app/components/ui/ErrorLine'

export type EmailPanelView = 'email' | 'forgot'

export interface EmailSignInPanelHandle {
  /** Atrás: from Olvidé mi contraseña back to the email step; from there, `onBack`. */
  back: () => void
}

interface Props {
  /** Signed in: the caller decides where she lands (the same rules as Google). */
  onSignedIn: (uid: string) => void
  /** «Crear cuenta» (null) or «Crear mi cuenta con este correo» (the address typed). */
  onCreateAccount: (email: string | null) => void
  /** Atrás from the email step. */
  onBack?: () => void
  /** Draws its own Atrás row (a page); in a window the window's header has it. */
  ownBack?: boolean
  initialEmail?: string
  /** One line over the fields, e.g. after a change of email. */
  notice?: string | null
  startOn?: EmailPanelView
  headingLevel?: 'h1' | 'h2'
}

/**
 * ONB-02 — «Usar mi correo» (w-email) and the neutral mismatch
 * (w-email-nomatch), with Olvidé mi contraseña behind its link.
 *
 * ADR-026: a wrong password and an address with no account read exactly the
 * same — «El correo y la contraseña no coinciden.» — and both ways forward
 * are offered: create an account with this address, or recover the password.
 * Signing in never skips the account's steps: the caller sends an unfinished
 * account through /app/verify.
 */
const EmailSignInPanel = forwardRef<EmailSignInPanelHandle, Props>(function EmailSignInPanel(
  { onSignedIn, onCreateAccount, onBack, ownBack = false, initialEmail = '', notice = null, startOn = 'email', headingLevel = 'h2' },
  ref,
) {
  const [view, setView] = useState<EmailPanelView>(startOn)
  const [email, setEmail] = useState(initialEmail)
  const [password, setPassword] = useState('')
  const [emailError, setEmailError] = useState<string | null>(null)
  const [passwordError, setPasswordError] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [mismatch, setMismatch] = useState(false)
  const [busy, setBusy] = useState(false)
  const Heading = headingLevel

  function back() {
    if (view !== 'email') {
      setView('email')
      return
    }
    onBack?.()
  }
  useImperativeHandle(ref, () => ({ back }))

  function clearAnswers() {
    setFormError(null)
    setMismatch(false)
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (busy) return
    const address = email.trim()
    const badEmail = looksLikeEmail(address) ? null : C.invalidEmail
    // Passwords are never trimmed: a space is a character.
    const noPassword = password ? null : C.noPassword
    setEmailError(badEmail)
    setPasswordError(noPassword)
    clearAnswers()
    if (badEmail || noPassword) return
    setBusy(true)
    try {
      const user = await authService.loginWithEmailAndPassword(address, password)
      onSignedIn(user.uid)
    } catch (err) {
      if (emailEntryOutcome(codeOf(err)) === 'offer-create-or-recover') {
        setMismatch(true)
        return
      }
      setFormError(getLoginAuthError(err).message)
    } finally {
      setBusy(false)
    }
  }

  const backRow = ownBack && onBack ? (
    <div className="mb-2 flex h-8 items-center">
      <button
        type="button"
        onClick={back}
        aria-label="Atrás"
        className="-ml-1.5 flex h-11 w-11 items-center justify-center rounded-lg text-ink hover:bg-black/5 focus:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
      >
        <ArrowLeft className="h-6 w-6" aria-hidden="true" />
      </button>
    </div>
  ) : null

  if (view === 'forgot') {
    return (
      <div>
        {ownBack && (
          <div className="mb-2 flex h-8 items-center">
            <button type="button" onClick={back} aria-label="Atrás" className="-ml-1.5 flex h-11 w-11 items-center justify-center rounded-lg text-ink hover:bg-black/5 focus:outline-none focus-visible:ring-2 focus-visible:ring-secondary">
              <ArrowLeft className="h-6 w-6" aria-hidden="true" />
            </button>
          </div>
        )}
        <ForgotPanel
          initialEmail={email.trim()}
          headingLevel={headingLevel}
          onBackToSignIn={(typed) => {
            setEmail(typed)
            setPassword('')
            clearAnswers()
            setView('email')
          }}
        />
      </div>
    )
  }

  const openForgot = () => {
    clearAnswers()
    setEmailError(null)
    setPasswordError(null)
    setView('forgot')
  }

  return (
    <form onSubmit={onSubmit} noValidate>
      {backRow}
      <Heading className="font-serif text-[28px] font-normal leading-tight text-ink">{C.title}</Heading>
      {notice && <p className="mt-2 font-sans text-base text-ink-secondary">{notice}</p>}
      <div className="mt-5 space-y-3.5">
        <Input
          label={C.email}
          type="email"
          autoComplete="email"
          autoFocus={!initialEmail}
          value={email}
          error={emailError ?? undefined}
          errorIcon
          onChange={(e: React.ChangeEvent<HTMLInputElement>) => { setEmail(e.target.value); setMismatch(false) }}
        />
        <Input
          label={C.password}
          type="password"
          autoComplete="current-password"
          autoFocus={Boolean(initialEmail)}
          revealToggle
          value={password}
          error={(mismatch ? C.mismatch : passwordError) ?? undefined}
          errorIcon
          onChange={(e: React.ChangeEvent<HTMLInputElement>) => { setPassword(e.target.value); setMismatch(false) }}
        />
      </div>

      {mismatch ? (
        <>
          <div className="mt-4 rounded-2xl px-4 inset-ring-1 inset-ring-border">
            <button
              type="button"
              onClick={() => onCreateAccount(email.trim())}
              className="flex min-h-[60px] w-full items-center gap-3 py-2 text-left focus:outline-none focus-visible:underline"
            >
              <UserPlus className="h-5 w-5 shrink-0 text-ink" aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="block font-sans text-sm text-ink-secondary">{C.firstTime}</span>
                <span className="block font-sans text-[15.5px] font-medium text-secondary">{C.createHere}</span>
              </span>
              <ChevronRight className="h-5 w-5 shrink-0 text-ink-secondary" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={openForgot}
              className="flex min-h-[56px] w-full items-center gap-3 border-t border-border py-2 text-left font-sans text-[15.5px] font-medium text-secondary focus:outline-none focus-visible:underline"
            >
              <KeyRound className="h-5 w-5 shrink-0 text-ink" aria-hidden="true" />
              <span className="min-w-0 flex-1">{C.forgotLink}</span>
              <ChevronRight className="h-5 w-5 shrink-0 text-ink-secondary" aria-hidden="true" />
            </button>
          </div>
          <p className="mt-2.5 font-sans text-sm text-ink-secondary">{C.socialHint}</p>
        </>
      ) : (
        <button
          type="button"
          onClick={openForgot}
          className="mt-3 inline-flex min-h-11 items-center font-sans text-[15px] font-medium text-secondary hover:text-green-d focus:outline-none focus-visible:underline"
        >
          {C.forgotLink}
        </button>
      )}

      {formError && <ErrorLine className="mt-3">{formError}</ErrorLine>}

      <Button type="submit" variant="main" isLoading={busy} className="mt-5 w-full">{C.enter}</Button>

      {!mismatch && (
        <div className="mt-3 flex flex-wrap items-center justify-center gap-x-1.5 font-sans text-[15px]">
          <span className="text-ink-secondary">{C.firstTime}</span>
          <button
            type="button"
            onClick={() => onCreateAccount(null)}
            className="inline-flex min-h-11 items-center font-medium text-secondary hover:text-green-d focus:outline-none focus-visible:underline"
          >
            {C.create}
          </button>
        </div>
      )}
    </form>
  )
})

export default EmailSignInPanel
