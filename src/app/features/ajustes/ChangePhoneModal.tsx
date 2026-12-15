import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import Modal from '@/app/components/ui/Modal'
import Button from '@/app/components/ui/Button'
import DialogActions from '@/app/components/ui/DialogActions'
import PhoneField, { formatPhoneDigits } from '@/app/components/ui/PhoneField'
import CodeField, { type CodeStatus } from '@/app/components/ui/CodeField'
import { phoneSchema } from '@/schemas/authSchema'
import { authService } from '@/services/authService'
import { useAuthStore } from '@/stores/authStore'
import { getPhoneAuthError } from '@/lib/authErrors'
import { reportPhoneStepFailure } from '@/services/phoneStepFailures'

export const RECAPTCHA_CONTAINER = 'ajustes-recaptcha'

const codeOf = (err: unknown) =>
  err && typeof err === 'object' && 'code' in err ? String((err as { code: unknown }).code) : ''

/**
 * DISC-11 (W-C4) — Cambiar celular. The new number gets a code by SMS; only
 * when that code is right does the number change: Firebase links it to the
 * account (updatePhoneNumber, or a first link), the token is refreshed, and
 * then the profile's copy is saved — the same order as Mi perfil, so a typo
 * never replaces a confirmed number. Peru mobiles only, as the concept.
 */
export default function ChangePhoneModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { user, refreshUser } = useAuthStore()
  const [step, setStep] = useState<'number' | 'code'>('number')
  const [digits, setDigits] = useState('')
  const [fieldError, setFieldError] = useState<string | null>(null)
  const [sending, setSending] = useState(false)
  const [verificationId, setVerificationId] = useState<string | null>(null)
  const [status, setStatus] = useState<CodeStatus>('idle')
  const [codeError, setCodeError] = useState<string | null>(null)

  // reCAPTCHA lives only while the window is open; every opening starts clean.
  useEffect(() => {
    if (!open) return
    setStep('number')
    setDigits('')
    setFieldError(null)
    setVerificationId(null)
    setStatus('idle')
    setCodeError(null)
    authService.initializeRecaptcha(RECAPTCHA_CONTAINER)
    return () => authService.cleanupRecaptcha()
  }, [open])

  const e164 = `+51${digits}`

  async function send() {
    if (sending) return
    const parsed = phoneSchema.safeParse({ phoneNumber: digits, countryCode: '+51' })
    if (!parsed.success) {
      setFieldError(parsed.error.issues[0]?.message ?? 'Revisa el número')
      return
    }
    setFieldError(null)
    setSending(true)
    try {
      const id = await authService.sendPhoneVerificationCode(`+51${parsed.data.phoneNumber}`)
      setVerificationId(id)
      setStatus('idle')
      setStep('code')
    } catch (err) {
      const code = codeOf(err)
      void reportPhoneStepFailure({ code, step: 'send' })
      setFieldError(getPhoneAuthError(err, 'send').message)
      if (code === 'auth/captcha-check-failed' || code === 'auth/missing-client-identifier') {
        authService.cleanupRecaptcha()
        authService.initializeRecaptcha(RECAPTCHA_CONTAINER)
      }
    } finally {
      setSending(false)
    }
  }

  async function verify(code: string) {
    if (!verificationId || !user) return
    setCodeError(null)
    setStatus('checking')
    try {
      await authService.verifyPhoneCode(verificationId, code)
      await authService.updateUserContactInfo(user.id, {
        whatsappPhoneNumber: e164,
        countryCode: 'peru',
        preferredContactTimeSlot: user.contactInfo?.preferredContactTimeSlot ?? 'anytime',
        additionalContactNotes: user.contactInfo?.additionalContactNotes ?? '',
      })
      await refreshUser()
      setStatus('right')
    } catch (err) {
      const c = codeOf(err)
      void reportPhoneStepFailure({ code: c, step: 'verify' })
      const info = getPhoneAuthError(err, 'verify')
      if (c === 'auth/invalid-verification-code') {
        setStatus('wrong')
      } else {
        setStatus('idle')
        setCodeError(info.message)
        toast.error(info.message)
      }
    }
  }

  return (
    <Modal
      isOpen={open}
      onClose={() => { if (status !== 'checking') onClose() }}
      title={step === 'number' ? 'Tu nuevo celular' : 'Escribe el código'}
      placement="sheet"
    >
      {step === 'number' ? (
        <form onSubmit={(e) => { e.preventDefault(); void send() }}>
          <p className="font-sans text-base text-text-secondary">Te enviamos un código para confirmarlo.</p>
          <div className="mt-4">
            <PhoneField label="Celular" value={digits} onValueChange={(d) => { setDigits(d); setFieldError(null) }} error={fieldError} autoFocus />
          </div>
          <DialogActions>
            <Button type="button" variant="ghost" onClick={onClose} disabled={sending}>Cancelar</Button>
            <Button type="submit" variant="main" isLoading={sending} disabled={sending}>Enviar código</Button>
          </DialogActions>
        </form>
      ) : (
        <div>
          <p className="font-sans text-base text-text-secondary">
            Lo enviamos al <span className="whitespace-nowrap font-medium text-ink">+51 {formatPhoneDigits(digits)}</span>.
          </p>
          <div className="mt-4 flex justify-center sm:justify-start">
            <CodeField
              status={status}
              autoFocus
              onInput={() => { if (status === 'wrong') setStatus('idle') }}
              onComplete={(c) => void verify(c)}
              onSuccessShown={() => { toast.success('Cambiaste tu celular'); onClose() }}
              onResend={() => void send()}
              onChangeNumber={() => { setStep('number'); setStatus('idle'); setCodeError(null) }}
            />
          </div>
          {codeError && <p role="alert" className="mt-3 text-sm text-error-strong">{codeError}</p>}
        </div>
      )}
    </Modal>
  )
}
