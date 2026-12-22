// VAR-04 — Google sign-in by redirect leaves the page and comes back to it,
// so a note in sessionStorage says «a sign-in is on its way back». Two jobs:
//   - the returning page finishes it (authService.completeGoogleRedirect);
//   - until it has, a new Google account with no profile must NOT be signed
//     out by the profile guard (authStore: heldForTerms), which would see an
//     account no page is creating. holdForRedirectReturn() marks the account
//     creation as in flight again, from main.tsx, before the store starts.
import { accountCreation } from '@/lib/accountCreation'

const KEY = 'oqupa_redirect_signin'
/** A note older than this is a sign-in that was abandoned at Google. */
export const REDIRECT_NOTE_TTL_MS = 10 * 60 * 1000

export function markRedirectStarted(now = Date.now()): void {
  try {
    sessionStorage.setItem(KEY, String(now))
  } catch {
    // No storage: the redirect still works; only the early hold is lost.
  }
}

export function redirectMarked(now = Date.now()): boolean {
  try {
    const at = Number(sessionStorage.getItem(KEY))
    return Boolean(at) && now - at < REDIRECT_NOTE_TTL_MS
  } catch {
    return false
  }
}

export function clearRedirectMarker(): void {
  try {
    sessionStorage.removeItem(KEY)
  } catch {
    // Nothing to clear.
  }
}

/** Pages that finish a redirect sign-in; the others let go of the hold. */
const HOSTS = ['/entrar', '/crear-cuenta', '/tu']

/**
 * Called once at start-up. When this page load is a sign-in coming back, the
 * account creation counts as in flight until the page that finishes it ends
 * it. Opened on any other page, the hold is dropped at once and the normal
 * rules apply.
 */
export function holdForRedirectReturn(pathname: string, now = Date.now()): boolean {
  if (!redirectMarked(now)) {
    clearRedirectMarker()
    return false
  }
  if (!HOSTS.includes(pathname)) {
    clearRedirectMarker()
    return false
  }
  accountCreation.begin()
  return true
}
