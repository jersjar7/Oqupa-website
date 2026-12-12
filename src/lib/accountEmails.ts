import { getFunctions, httpsCallable } from 'firebase/functions'

/**
 * PUB-11: "Confirma tu correo en Oqupa", "Restablece tu contraseña" and
 * "Confirma tu nuevo correo" are sent by our server on Oqupa's email layout
 * (from equipo@oqupa.com) when its `accountEmails` switch is on — the
 * `requestAccountEmail` callable in oqupa/functions (lib/account-emails.js).
 * Firebase still makes and checks the link's code; verification stays
 * required.
 *
 * Returns true when the server took the request (the email is queued, or —
 * for a password reset — deliberately not sent because the address has no
 * account; the page says the same either way, ADR-026). Returns false when the
 * switch is off or the server could not answer: the caller then sends
 * Firebase's email exactly as before, so the person always gets a link.
 * Throws, with the Firebase code the pages already handle, only for an answer
 * the person must see (too many tries, address taken, sign in again).
 */
export type AccountEmailKind = 'verifyEmail' | 'passwordReset' | 'emailChange'

export async function requestServerAccountEmail(
  kind: AccountEmailKind,
  fields: { email?: string; newEmail?: string } = {},
): Promise<boolean> {
  try {
    const call = httpsCallable<Record<string, unknown>, { handled?: boolean }>(
      getFunctions(undefined, 'southamerica-east1'),
      'requestAccountEmail',
    )
    const result = await call({ kind, ...fields })
    return result?.data?.handled === true
  } catch (err) {
    const authCode = (err as { details?: { authCode?: unknown } } | null)?.details?.authCode
    if (typeof authCode === 'string' && /^auth\/[a-z-]+$/.test(authCode)) {
      throw Object.assign(new Error(authCode), { code: authCode })
    }
    return false
  }
}
