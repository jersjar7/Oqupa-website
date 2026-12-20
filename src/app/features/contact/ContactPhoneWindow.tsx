// DISC-21 — «Tu celular» and the code in one field, over the listing (board
// w-phone1, w-phone2; ADR-056 for "¿No te llegó el código?" after a minute).
//
// Only for a signed-in account whose email is already confirmed and that has
// a name (contactStepFor): everything else still goes through the account
// pipeline, so the email link is never skipped.
//
// The same Firebase calls as the pipeline's phone step (AuthPipelinePage):
// the number is LINKED to the signed-in account (authService.verifyPhoneCode
// — never a new phone sign-in), saved as the WhatsApp number, the profile is
// refreshed, and only then does the page ask the server for the contact
// again. The server, not this window, decides whether the phone is there.
import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, Clock, Smartphone } from 'lucide-react'
import Modal from '@/app/components/ui/Modal'
import { Button } from '@/app/components/ui'
import StepHeader from '@/app/components/ui/StepHeader'
import PhoneField, { formatPhoneDigits, validatePhone } from '@/app/components/ui/PhoneField'
import CodeField, { type CodeStatus } from '@/app/components/ui/CodeField'
import { FOCUS_RING } from '@/app/components/ui/states'
import { authService } from '@/services/authService'
import { useAuthStore } from '@/stores/authStore'
import { getPhoneAuthError } from '@/lib/authErrors'
import { reportPhoneStepFailure } from '@/services/phoneStepFailures'
import { CONTACT_GATE_STEPS, logContactGateStep } from '@/app/features/listings/contactFunnel'
import { SUPPORT_WHATSAPP_URL } from '@/app/features/help/HelpOptions'
import { usePhoneContact } from '@/app/features/phoneContact/phoneContact'
import PhonePageShell from '@/app/features/phoneContact/PhonePageShell'
import { CONTACT_STATES_COPY as S, codeTroubleFor, maskedEmailOf, takenLine } from './contactPathStates'

const RECAPTCHA_ID = 'contact-phone-recaptcha'
/** As the pipeline: a wait between SMS sends, kept across Cambiar número (hostile review DISC-21 #2). */
export const RESEND_SECONDS = 30

const errorCode = (err: unknown) =>
  err && typeof err === 'object' && 'code' in err ? String((err as { code: unknown }).code) : ''

