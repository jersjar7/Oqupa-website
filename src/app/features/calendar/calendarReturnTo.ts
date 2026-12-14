// ASI-11 — where Google's answer lands. Google always returns the browser to
// /app/calendario (LEAD-05); that page then opens Mi perfil's card, or — when
// the connection began in la asistente's set-up — the set-up again, on its
// calendar step, or Mi asistente (ASI-12). Kept in this tab only (sessionStorage), and only a known
// place is ever honoured, so nothing in it can send the browser elsewhere.

const KEY = 'oqupa.calendarReturnTo'
export const PROFILE_RETURN = '/app/profile#calendario'
export const SETUP_RETURN = '/app/asistente/configurar'
/** ASI-12: «Conectar de nuevo» on Mi asistente (Calendario desconectado). */
export const MINE_RETURN = '/app/asistente'
const ALLOWED = new Set([PROFILE_RETURN, SETUP_RETURN, MINE_RETURN])

/** Called just before the browser goes to Google. */
export function rememberCalendarReturn(to: string): void {
  try {
    if (ALLOWED.has(to)) window.sessionStorage.setItem(KEY, to)
  } catch {
    // Storage off: Google's answer opens Mi perfil, as before.
  }
}

/** Where to go once Google's answer is sent; read once. */
export function takeCalendarReturnTo(): string {
  try {
    const to = window.sessionStorage.getItem(KEY)
    window.sessionStorage.removeItem(KEY)
    return to && ALLOWED.has(to) ? to : PROFILE_RETURN
  } catch {
    return PROFILE_RETURN
  }
}
