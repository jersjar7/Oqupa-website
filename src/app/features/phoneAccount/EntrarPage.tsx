// VAR-04 — /entrar and /crear-cuenta: the sign-in as a page (concept L43, L84,
// L85–L86, L91), used only for protected links and redirects; the Tú tab never
// opens it. It is the Entrar window's own flow (EntrarModal in page mode), so
// every rule — terms, email steps, the verified-email requirement — is the
// window's. The way back comes in the address (`?volver=`) and is checked
// (safeReturnPath): only an address inside the site is ever followed.
import { useRef } from 'react'
import { Navigate, useLocation, useSearchParams } from 'react-router-dom'
import { Spinner } from '@/app/components/ui'
import { useAuthStore } from '@/stores/authStore'
import { authService } from '@/services/authService'
import EntrarModal from '@/app/features/entrar/EntrarModal'
import { CREAR_CUENTA_PATH, TU_PATH, safeReturnPath, usePhoneAccountState } from './phoneAccount'

export default function EntrarPage() {
  const { pathname } = useLocation()
  const [params] = useSearchParams()
  const state = usePhoneAccountState()
  const { firebaseUser, isInitialized } = useAuthStore()
  // Decided once, when the page opens: someone who is signed in already has no
  // use for it; someone who signs in or up HERE stays through the steps.
  const arrival = useRef<'guest' | 'account' | null>(null)
  const returning = useRef(authService.redirectReturning())

  // Only the first read of the session is waited for: while she signs in HERE, the store reads her profile and
  // the flow must stay on screen (it decides where she goes next).
  if (state === 'loading' || !isInitialized) {
    return <div className="flex min-h-dvh items-center justify-center bg-cream"><Spinner size="lg" /></div>
  }
  // Off: the pages that existed before this one.
  if (state === false) return <Navigate to="/app/login" replace />
  if (arrival.current === null) arrival.current = firebaseUser && !returning.current ? 'account' : 'guest'
  const back = safeReturnPath(params.get('volver'))
  if (arrival.current === 'account') return <Navigate to={back} replace />

  const startOn = pathname === CREAR_CUENTA_PATH ? 'signup' : params.get('correo') === '1' ? 'email' : 'providers'
  return <EntrarModal page={{ returnTo: back, dismissTo: TU_PATH, startOn }} />
}
