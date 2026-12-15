import {
  OAuthProvider,
  reauthenticateWithPopup,
  revokeAccessToken,
  browserPopupRedirectResolver,
} from 'firebase/auth'
import { auth } from '@/lib/firebase'

/**
 * ACC-17e — an account that signs in with Apple gives its Sign in with Apple
 * token back when it is deleted (App Store guideline 5.1.1(v)). Firebase keeps
 * no Apple token, so Apple asks the person again, and the fresh access token
 * is revoked through Firebase (which needs the Apple provider's code-flow
 * configuration: Team ID, Key ID, private key).
 *
 * The person's choices stop the deletion: closing Apple's window, a blocked
 * window, another Apple ID, no connection. After such a stop the page offers
 * «Eliminar sin confirmar con Apple» ({ skipApple: true }). Everything else — the revoke
 * failing, no token coming back, an unexpected error — is logged and the
 * deletion goes on: Apple must never be the reason an account cannot be
 * deleted. The token itself is never logged.
 *
 * Call it straight from the press, before anything else is awaited: Safari
 * blocks a window opened after an await.
 */
export const APPLE_CANCELLED = 'No se eliminó tu cuenta. Para eliminarla, confirma con Apple que eres tú.'
const APPLE_BLOCKED = 'Tu navegador bloqueó la ventana de Apple. Permite las ventanas emergentes para oqupa.com e intenta de nuevo. Tu cuenta no se eliminó.'
const APPLE_OTHER_ID = 'Confirma con la misma cuenta de Apple con la que entras a Oqupa. Tu cuenta no se eliminó.'
const APPLE_OFFLINE = 'Error de conexión a internet. Verifica tu conexión e intenta de nuevo. Tu cuenta no se eliminó.'

export type AppleStep = { proceed: true; revoked: boolean } | { proceed: false; message: string }

function codeOf(e: unknown): string {
  const c = (e as { code?: unknown } | null)?.code
  return typeof c === 'string' ? c : ''
}

export async function confirmAppleBeforeDeletion({ skipApple = false }: { skipApple?: boolean } = {}): Promise<AppleStep> {
  const user = auth.currentUser
  if (!user || !user.providerData.some((p) => p?.providerId === 'apple.com')) {
    return { proceed: true, revoked: false }
  }
  // Review #2/#3: someone who can no longer use that Apple ID, or whose
  // browser (an in-app webview) cannot open Apple's window, chooses
  // «Eliminar sin confirmar con Apple» after a stop. Deleting must stay
  // possible; only the revoke is skipped.
  if (skipApple) {
    console.warn('[ACC-17e] deleting without asking Apple (the person chose to skip); Apple token not revoked')
    return { proceed: true, revoked: false }
  }
  const provider = new OAuthProvider('apple.com')
  let token: string | undefined
  try {
    const result = await reauthenticateWithPopup(user, provider, browserPopupRedirectResolver)
    token = OAuthProvider.credentialFromResult(result)?.accessToken
  } catch (e) {
    switch (codeOf(e)) {
      case 'auth/popup-closed-by-user':
      case 'auth/cancelled-popup-request':
      case 'auth/user-cancelled':
        return { proceed: false, message: APPLE_CANCELLED }
      case 'auth/popup-blocked':
        return { proceed: false, message: APPLE_BLOCKED }
      case 'auth/user-mismatch':
        return { proceed: false, message: APPLE_OTHER_ID }
      case 'auth/network-request-failed':
        return { proceed: false, message: APPLE_OFFLINE }
      default:
        console.warn('[ACC-17e] Apple re-prompt failed; deleting without the revoke', codeOf(e) || 'unknown')
        return { proceed: true, revoked: false }
    }
  }
  if (!token) {
    console.warn('[ACC-17e] Apple returned no access token (is the code-flow configuration set?); deleting without the revoke')
    return { proceed: true, revoked: false }
  }
  try {
    await revokeAccessToken(auth, token)
    return { proceed: true, revoked: true }
  } catch (e) {
    console.warn('[ACC-17e] Apple token revoke failed; deleting anyway', codeOf(e) || (e instanceof Error ? e.name : 'unknown'))
    return { proceed: true, revoked: false }
  }
}
