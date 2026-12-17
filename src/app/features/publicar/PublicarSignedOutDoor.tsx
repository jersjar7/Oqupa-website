import { useEffect, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { useCapabilitySwitchState } from '@/lib/capabilitySwitches'
import { useAuthStore } from '@/stores/authStore'
import { useEntrarStore } from '@/app/features/entrar/entrarStore'
import { WEB_ACCOUNT_SWITCH } from '@/app/features/entrar/webAccount'
import { PUBLICAR_SWITCH } from './wizardModel'
import { PUBLISH_GATE } from './publishDoor'
/**
 * GAP-03 (D16): /publicar opened signed out — today the sign-in page with no
 * reason. With `publishWizard` and `webAccount` on, the map with «Entra para
 * publicar» over it; signing in comes back here, to Paso 1. Off, or signed
 * in: on to the guards as before.
 */
export function PublicarSignedOutDoor({ children }: { children: ReactNode }) {
  const { firebaseUser, isInitialized, isLoading } = useAuthStore()
  const wizard = useCapabilitySwitchState(PUBLICAR_SWITCH)
  const web = useCapabilitySwitchState(WEB_ACCOUNT_SWITCH)
  const navigate = useNavigate()
  const guest = isInitialized && !isLoading && !firebaseUser
  // Decided once, when the page opens: a session that ends while Publicar is
  // open is Publicar's own business («Iniciar sesión»), never this door's.
  const [openedBy, setOpenedBy] = useState<'guest' | 'account' | null>(null)
  const ready = isInitialized && !isLoading && wizard !== 'loading' && web !== 'loading'
  if (openedBy === null && ready) setOpenedBy(guest ? 'guest' : 'account')
  const gate = openedBy === 'guest' && wizard === true && web === true
  useEffect(() => {
    if (!gate) return
    useEntrarStore.getState().openEntrar(PUBLISH_GATE)
    navigate('/explorar', { replace: true })
  }, [gate, navigate])
  if (gate || (openedBy === null && (guest || !ready))) return null
  return <>{children}</>
}
