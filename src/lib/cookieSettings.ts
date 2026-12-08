/**
 * Reopen the cookie banner so a visitor can change an earlier choice — from
 * the footer's "Cookies" link and the privacy page's "Cambiar mi elección".
 */
const OPEN_EVENT = 'oqupa:open-cookie-settings'

export function openCookieSettings(): void {
  try {
    window.dispatchEvent(new Event(OPEN_EVENT))
  } catch {
    /* no window (tests) */
  }
}

export function onOpenCookieSettings(listener: () => void): () => void {
  window.addEventListener(OPEN_EVENT, listener)
  return () => window.removeEventListener(OPEN_EVENT, listener)
}
