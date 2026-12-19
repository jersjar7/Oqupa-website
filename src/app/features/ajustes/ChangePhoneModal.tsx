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
import { accountToast } from './accountToast'
import { forgetPhoneSave, rememberPhoneSave, type PendingPhoneSave } from './pendingPhoneSave'
import ErrorLine from '@/app/components/ui/ErrorLine'

export const RECAPTCHA_CONTAINER = 'ajustes-recaptcha'

const codeOf = (err: unknown) =>
  err && typeof err === 'object' && 'code' in err ? String((err as { code: unknown }).code) : ''

/**
 * DISC-11 (W-C4) — Cambiar celular. The new number gets a code by SMS; only
 * when that code is right does the number change: Firebase links it to the
 * account (updatePhoneNumber, or a first link), the token is refreshed, and
 * then the profile's copy is saved — the same order as Mi perfil, so a typo
 * never replaces a confirmed number. Peru mobiles only, as the concept.
 *
 * Review round 1: an account whose email is not confirmed is refused (M1 —
 * the page sends it through its steps too); a number confirmed whose profile
 * save fails is said apart and saved again without a new code (M4); a failed
 * "Enviar otro" is said on the code step (L7).
 */
export default function ChangePhoneModal({ open, onClose, resume = null }: { open: boolean; onClose: () => void; resume?: PendingPhoneSave | null }) {
  const { user, firebaseUser, refreshUser } = useAuthStore()
  const [step, setStep] = useState<'number' | 'code' | 'save'>('number')
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState(false)
  // The profile's "confirmed" mark is still missing (the number linked, the mark failed).
  const [needsMark, setNeedsMark] = useState(false)
  const [digits, setDigits] = useState('')
  const [fieldError, setFieldError] = useState<string | null>(null)
  const [sending, setSending] = useState(false)
  const [verificationId, setVerificationId] = useState<string | null>(null)
  const [status, setStatus] = useState<CodeStatus>('idle')
  const [codeError, setCodeError] = useState<string | null>(null)

  // reCAPTCHA lives only while the window is open; every opening starts clean.
  useEffect(() => {
    if (!open) return
    setStep(resume ? 'save' : 'number')
    setDigits(resume ? resume.e164.replace(/^\+51 ?/, '') : '')
    setNeedsMark(resume?.mark ?? false)
    setFieldError(null)
    setVerificationId(null)
    setStatus('idle')
    setCodeError(null)
    setSaveError(false)
    authService.initializeRecaptcha(RECAPTCHA_CONTAINER)
    return () => authService.cleanupRecaptcha()
  }, [open, resume])

  const e164 = `+51${digits}`

  async function send() {
    if (sending) return
    if (!firebaseUser?.emailVerified) {
      setFieldError('Primero confirma tu correo.')
      return
    }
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
      setCodeError(null)
      setStep('code')
    } catch (err) {
      const code = codeOf(err)
      void reportPhoneStepFailure({ code, step: 'send' })
      const message = getPhoneAuthError(err, 'send').message
      setFieldError(message)
      // A resend from the code step: said there, where the person is.
      setCodeError(message)
      if (code === 'auth/captcha-check-failed' || code === 'auth/missing-client-identifier') {
        authService.cleanupRecaptcha()
        authService.initializeRecaptcha(RECAPTCHA_CONTAINER)
      }
    } finally {
      setSending(false)
    }
  }

  // The profile's copy of the number, after Firebase has linked it.
  async function saveProfile(mark: boolean) {
    if (!user) return
    if (mark) await authService.markPhoneVerified()
    await authService.updateUserContactInfo(user.id, {
      whatsappPhoneNumber: e164,
      countryCode: 'peru',
      preferredContactTimeSlot: user.contactInfo?.preferredContactTimeSlot ?? 'anytime',
      additionalContactNotes: user.contactInfo?.additionalContactNotes ?? '',
    })
    forgetPhoneSave(user.id)
    await refreshUser()
  }

  // The number linked, the profile not yet: said apart, finished without a code.
  function toSaveStep(mark: boolean) {
    setNeedsMark(mark)
    setSaveError(false)
    setStep('save')
    if (user) rememberPhoneSave(user.id, { e164, mark })
  }

  async function verify(code: string) {
    if (!verificationId || !user) return
    setCodeError(null)
    setStatus('checking')
    try {
      await authService.verifyPhoneCode(verificationId, code)
    } catch (err) {
      const c = codeOf(err)
      // Linked on the account, but the profile's mark failed after it: no new code.
      if (!c.startsWith('auth/') && authService.linkedPhone() === e164) {
        toSaveStep(true)
        return
      }
      void reportPhoneStepFailure({ code: c, step: 'verify' })
      const info = getPhoneAuthError(err, 'verify')
      if (c === 'auth/invalid-verification-code') {
        setStatus('wrong')
      } else {
        setStatus('idle')
        setCodeError(info.message)
        toast.error(info.message)
      }
      return
    }
    try {
      await saveProfile(false)
      setStatus('right')
    } catch {
      // The number is confirmed on the account; only the profile's copy is
      // missing. Never ask for a new code for it.
      toSaveStep(false)
    }
  }

  async function retrySave() {
    if (saving) return
    setSaving(true)
    setSaveError(false)
    try {
      await saveProfile(needsMark)
      accountToast('Cambiaste tu celular')
      onClose()
    } catch {
      setSaveError(true)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      isOpen={open}
      onClose={() => { if (status !== 'checking' && !saving) onClose() }}
      title={step === 'number' ? 'Tu nuevo celular' : step === 'code' ? 'Escribe el código' : 'Falta guardar tu número'}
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
      ) : step === 'save' ? (
        <div>
          <p className="font-sans text-base text-text-secondary">
            Tu número quedó confirmado, pero no pudimos guardarlo en tu perfil. No necesitas otro código.
          </p>
          {/* COV-07 (w-x-phonechange-save, C38): the drawn sentences and the red line with its (!). */}
          {saveError && <ErrorLine className="mt-3">Todavía no se pudo guardar. Revisa tu conexión e inténtalo de nuevo.</ErrorLine>}
          <DialogActions>
            <Button type="button" variant="ghost" onClick={onClose} disabled={saving}>Ahora no</Button>
            <Button type="button" variant="main" onClick={() => void retrySave()} isLoading={saving} disabled={saving}>Intentar de nuevo</Button>
          </DialogActions>
        </div>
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
              onSuccessShown={() => { accountToast('Cambiaste tu celular'); onClose() }}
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
