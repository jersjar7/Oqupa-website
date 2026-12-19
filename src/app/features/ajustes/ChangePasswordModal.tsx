import { useEffect, useRef, useState } from 'react'
import Modal from '@/app/components/ui/Modal'
import Button from '@/app/components/ui/Button'
import DialogActions from '@/app/components/ui/DialogActions'
import { Input } from '@/app/components/ui'
import ErrorLine from '@/app/components/ui/ErrorLine'
import { authService } from '@/services/authService'
import { getPasswordChangeError } from '@/lib/authErrors'
import { passwordRuleLinesMet } from '@/lib/passwordRuleLines'
import PasswordRuleList from '@/app/features/auth/components/PasswordRuleList'
import ForgotPanel from '@/app/features/entrar/ForgotPanel'
import { accountToast } from './accountToast'

export const CHANGE_PASSWORD_COPY = {
  title: 'Cambia tu contraseña',
  current: 'Contraseña actual',
  next: 'Contraseña nueva',
  forgot: '¿Olvidaste tu contraseña?',
  cancel: 'Cancelar',
  save: 'Guardar',
  wrong: 'Esa no es tu contraseña actual.',
  same: 'La nueva contraseña debe ser diferente.',
  done: 'Tu contraseña cambió.',
} as const

/**
 * ONB-02 — Ajustes · Cambiar contraseña (w-x-password) with the four rules
 * from Crear cuenta, and «Esa no es tu contraseña actual.» (w-x-password-wrong).
 * The current password is proved first (ADR-046 #13), so a session left open
 * on a shared computer cannot be used to take the account. «¿Olvidaste tu
 * contraseña?» opens Olvidé mi contraseña in the same window, with her address.
 */
export default function ChangePasswordModal({ open, onClose, email }: { open: boolean; onClose: () => void; email: string }) {
  const [view, setView] = useState<'form' | 'forgot'>('form')
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [currentError, setCurrentError] = useState<string | null>(null)
  const [nextError, setNextError] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const firstField = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!open) return
    setView('form')
    setCurrent('')
    setNext('')
    setCurrentError(null)
    setNextError(null)
    setFormError(null)
    // The window's own opening focuses its (x); the drawing has the field ready to type.
    const t = setTimeout(() => firstField.current?.focus(), 0)
    return () => clearTimeout(t)
  }, [open])

  const ready = Boolean(current) && passwordRuleLinesMet(next)

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (saving || !ready) return
    setCurrentError(null)
    setFormError(null)
    // Passwords are never trimmed: a space is a character.
    if (next === current) {
      setNextError(CHANGE_PASSWORD_COPY.same)
      return
    }
    setNextError(null)
    setSaving(true)
    try {
      await authService.changePasswordWithCurrent(current, next)
      accountToast(CHANGE_PASSWORD_COPY.done)
      onClose()
    } catch (err) {
      const info = getPasswordChangeError(err)
      if (info.field === 'current') setCurrentError(CHANGE_PASSWORD_COPY.wrong)
      else setFormError(info.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      isOpen={open}
      onClose={() => { if (!saving) onClose() }}
      title={view === 'form' ? CHANGE_PASSWORD_COPY.title : undefined}
      ariaLabel={CHANGE_PASSWORD_COPY.forgot}
      onBack={view === 'forgot' ? () => setView('form') : undefined}
      dataAttributes={{ 'data-sheet': 'cambiar-contrasena' }}
    >
      {view === 'forgot' ? (
        <ForgotPanel initialEmail={email} onBackToSignIn={() => setView('form')} />
      ) : (
        <form onSubmit={onSubmit} noValidate>
          <div className="space-y-3.5">
            <Input
              ref={firstField}
              label={CHANGE_PASSWORD_COPY.current}
              type="password"
              autoComplete="current-password"
              autoFocus
              revealToggle
              value={current}
              error={currentError ?? undefined}
              errorIcon
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => { setCurrent(e.target.value); setCurrentError(null) }}
            />
            <Input
              label={CHANGE_PASSWORD_COPY.next}
              type="password"
              autoComplete="new-password"
              revealToggle
              value={next}
              error={nextError ?? undefined}
              errorIcon
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => { setNext(e.target.value); setNextError(null) }}
            />
          </div>
          <div className="mt-3">
            <PasswordRuleList password={next} />
          </div>
          <button
            type="button"
            onClick={() => setView('forgot')}
            className="mt-3 inline-flex min-h-11 items-center font-sans text-[15px] font-medium text-secondary hover:text-green-d focus:outline-none focus-visible:underline"
          >
            {CHANGE_PASSWORD_COPY.forgot}
          </button>
          {formError && <ErrorLine className="mt-2">{formError}</ErrorLine>}
          <DialogActions className="mt-4">
            <Button type="button" variant="ghost" onClick={onClose} disabled={saving}>{CHANGE_PASSWORD_COPY.cancel}</Button>
            <Button type="submit" variant="main" isLoading={saving} disabled={!ready}>{CHANGE_PASSWORD_COPY.save}</Button>
          </DialogActions>
        </form>
      )}
    </Modal>
  )
}
