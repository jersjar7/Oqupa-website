// ONB-04 — the website contact path's states as concept batches A and E draw
// them: the unconfirmed-email gate at Contactar (w-verifygate, C61), the code
// expired (w-phone2-expired, B27), too many tries (w-phone2-toomany, B28) and
// the number already on another finished account (w-phone-taken, C59).
//
// Behind `webContactStates` (config/capabilities.switches), off until written
// true, and only with the windows these states live in: DISC-21's contact flow
// (`webContactFlow`) and DISC-11's Entrar window (`webAccount`). Off, every
// window is exactly DISC-21's.
//
// NOT a security boundary. getListingContact on the server still refuses the
// number to an unconfirmed email or an account with no phone linked; Firebase
// Auth decides whether a code is right, expired or locked, and the
// releasePhoneFromUnfinishedAccount function whether a number may move. These
// functions only choose which drawing the person sees.
import { useCapabilitySwitch } from '@/lib/capabilitySwitches'
import type { ContactDenialReason } from '@/services/contactService'
import { CODE_EXPIRED_LINE, CODE_LOCKED_LINE } from '@/app/components/ui/CodeField'
import { CONTACT_FLOW_SWITCH } from './contactFlow'

export const CONTACT_STATES_SWITCH = 'webContactStates'

/** On only with the contact flow on: the states live in its windows. */
export function useContactStates(): boolean {
  const states = useCapabilitySwitch(CONTACT_STATES_SWITCH)
  const flow = useCapabilitySwitch(CONTACT_FLOW_SWITCH)
  return states && flow
}

export const CONTACT_STATES_COPY = {
  // w-phone2-expired (B27, the app's B35 words — notes for builders, batch E #2)
  expired: CODE_EXPIRED_LINE,
  sendAnother: 'Enviar otro código',
  changeNumber: 'Cambiar número',
  // w-phone2-toomany (B28)
  tooMany: CODE_LOCKED_LINE,
  tooManyNote: 'Tu número no cambió y no perdiste nada. Vuelve a esta ventana en unos minutos.',
  // w-phone-taken (C59)
  takenTitle: 'Este celular ya está en otra cuenta',
  useThatAccount: 'Entrar con esa cuenta',
  useAnotherNumber: 'Usar otro número',
  notYours: '¿No reconoces esa cuenta?',
  writeUs: 'Escríbenos',
  // w-verifygate (C61)
  gateTitle: 'Confirma tu correo',
  gateLead: 'Para contactar y publicar, abre el enlace que te enviamos a',
} as const

/** Which drawn state a failed code shows, or null for the code's own sentence. */
export type CodeTrouble = 'expired' | 'locked' | 'taken'

export function codeTroubleFor(code: string): CodeTrouble | null {
  switch (code) {
    case 'auth/code-expired':
    case 'auth/session-expired':
      return 'expired'
    case 'auth/too-many-requests':
      return 'locked'
    // A FINISHED account holds the number: releaseCollidedPhone re-throws the
    // server's refusal as credential-already-in-use; a collision with no proof
    // to hand over arrives as the SDK's own code.
    case 'auth/credential-already-in-use':
    case 'auth/account-exists-with-different-credential':
      return 'taken'
    default:
      return null
  }
}

/**
 * C59's line. «la cuenta que entra con c••••••@gmail.com» needs the server to
 * name it; without a name (a phone-only account, or a server that does not
 * send one yet) the same line says «otra cuenta» (missing-designs.md, ONB-04).
 */
export function takenLine(phoneDigitsShown: string, maskedEmail: string | null): { before: string; email: string | null; after: string } {
  // Without a name there is no account to send her to (it may be phone-only,
  // which the website cannot enter): only «Usa otro número» (hostile r1 #1).
  return maskedEmail
    ? { before: `El +51 ${phoneDigitsShown} es de la cuenta que entra con `, email: maskedEmail, after: '. Entra con esa cuenta, o usa otro número.' }
    : { before: `El +51 ${phoneDigitsShown} es de otra cuenta`, email: null, after: '. Usa otro número.' }
}

// A masked address: something, at least one bullet, @, a domain. No spaces.
const MASKED = /^[^\s@]*•[^\s@]*@[^\s@]+\.[^\s@]+$/u

/**
 * The masked address the server attached to the refusal. Only an address
 * that IS masked is ever shown: a plain one (a server bug) shows nothing.
 */
export function maskedEmailOf(err: unknown): string | null {
  const value = (err as { maskedEmail?: unknown } | null)?.maskedEmail
  if (typeof value !== 'string' || value.length > 254) return null
  return MASKED.test(value) ? value : null
}

/**
 * Whether the gate can help this account: it resends the link to its address
 * and changes the address with its password. An account with no address, or
 * a Google/Apple one with no password, keeps the old gate to the steps
 * (hostile r1 #3).
 */
export function canShowVerifyGate(
  firebaseUser: { email?: string | null; providerData?: { providerId: string }[] } | null | undefined,
): boolean {
  if (!firebaseUser?.email) return false
  return (firebaseUser.providerData ?? []).some((p) => p.providerId === 'password')
}

/**
 * Whether a refusal opens «Confirma tu correo» over the listing. The server
 * checks the phone before the email, so an unconfirmed account with no phone
 * is refused for the phone: our own record of the email decides then. A
 * record that is behind (confirmed elsewhere) costs one look — the gate asks
 * Firebase at once and moves on by itself.
 */
export function opensVerifyGate(reason: ContactDenialReason, emailVerified: boolean): boolean {
  if (reason === 'needs-email-verification') return true
  if (reason === 'needs-phone-verification' || reason === 'needs-phone-reverification') return !emailVerified
  return false
}
