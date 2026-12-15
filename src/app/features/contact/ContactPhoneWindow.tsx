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
import { ArrowLeft } from 'lucide-react'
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
}: {
  open: boolean
  onClose: () => void
  /** The phone is linked and the profile refreshed: ask for the contact again. */
  onVerified: () => void
  /** The server found no phone linked although our record says verified. */
  forcePhone?: boolean
}) {
  const { firebaseUser, user, refreshUser } = useAuthStore()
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

  useEffect(() => {
    if (!open) return
    setStep('phone')
    setSendError(null)
    setVerifyError(null)
    setStatus('idle')
    setVerificationId(null)
    setSavePending(null)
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

  async function send() {
    if (sending || cooldown > 0) return
    setSubmitCount((n) => n + 1)
    if (validatePhone(digits)) return
    setSendError(null)
    setSending(true)
    try {
      const id = await authService.sendPhoneVerificationCode(fullNumber)
      logContactGateStep(CONTACT_GATE_STEPS.phoneCodeSent)
      setVerificationId(id)
      setCooldown(RESEND_SECONDS)
      setStatus('idle')
      setVerifyError(null)
      setCodeKey((k) => k + 1)
      setStep('code')
    } catch (err) {
      const info = getPhoneAuthError(err, 'send')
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
    if (c === 'auth/invalid-verification-code') {
      setStatus('wrong')
    } else {
      setStatus('idle')
      const info = getPhoneAuthError(err, 'verify')
      setVerifyError({ message: info.message, hint: info.recoveryHint })
    }
  }

  function backToNumber() {
    // A pending save never carries over to another number (r3 #1).
    setSavePending(null)
    setStep('phone')
    setStatus('idle')
    setVerifyError(null)
    setVerificationId(null)
  }

  return (
    <Modal
      isOpen={open}
      onClose={() => { if (status !== 'checking') onClose() }}
      ariaLabel="Confirma tu celular"
      placement="sheet"
      dataAttributes={{ 'data-window': 'contact-phone' }}
    >
      {step === 'code' && (
        <button
          type="button"
          onClick={backToNumber}
          // On the close button's row, not a row of its own (design review DISC-21 #4).
          className={`relative -ml-1 -mt-10 mb-2 flex w-fit min-h-10 items-center gap-1.5 rounded-lg px-1 font-sans text-[15px] font-medium text-secondary hover:text-green-d ${FOCUS_RING}`}
        >
          <ArrowLeft aria-hidden="true" className="h-[18px] w-[18px]" /> Atrás
        </button>
      )}
      <StepHeader title="Entrar" current={step === 'phone' ? 1 : 2} total={2} />

      {step === 'phone' ? (
        <form
          noValidate
          onSubmit={(e) => { e.preventDefault(); void send() }}
        >
          <h2 className="mt-5 font-serif text-[28px] font-normal leading-[34px] text-ink">¿Cuál es tu celular?</h2>
          <p className="mt-1.5 font-sans text-base leading-6 text-ink-secondary">
            {forcePhone
              ? 'Confírmalo otra vez con un código por SMS. Tu número nunca aparece en público.'
              : 'Te enviamos un código por SMS. Tu número nunca aparece en público.'}
          </p>
          <div className="mt-5">
            <PhoneField
              label="Tu celular"
              value={digits}
              onValueChange={(d) => { setDigits(d); setSendError(null) }}
              submitCount={submitCount}
              autoFocus
            />
          </div>
          {sendError && (
            <div role="alert" className="mt-3 font-sans text-[15px] leading-5">
              <p className="text-error-strong">{sendError.message}</p>
              {sendError.hint && <p className="mt-1 text-ink-secondary">{sendError.hint}</p>}
            </div>
          )}
          <Button type="submit" variant="main" className="mt-5 w-full" isLoading={sending} disabled={sending || cooldown > 0}>
            {cooldown > 0 ? `Espera ${cooldown} s` : 'Enviar código'}
          </Button>
        </form>
      ) : (
        <div>
          <h2 className="mt-5 font-serif text-[28px] font-normal leading-[34px] text-ink">Escribe el código</h2>
          <p className="mt-1.5 font-sans text-base leading-6 text-ink-secondary">
            Lo enviamos al <b className="font-medium whitespace-nowrap text-ink">+51 {formatPhoneDigits(digits)}</b>.
          </p>
          <div className="mt-5">
            <CodeField
              key={codeKey}
              status={status}
              wide
              autoFocus
              onComplete={(code) => { void check(code) }}
              onInput={() => { if (status === 'wrong') setStatus('idle') }}
              onSuccessShown={() => { if (openRef.current) onVerified() }}
              // Back to the number, kept, with a fresh reCAPTCHA (as the pipeline).
              onResend={backToNumber}
              onChangeNumber={backToNumber}
            />
          </div>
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
    </Modal>
  )
}
