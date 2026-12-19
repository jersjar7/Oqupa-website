import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Link2Off } from 'lucide-react'
import { authService } from '@/services/authService'
import { useAuthStore } from '@/stores/authStore'
import { Input } from '@/app/components/ui'
import Button from '@/app/components/ui/Button'
import ErrorLine from '@/app/components/ui/ErrorLine'
import { setReturnUrl } from '@/lib/utils'
import { passwordRuleLinesMet } from '@/lib/passwordRuleLines'
import { accountToast } from '@/app/features/ajustes/accountToast'
import { landingAfterEntrar } from '@/app/features/entrar/webAccount'
import { codeOf } from '@/app/features/entrar/emailSignIn'
import PasswordRuleList from '../components/PasswordRuleList'

export const NEW_PASSWORD_COPY = {
  title: 'Crea una contraseña nueva',
  forEmail: (email: string) => `Para ${email}`,
  field: 'Contraseña nueva',
  save: 'Guardar y entrar',
  checking: 'Verificando enlace...',
  expiredTitle: 'Este enlace ya no sirve',
  expiredLine: 'Venció, o pediste uno más nuevo. Pide otro para crear tu contraseña.',
  askAgain: 'Pedir otro enlace',
  done: 'Tu contraseña cambió. Ya entraste.',
  failed: 'No pudimos guardar tu contraseña. Inténtalo de nuevo.',
  network: 'Error de conexión a internet. Verifica tu conexión e intenta de nuevo.',
} as const

const DEAD_LINK = new Set(['auth/expired-action-code', 'auth/invalid-action-code', 'auth/user-disabled', 'auth/user-not-found'])

/**
 * ONB-02 — the page the password email opens, as batch A draws it:
 * «Crea una contraseña nueva» for the link's address, one field and the four
 * rules, GUARDAR Y ENTRAR off until they are met (w-newpass); a link that
 * expired or was replaced offers PEDIR OTRO ENLACE (w-newpass-expired); saved,
 * she is signed in and on the map with «Tu contraseña cambió. Ya entraste.»
 * (w-newpass-done). An account that is not finished — email not confirmed,
 * no name, no phone — goes through its steps first, as after any sign-in.
 */
export default function NewPasswordFlow({ oobCode }: { oobCode: string | null }) {
  const navigate = useNavigate()
  const { firebaseUser, user, isLoading } = useAuthStore()
  const [state, setState] = useState<{ kind: 'checking' } | { kind: 'ready'; email: string } | { kind: 'expired' }>(
    oobCode ? { kind: 'checking' } : { kind: 'expired' },
  )
  const [password, setPassword] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [signedIn, setSignedIn] = useState<string | null>(null)

  useEffect(() => {
    if (!oobCode) return
    let cancelled = false
    authService.verifySetPasswordCode(oobCode).then(
      (email) => { if (!cancelled) setState({ kind: 'ready', email }) },
      () => { if (!cancelled) setState({ kind: 'expired' }) },
    )
    return () => { cancelled = true }
  }, [oobCode])

  // Once the store has read the account just signed in: the map, or its steps.
  useEffect(() => {
    if (!signedIn || isLoading || firebaseUser?.uid !== signedIn) return
    setSignedIn(null)
    if (landingAfterEntrar(firebaseUser, user) === 'stay') {
      navigate('/explorar', { replace: true })
      accountToast(NEW_PASSWORD_COPY.done)
    } else {
      setReturnUrl('/explorar')
      navigate('/app/verify', { replace: true })
    }
  }, [signedIn, isLoading, firebaseUser, user, navigate])

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (state.kind !== 'ready' || !oobCode || saving || !passwordRuleLinesMet(password)) return
    setSaving(true)
    setError(null)
    try {
      const signed = await authService.confirmSetPassword(oobCode, password, state.email)
      setSignedIn(signed.uid)
    } catch (err) {
      const code = codeOf(err) ?? (err instanceof Error ? err.message : '')
      if (DEAD_LINK.has(code) || [...DEAD_LINK].some((c) => code.includes(c))) {
        setState({ kind: 'expired' })
      } else {
        setError(code.includes('network-request-failed') ? NEW_PASSWORD_COPY.network : NEW_PASSWORD_COPY.failed)
      }
    } finally {
      setSaving(false)
    }
  }

  if (state.kind === 'checking') {
    return (
      <div className="flex flex-1 items-center justify-center px-4 py-12">
        <p className="text-base text-text-secondary">{NEW_PASSWORD_COPY.checking}</p>
      </div>
    )
  }

  return (
    <div className="flex flex-1 justify-center px-4 py-8 sm:py-16">
      <div className="w-full max-w-[520px] self-start sm:rounded-2xl sm:bg-white sm:p-9 sm:shadow-large">
        {state.kind === 'expired' ? (
          <div>
            <div className="flex flex-col items-center gap-2.5 text-center">
              <div className="flex h-[76px] w-[76px] items-center justify-center rounded-full bg-surface-muted">
                <Link2Off className="h-[38px] w-[38px] text-ink-secondary" strokeWidth={1.8} aria-hidden="true" />
              </div>
              <h1 className="font-serif text-[32px] font-normal leading-tight text-ink">{NEW_PASSWORD_COPY.expiredTitle}</h1>
              <p className="font-sans text-base text-ink-secondary">{NEW_PASSWORD_COPY.expiredLine}</p>
            </div>
            <Button type="button" variant="main" className="mt-6 w-full" onClick={() => navigate('/app/forgot-password')}>
              {NEW_PASSWORD_COPY.askAgain}
            </Button>
          </div>
        ) : (
          <form onSubmit={onSubmit} noValidate>
            <h1 className="font-serif text-[28px] font-normal leading-tight text-ink sm:text-[30px]">{NEW_PASSWORD_COPY.title}</h1>
            <p className="mt-1.5 break-words font-sans text-base text-ink-secondary">{NEW_PASSWORD_COPY.forEmail(state.email)}</p>
            <div className="mt-5">
              <Input
                label={NEW_PASSWORD_COPY.field}
                type="password"
                autoComplete="new-password"
                autoFocus
                revealToggle
                value={password}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => setPassword(e.target.value)}
              />
            </div>
            <div className="mt-3">
              <PasswordRuleList password={password} />
            </div>
            {/* COV-07 (w-newpass-offline, C84): the red line under the rules; GUARDAR Y ENTRAR stays on. */}
            {error && <ErrorLine className="mt-3">{error}</ErrorLine>}
            <Button type="submit" variant="main" isLoading={saving} disabled={!passwordRuleLinesMet(password)} className="mt-6 w-full">
              {NEW_PASSWORD_COPY.save}
            </Button>
          </form>
        )}
      </div>
    </div>
  )
}