export default function ContactPhoneWindow({
  open,
  onClose,
  onVerified,
  forcePhone = false,
  states = false,
  onUseOtherAccount,
}: {
  open: boolean
  onClose: () => void
  /** The phone is linked and the profile refreshed: ask for the contact again. */
  onVerified: () => void
  /** The server found no phone linked although our record says verified. */
  forcePhone?: boolean
  /** ONB-04 (switch webContactStates): the code's drawn states — expired, too many tries, taken. */
  states?: boolean
  /** ONB-04, w-phone-taken: «Entrar con esa cuenta» — the page signs out and opens Entrar. */
  onUseOtherAccount?: () => void
}) {
  const { firebaseUser, user, refreshUser } = useAuthStore()
  // VAR-08 (switch phoneContact): on a phone the two steps are pages, as drawn.
  const pageNow = usePhoneContact()
  // Fixed while the window is open: turning the phone sideways must not swap the
  // page for the sheet under a running step (the reCAPTCHA is armed in one of them).
  const pageMode = useRef(pageNow)
  if (!open) pageMode.current = pageNow
  const page = pageMode.current
  const [step, setStep] = useState<'phone' | 'code'>('phone')
  const [digits, setDigits] = useState('')
  const [submitCount, setSubmitCount] = useState(0)
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState<{ message: string; hint?: string } | null>(null)
  const [cooldown, setCooldown] = useState(0)
  const [verificationId, setVerificationId] = useState<string | null>(null)
  const [status, setStatus] = useState<CodeStatus>('idle')
  const [verifyError, setVerifyError] = useState<{ message: string; hint?: string } | null>(null)
  // The number linked but the profile not saved: finished without a code
  // (the code is spent), as Ajustes' Cambiar celular (hostile review DISC-21 r2 #5).
  // `mark`: the profile's "confirmed" mark failed too, after the link (r3 #2).
  const [savePending, setSavePending] = useState<{ mark: boolean } | null>(null)
  // Closed while "Listo" shows: the contact is not asked for (hostile review DISC-21 #5).
  const openRef = useRef(open)
  openRef.current = open
  // A new window each time it opens: the first step, nothing typed.
  const [codeKey, setCodeKey] = useState(0)
  // ONB-04: the number is on another finished account (w-phone-taken), and
  // that account's masked address when the server names it.
  const [taken, setTaken] = useState<{ maskedEmail: string | null } | null>(null)

  useEffect(() => {
    if (!open) return
    setStep('phone')
    setSendError(null)
    setVerifyError(null)
    setStatus('idle')
    setVerificationId(null)
    setSavePending(null)
    setTaken(null)
  }, [open])

  // The invisible reCAPTCHA Firebase needs to send an SMS, on the phone step.
  useEffect(() => {
    if (!open || step !== 'phone') return
    // After the dialog is in the page, so the container exists.
    const t = setTimeout(() => {
      try {
        authService.initializeRecaptcha(RECAPTCHA_ID)
      } catch {
        // Sending will say what went wrong.
      }
    }, 0)
    return () => clearTimeout(t)
  }, [open, step])
  useEffect(() => () => authService.cleanupRecaptcha(), [])
  useEffect(() => {
    if (cooldown <= 0) return
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000)
    return () => clearTimeout(t)
  }, [cooldown])

  const fullNumber = `+51${digits}`

  // `again`: ONB-04's «Enviar otro código» on the code step, to the same
  // number; a refusal goes back to the number step and says why there.
  async function send(again = false) {
    if (sending || cooldown > 0) return
    if (!again) setSubmitCount((n) => n + 1)
    if (validatePhone(digits)) return
    setSendError(null)
    setSending(true)
    if (again) {
      // The verifier the last send used is spent; the number step would arm
      // a fresh one, so this send from the code step does too (hostile r1 #2).
      authService.cleanupRecaptcha()
      try {
        authService.initializeRecaptcha(RECAPTCHA_ID)
      } catch {
        // Sending says what went wrong.
      }
    }
    try {
      const id = await authService.sendPhoneVerificationCode(fullNumber)
      logContactGateStep(CONTACT_GATE_STEPS.phoneCodeSent)
      setVerificationId(id)
      setCooldown(RESEND_SECONDS)
      setStatus('idle')
      setVerifyError(null)
      setTaken(null)
      setCodeKey((k) => k + 1)
      setStep('code')
    } catch (err) {
      const info = getPhoneAuthError(err, 'send')
      if (again) backToNumber()
      setSendError({ message: info.message, hint: info.recoveryHint })
      const code = errorCode(err)
      void reportPhoneStepFailure({ code, step: 'send' })
      if (code === 'auth/captcha-check-failed' || code === 'auth/missing-client-identifier') {
        authService.cleanupRecaptcha()
        try {
          authService.initializeRecaptcha(RECAPTCHA_ID)
        } catch {
          // The next press says what went wrong.
        }
      }
    } finally {
      setSending(false)
    }
  }

  // The profile's copy of the number. The person's contact time and note are
  // kept: an existing seller confirming again must not lose them (r2 #5).
  async function saveProfile(mark = false) {
    if (firebaseUser) {
      if (mark) await authService.markPhoneVerified()
      const prev = user?.contactInfo
      await authService.updateUserContactInfo(firebaseUser.uid, {
        // What the account holds, never what is typed now (r3 #1).
        whatsappPhoneNumber: authService.linkedPhone() ?? fullNumber,
        countryCode: 'peru',
        preferredContactTimeSlot: prev?.preferredContactTimeSlot ?? 'anytime',
        ...(prev?.additionalContactNotes ? { additionalContactNotes: prev.additionalContactNotes } : {}),
      })
    }
    await refreshUser()
  }

  async function finishSave() {
    if (status === 'checking') return
    setStatus('checking')
    setVerifyError(null)
    try {
      await saveProfile(savePending?.mark ?? false)
      setSavePending(null)
      setStatus('right')
    } catch {
      setStatus('idle')
      setVerifyError({ message: 'Tu celular quedó confirmado, pero no pudimos guardarlo.', hint: 'Revisa tu conexión y toca Reintentar.' })
    }
  }

  async function check(code: string) {
    if (!verificationId || status === 'checking') return
    if (savePending) return finishSave()
    setStatus('checking')
    setVerifyError(null)
    try {
      await authService.verifyPhoneCode(verificationId, code)
      logContactGateStep(CONTACT_GATE_STEPS.phoneVerified)
    } catch (err) {
      // Linked on the account, but the profile's mark failed after it: no new code (as Ajustes).
      if (!errorCode(err).startsWith('auth/') && authService.linkedPhone() === fullNumber) {
        setSavePending({ mark: true })
        setStatus('idle')
        setVerifyError({ message: 'Tu celular quedó confirmado, pero no pudimos guardarlo.', hint: 'Revisa tu conexión y toca Reintentar.' })
        return
      }
      return verifyFailed(err)
    }
    try {
      await saveProfile()
      setStatus('right') // → CodeField shows "Listo", then onSuccessShown
    } catch {
      setSavePending({ mark: false })
      setStatus('idle')
      setVerifyError({ message: 'Tu celular quedó confirmado, pero no pudimos guardarlo.', hint: 'Revisa tu conexión y toca Reintentar.' })
    }
  }

  function verifyFailed(err: unknown) {
    const c = errorCode(err)
    void reportPhoneStepFailure({ code: c, step: 'verify' })
    const trouble = states ? codeTroubleFor(c) : null
    if (c === 'auth/invalid-verification-code') {
      setStatus('wrong')
    } else if (trouble === 'expired' || trouble === 'locked') {
      // B27 / B28: the field says it; the window offers the ways forward.
      setStatus(trouble)
    } else if (trouble === 'taken') {
      setStatus('idle')
      setTaken({ maskedEmail: maskedEmailOf(err) })
    } else {
      setStatus('idle')
      const info = getPhoneAuthError(err, 'verify')
      setVerifyError({ message: info.message, hint: info.recoveryHint })
    }
  }

  function backToNumber() {
    // A pending save never carries over to another number (r3 #1).
    setSavePending(null)
    setTaken(null)
    setStep('phone')
    setStatus('idle')
    setVerifyError(null)
    setVerificationId(null)
  }

  const content = (
    <>
      {!page && step === 'code' && !taken && (
        <button
          type="button"
          onClick={backToNumber}
          // On the close button's row, not a row of its own (design review DISC-21 #4).
          className={`relative -ml-1 -mt-10 mb-2 flex w-fit min-h-10 items-center gap-1.5 rounded-lg px-1 font-sans text-[15px] font-medium text-secondary hover:text-green-d ${FOCUS_RING}`}
        >
          <ArrowLeft aria-hidden="true" className="h-[18px] w-[18px]" /> Atrás
        </button>
      )}
      {!page && <StepHeader title="Entrar" current={step === 'phone' ? 1 : 2} total={2} />}

      {step === 'phone' ? (
        <form
          noValidate
          className={page ? 'flex flex-1 flex-col' : undefined}
          onSubmit={(e) => { e.preventDefault(); void send() }}
        >
          <h2 className={`${page ? 'mt-8' : 'mt-5'} font-serif text-[28px] font-normal leading-[34px] text-ink`}>¿Cuál es tu celular?</h2>
          <p className="mt-1.5 font-sans text-base leading-6 text-ink-secondary">
            {forcePhone
              ? 'Confírmalo otra vez con un código por SMS. Tu número nunca aparece en público.'
              : page
                ? 'Te enviamos un código por SMS para confirmar que eres tú. Tu número nunca aparece en público.'
                : 'Te enviamos un código por SMS. Tu número nunca aparece en público.'}
          </p>
          <div className="mt-5">
            <PhoneField
              label="Tu celular"
              value={digits}
              onValueChange={(d) => { setDigits(d); setSendError(null) }}
              submitCount={submitCount}
              chip={page}
              autoFocus
            />
          </div>
          {sendError && (
            <div role="alert" className="mt-3 font-sans text-[15px] leading-5">
              <p className="text-error-strong">{sendError.message}</p>
              {sendError.hint && <p className="mt-1 text-ink-secondary">{sendError.hint}</p>}
            </div>
          )}
          <Button type="submit" variant="main" className={`${page ? 'mt-auto pt-0' : 'mt-5'} w-full`} isLoading={sending} disabled={sending || cooldown > 0}>
            {cooldown > 0 ? `Espera ${cooldown} s` : 'Enviar código'}
          </Button>
        </form>
      ) : taken ? (
        <TakenView
          digitsShown={formatPhoneDigits(digits)}
          maskedEmail={taken.maskedEmail}
          onUseThatAccount={() => onUseOtherAccount?.()}
          onUseAnotherNumber={() => {
            backToNumber()
            setDigits('')
            setSubmitCount(0)
          }}
        />
      ) : (
        <div>
          <h2 className={`${page ? 'mt-8' : 'mt-5'} font-serif text-[28px] font-normal leading-[34px] text-ink`}>Escribe el código</h2>
          <p className="mt-1.5 font-sans text-base leading-6 text-ink-secondary">
            Lo enviamos al <b className="font-medium whitespace-nowrap text-ink">+51 {formatPhoneDigits(digits)}</b>.
          </p>
          <div className="mt-5">
            <CodeField
              key={codeKey}
              status={status}
              wide
              bare={page}
              autoFocus
              onComplete={(code) => { void check(code) }}
              onInput={() => { if (status === 'wrong') setStatus('idle') }}
              onSuccessShown={() => { if (openRef.current) onVerified() }}
              // Back to the number, kept, with a fresh reCAPTCHA (as the pipeline).
              onResend={backToNumber}
              onChangeNumber={backToNumber}
            />
          </div>
          {states && (status === 'expired' || status === 'locked') && (
            <div>
              {status === 'locked' && (
                <div className="mt-3.5 flex items-start gap-2.5 rounded-[14px] bg-surface-muted px-3.5 py-3">
                  <Clock aria-hidden="true" className="mt-px h-5 w-5 shrink-0 text-ink" strokeWidth={2} />
                  <p className="font-sans text-[15px] leading-5 text-ink">{S.tooManyNote}</p>
                </div>
              )}
              <Button
                type="button"
                variant="main"
                className="mt-[18px] w-full"
                isLoading={sending}
                disabled={status === 'locked' || sending || cooldown > 0}
                onClick={() => void send(true)}
              >
                {status !== 'locked' && cooldown > 0 ? `Espera ${cooldown} s` : S.sendAnother}
              </Button>
              <button
                type="button"
                onClick={backToNumber}
                className={`mx-auto mt-2 flex min-h-11 items-center rounded-lg px-2 font-sans text-[15px] font-medium text-secondary hover:text-green-d ${FOCUS_RING}`}
              >
                {S.changeNumber}
              </button>
            </div>
          )}
          {verifyError && (
            <div role="alert" className="mt-3 font-sans text-[15px] leading-5">
              <p className="text-error-strong">{verifyError.message}</p>
              {verifyError.hint && <p className="mt-1 text-ink-secondary">{verifyError.hint}</p>}
              {savePending && (
                <Button type="button" variant="main" className="mt-3 w-full" onClick={() => void finishSave()}>
                  Reintentar
                </Button>
              )}
            </div>
          )}
        </div>
      )}
      <div id={RECAPTCHA_ID} />
    </>
  )

  if (page) {
    return (
      <PhonePageShell
        isOpen={open}
        onClose={() => { if (status !== 'checking') onClose() }}
        // Not while the code is being checked: the number step would hide a check still running.
        onBack={step === 'code' && !taken ? () => { if (status !== 'checking') backToNumber() } : undefined}
        ariaLabel="Confirma tu celular"
        page={step === 'phone' ? 'phone' : 'code'}
        step={step === 'phone' ? 1 : 2}
        total={2}
      >
        {content}
      </PhonePageShell>
    )
  }

  return (
    <Modal
      isOpen={open}
      onClose={() => { if (status !== 'checking') onClose() }}
      ariaLabel="Confirma tu celular"
      placement="sheet"
      dataAttributes={{ 'data-window': 'contact-phone' }}
    >
      {content}
    </Modal>
  )
}

