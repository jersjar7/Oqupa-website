// VAR-04 — oqupa.com/eliminar-cuenta, the link Google Play requires to work
// outside the app (concept L49, m-w-delete-ios). A visitor is asked to sign in
// first and comes back here; a signed-in account sees «Antes de eliminar tu
// cuenta», the same answer as Ajustes' window (DeleteAccountModal), and Cuenta
// eliminada after it. Nothing is deleted until the server answers.
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { Spinner } from '@/app/components/ui'
import { useAuthStore } from '@/stores/authStore'
import { setReturnUrl } from '@/lib/utils'
import { useAccountContext } from '@/app/features/account/accountContext'
import { useIsTitular } from '@/app/features/ajustes/titular'
import DeleteAccountModal from '@/app/features/ajustes/DeleteAccountModal'
import { ELIMINAR_CUENTA_PATH, TU_PATH, entrarUrl, usePhoneAccountState } from './phoneAccount'

export default function EliminarCuentaPage() {
  const state = usePhoneAccountState()
  const { firebaseUser, user, isInitialized, isLoading } = useAuthStore()
  const location = useLocation()
  const navigate = useNavigate()
  const { on: inmOn, ctx, ready } = useAccountContext()
  const isTitular = useIsTitular(ctx)

  const spinner = <div className="flex min-h-dvh items-center justify-center bg-cream"><Spinner size="lg" /></div>
  if (state === 'loading' || !isInitialized || isLoading) return spinner
  // Off: the signed-out visitor meets the sign-in page that existed, a signed-in one Ajustes' own window.
  if (state === false) {
    return firebaseUser
      ? <Navigate to="/ajustes" replace />
      : <Navigate to="/app/login" state={{ from: location }} replace />
  }
  // Asks to sign in first, at any width, and comes back here.
  if (!firebaseUser) return <Navigate to={entrarUrl(ELIMINAR_CUENTA_PATH)} replace />
  // A sign-in with no profile yet is still on its steps: they bring it back here.
  if (!user) {
    setReturnUrl(ELIMINAR_CUENTA_PATH)
    return <Navigate to="/app/verify" replace />
  }

  const deleteCtx = inmOn && ready && ctx === null ? ('unknown' as const) : ctx
  return (
    <DeleteAccountModal
      asPage
      open
      email={firebaseUser.email ?? user.email}
      onClose={() => navigate(TU_PATH)}
      ctx={deleteCtx}
      isTitular={isTitular === 'loading' ? false : isTitular}
      loading={!ready || isTitular === 'loading'}
      onDeleted={(whatsapp) => navigate('/cuenta-eliminada', { replace: true, state: { whatsapp } })}
    />
  )
}
