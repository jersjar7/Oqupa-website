import { useEffect, useRef, useState } from 'react'
import Modal from '@/app/components/ui/Modal'
import Button from '@/app/components/ui/Button'
import DialogActions from '@/app/components/ui/DialogActions'
import { Input } from '@/app/components/ui'
import { authService } from '@/services/authService'
import { EMAIL_CHANGE_COPY, rememberPendingEmailChange, validateNewEmail } from '@/lib/emailChange'
import { codeOf } from '@/app/features/entrar/emailSignIn'
import { accountToast } from './accountToast'

export const CHANGE_EMAIL_COPY = {
  title: 'Tu nuevo correo',
  line: 'Te enviaremos un enlace para confirmarlo. Hasta entonces seguimos usando el actual.',
  field: 'Correo',
  password: 'Contraseña actual',
  wrongPassword: 'Esa no es tu contraseña actual.',
  noPassword: 'Escribe tu contraseña.',
  cancel: 'Cancelar',
  send: 'Enviar enlace',
  sentTitle: 'Revisa tu correo nuevo',
  sent: (next: string, current: string) =>
    `Te enviamos un enlace a ${next}. Tu correo cambia cuando lo abras; hasta entonces entras con ${current}.`,
  resend: 'Reenviar',
  mistyped: '¿Escribiste mal tu correo?',
  ok: 'Entendido',
  resent: 'Te enviamos otro enlace.',
  tooMany: 'Demasiados intentos. Espera unos minutos antes de intentar de nuevo.',
} as const

type Outcome = 'sent' | 'needs-password' | 'wrong-password' | 'invalid' | 'too-many' | 'failed'

/** ADR-026: an address that already has an account reads exactly like a free one. */
function outcomeOf(code: string | undefined): Outcome {
  switch (code) {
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
      return 'invalid'
    case 'auth/too-many-requests':
    case 'functions/resource-exhausted':
      return 'too-many'
    default:
      return 'failed'
  }
}

/**
 * ONB-02 — Ajustes · Cambiar correo (w-x-emailchange) and «Revisa tu correo
 * nuevo» (w-x-emailsent), the app's words on a computer.
 *
 * The link goes to the NEW address; the email changes (and is confirmed) only
 * when it is opened, which also ends her sessions — until then she signs in
 * with the current one. The current password is proved EVERY time (hostile
 * review #1): the server's 5-minute recent-sign-in window alone would let a
 * session left open on a shared computer move the account to another inbox,
 * then reset its password there. The drawing has no password field
 * (missing-designs.md). For password accounts only — a Google or Apple
 * account's email comes from that provider.
 */
export default function ChangeEmailModal({ open, onClose, currentEmail }: { open: boolean; onClose: () => void; currentEmail: string }) {
  const [step, setStep] = useState<'form' | 'sent'>('form')
  const [email, setEmail] = useState('')
  const [sentTo, setSentTo] = useState('')
  const [password, setPassword] = useState('')
  const [emailError, setEmailError] = useState<string | null>(null)
  const [passwordError, setPasswordError] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const firstField = useRef<HTMLInputElement>(null)

  // Every opening starts clean.
  useEffect(() => {
    if (!open) return
    setStep('form')
    setEmail('')
    setSentTo('')
    setPassword('')
    setEmailError(null)
    setPasswordError(null)
    setFormError(null)
    // The window's own opening focuses its (x); the drawing has the field ready to type.
    const t = setTimeout(() => firstField.current?.focus(), 0)
    return () => clearTimeout(t)
  }, [open])

  /** Asks for the link; says on the form what went wrong. */
  async function request(next: string): Promise<boolean> {
    setBusy(true)
    try {
      await authService.requestEmailChange(next, password)
      return true
    } catch (err) {
      const outcome = outcomeOf(codeOf(err))
      if (outcome === 'sent') return true
      setStep('form')
      if (outcome === 'needs-password') {
        setFormError(EMAIL_CHANGE_COPY.needsPassword)
      } else if (outcome === 'wrong-password') {
        setPasswordError(CHANGE_EMAIL_COPY.wrongPassword)
      } else if (outcome === 'invalid') {
        setEmailError(EMAIL_CHANGE_COPY.invalidEmail)
      } else {
        setFormError(outcome === 'too-many' ? CHANGE_EMAIL_COPY.tooMany : EMAIL_CHANGE_COPY.failed)
      }
      return false
    } finally {
      setBusy(false)
    }
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (busy) return
    const next = email.trim().toLowerCase()
    const invalid = validateNewEmail(currentEmail, next)
    setEmailError(invalid)
    setPasswordError(password ? null : CHANGE_EMAIL_COPY.noPassword)
    setFormError(null)
    if (invalid || !password) return
    if (await request(next)) {
      rememberPendingEmailChange(next)
      setSentTo(next)
      setStep('sent')
    }
  }

  async function onResend() {
    if (busy || !sentTo) return
    if (await request(sentTo)) accountToast(CHANGE_EMAIL_COPY.resent)
    else setEmail(sentTo)
  }

  const sentStep = step === 'sent'
  return (
    <Modal
      isOpen={open}
      onClose={() => { if (!busy) onClose() }}
      title={sentStep ? CHANGE_EMAIL_COPY.sentTitle : CHANGE_EMAIL_COPY.title}
      dataAttributes={{ 'data-sheet': 'cambiar-correo' }}
    >
      {sentStep ? (
        <div>
          <p className="break-words font-sans text-base text-ink-secondary">
            {CHANGE_EMAIL_COPY.sent(sentTo, currentEmail)}
          </p>
          <div className="mt-3 flex flex-wrap gap-x-5">
            <button type="button" onClick={onResend} disabled={busy} className={LINK}>{CHANGE_EMAIL_COPY.resend}</button>
            <button type="button" onClick={() => { setEmail(sentTo); setStep('form') }} className={LINK}>{CHANGE_EMAIL_COPY.mistyped}</button>
          </div>
          <Button type="button" variant="main" className="mt-5 w-full" onClick={onClose}>{CHANGE_EMAIL_COPY.ok}</Button>
        </div>
      ) : (
        <form onSubmit={onSubmit} noValidate>
          <p className="-mt-2 font-sans text-sm text-ink-secondary">{CHANGE_EMAIL_COPY.line}</p>
          <div className="mt-5 space-y-3.5">
            <Input
              ref={firstField}
              label={CHANGE_EMAIL_COPY.field}
              type="email"
              autoComplete="email"
              autoFocus
              value={email}
              error={emailError ?? undefined}
              errorIcon
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => setEmail(e.target.value)}
            />
            <Input
                label={CHANGE_EMAIL_COPY.password}
                type="password"
                autoComplete="current-password"
                revealToggle
                value={password}
                error={passwordError ?? undefined}
                errorIcon
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => setPassword(e.target.value)}
              />
          </div>
          {formError && <p role="alert" className="mt-3 text-sm text-ink-secondary">{formError}</p>}
          <DialogActions>
            <Button type="button" variant="ghost" onClick={onClose} disabled={busy}>{CHANGE_EMAIL_COPY.cancel}</Button>
            <Button type="submit" variant="main" isLoading={busy}>{CHANGE_EMAIL_COPY.send}</Button>
          </DialogActions>
        </form>
      )}
    </Modal>
  )
}

const LINK = 'inline-flex min-h-11 items-center font-sans text-[15px] font-medium text-secondary hover:text-green-d disabled:opacity-60 focus:outline-none focus-visible:underline'