/** w-phone-taken (concept C59): the number belongs to another finished account. */
function TakenView({
  digitsShown,
  maskedEmail,
  onUseThatAccount,
  onUseAnotherNumber,
}: {
  digitsShown: string
  maskedEmail: string | null
  onUseThatAccount: () => void
  onUseAnotherNumber: () => void
}) {
  const line = takenLine(digitsShown, maskedEmail)
  return (
    <div>
      <div className="mt-[22px] flex flex-col items-center gap-2.5 text-center">
        <div className="flex h-[76px] w-[76px] items-center justify-center rounded-full bg-surface-muted">
          <Smartphone aria-hidden="true" className="h-[38px] w-[38px] text-ink" strokeWidth={1.8} />
        </div>
        <h2 className="font-serif text-[22px] font-normal leading-snug text-ink">{S.takenTitle}</h2>
        <p className="font-sans text-base leading-6 text-ink-secondary">
          {line.before}
          {line.email && <b className="font-medium text-ink [overflow-wrap:anywhere]">{line.email}</b>}
          {line.after}
        </p>
      </div>
      <div className="mt-5 flex flex-col gap-2">
        {/* No named account, nowhere to send her: «Usar otro número» alone (hostile r1 #1). */}
        {maskedEmail && (
          <Button type="button" variant="main" className="w-full" onClick={onUseThatAccount}>
            {S.useThatAccount}
          </Button>
        )}
        <Button type="button" variant={maskedEmail ? 'ghost' : 'main'} className="w-full" onClick={onUseAnotherNumber}>
          {S.useAnotherNumber}
        </Button>
      </div>
      <p className="mt-1 flex flex-wrap items-center justify-center gap-x-1.5 font-sans text-[15px] text-ink-secondary">
        {S.notYours}
        <a
          href={SUPPORT_WHATSAPP_URL}
          target="_blank"
          rel="noopener noreferrer"
          className={`inline-flex min-h-11 items-center rounded font-medium text-secondary hover:text-green-d ${FOCUS_RING}`}
        >
          {S.writeUs}
        </a>
      </p>
    </div>
  )
}
