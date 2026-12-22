// VAR-04 — the account at phone width (concept L41–L43, L49–L50, L84–L93:
// m-w-tu, m-w-tu-in, m-w-signin, m-w-google, m-w-delete-ios, m-w-deleted,
// m-w-email, m-w-signup, m-w-verifyemail, m-w-emailok-ios, m-w-newpass-ios).
//
// One server switch, `phoneAccount`, off until it is turned on. Off, every page
// is exactly as before, and the new addresses send people to the pages that
// already existed. The switch decides what is SHOWN; who may do what stays with
// Firebase Auth, the rules and the server.
import { useCapabilitySwitch, useCapabilitySwitchState } from '@/lib/capabilitySwitches'
import { HELP_PATH } from '@/app/features/help/helpModel'
import { LIBRO_ROUTE } from '@/app/components/shell/PhoneFooter'

export { resolveAuthDomain } from '@/lib/authDomain'

export const PHONE_ACCOUNT_SWITCH = 'phoneAccount'

export function usePhoneAccount(): boolean {
  return useCapabilitySwitch(PHONE_ACCOUNT_SWITCH)
}

export function usePhoneAccountState(): boolean | 'loading' {
  return useCapabilitySwitchState(PHONE_ACCOUNT_SWITCH)
}

/** The page the Tú tab always opens. */
export const TU_PATH = '/tu'
/** The sign-in page, used only for protected links (concept L43). */
export const ENTRAR_PATH = '/entrar'
export const CREAR_CUENTA_PATH = '/crear-cuenta'
export const ELIMINAR_CUENTA_PATH = '/eliminar-cuenta'

/** The pages that are the sign-in itself: a way back never points at them. */
const SIGN_IN_PAGES = [ENTRAR_PATH, CREAR_CUENTA_PATH]

/**
 * A way back that is safe to follow: an address inside this site, never
 * another site (an open redirect after sign-in) and never the sign-in page
 * itself. Anything else is Tú.
 */
export function safeReturnPath(raw: string | null | undefined): string {
  if (typeof raw !== 'string' || raw === '') return TU_PATH
  if (!raw.startsWith('/') || raw.startsWith('//') || raw.includes('\\')) return TU_PATH
  const path = raw.split(/[?#]/)[0] ?? ''
  if (SIGN_IN_PAGES.includes(path)) return TU_PATH
  return raw
}

/** «/entrar» with the page to come back to, for a protected link. */
export function entrarUrl(returnTo: string): string {
  const back = safeReturnPath(returnTo)
  return back === TU_PATH && returnTo !== TU_PATH ? ENTRAR_PATH : `${ENTRAR_PATH}?volver=${encodeURIComponent(back)}`
}

export interface TuRow {
  id: 'propiedades' | 'notificaciones' | 'pagos' | 'ajustes' | 'ayuda' | 'libro' | 'terminos' | 'cookies'
  label: string
  /** Absent for Cookies, which opens the cookie choices. */
  to?: string
}

/**
 * The Tú page's rows, in the drawn order (L41 signed out, L42 signed in).
 * Cookies are always present so the choices can be changed from the menu.
 */
export function tuRows(signedIn: boolean): TuRow[] {
  const common: TuRow[] = [
    { id: 'ayuda', label: 'Ayuda', to: HELP_PATH },
    { id: 'libro', label: 'Libro de Reclamaciones', to: LIBRO_ROUTE },
    { id: 'terminos', label: 'Términos y privacidad', to: '/terms' },
    { id: 'cookies', label: 'Cookies' },
  ]
  if (!signedIn) return common
  return [
    { id: 'propiedades', label: 'Propiedades a tu cargo', to: '/app/listings' },
    { id: 'notificaciones', label: 'Notificaciones', to: '/app/notificaciones' },
    { id: 'pagos', label: 'Pagos', to: '/app/payments' },
    { id: 'ajustes', label: 'Ajustes', to: '/ajustes' },
    ...common,
  ]
}
