// ONB-03 — website create account as concept batch A draws it (C43–C52):
// step 1 email and password with the live rules (w-signup), the neutral
// failure (w-signup-taken), step 2 the four name fields and the one terms
// checkbox (w-signup-name, w-signup-name-error), step 3 «Revisa tu correo»
// with resend, change address and Ahora no (w-verifyemail, -resent, -change),
// and the page the confirmation link opens (w-emailok, w-emailok-expired).
//
// Behind the `webEmailSignUp` server switch (config/capabilities, off until
// written true), and only together with `webEmailSignIn` and `webAccount`: the
// steps live inside the Entrar window those two build. Off, every screen is
// exactly as before. The switch only decides what is SHOWN; who may create an
// account stays with Firebase Auth and the rules. Email confirmation is never
// skipped: the window moves on only when Firebase says the email is confirmed.
import { useCapabilitySwitch } from '@/lib/capabilitySwitches'
import { EMAIL_SIGNIN_SWITCH } from './emailSignIn'
import { WEB_ACCOUNT_SWITCH } from './webAccount'
import type { EntrarContact } from './entrarStore'

export const EMAIL_SIGNUP_SWITCH = 'webEmailSignUp'

/** On only with the window it lives in: webAccount and webEmailSignIn on too. */
export function useEmailSignUp(): boolean {
  const signUp = useCapabilitySwitch(EMAIL_SIGNUP_SWITCH)
  const signIn = useCapabilitySwitch(EMAIL_SIGNIN_SWITCH)
  const account = useCapabilitySwitch(WEB_ACCOUNT_SWITCH)
  return signUp && signIn && account
}


/** «Paso n de 3». */
export const SIGNUP_TOTAL_STEPS = 3
/** Seconds before Reenviar works again (drawn: «Reenviar en 0:42»). */
export const RESEND_COOLDOWN_SECONDS = 60
/** How often step 3 asks Firebase whether the email is confirmed. */
export const CONFIRM_POLL_MS = 4000

export function formatCountdown(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

export const SIGNUP_COPY = {
  step: (n: number) => `Paso ${n} de ${SIGNUP_TOTAL_STEPS}`,
  // step 1 · w-signup
  title: 'Crea tu cuenta',
  line: 'Con tu correo y una contraseña.',
  email: 'Correo',
  password: 'Contraseña',
  continue: 'Continuar',
  haveAccount: '¿Ya tienes cuenta?',
  enter: 'Entrar',
  invalidEmail: 'Ingresa un correo válido.',
  // w-signup-taken (ADR-026: the same words for a taken and a refused address)
  taken: 'No pudimos crear tu cuenta con este correo.',
  enterWithEmail: 'Entrar con mi correo',
  forgot: '¿Olvidaste tu contraseña?',
  socialHint: '¿Entraste con Google o Apple? Vuelve y usa ese botón.',
  tooMany: 'Demasiados intentos. Espera unos minutos antes de intentar de nuevo.',
  network: 'Error de conexión a internet. Verifica tu conexión e intenta de nuevo.',
  failed: 'No pudimos crear tu cuenta. Inténtalo de nuevo.',
  // step 2 · w-signup-name
  nameTitle: '¿Cómo te llamas?',
  nameLine: 'Escríbelo como en tu DNI.',
  first: 'Primer nombre',
  others: 'Otros nombres',
  optional: 'opcional',
  othersPlaceholder: 'Si tienes más de uno',
  paternal: 'Apellido paterno',
  maternal: 'Apellido materno',
  create: 'Crear mi cuenta',
  termsMissing: 'Márcala para crear tu cuenta.',
  // step 3 · w-verifyemail
  verifyTitle: 'Revisa tu correo',
  verifyLead: 'Te enviamos un enlace a',
  verifyRest: 'Ábrelo para confirmar que es tuyo. Cuando lo confirmes, esta ventana sigue sola.',
  spam: 'Si no lo ves, mira en Spam o Promociones.',
  resend: 'Reenviar correo',
  resendIn: (seconds: number) => `Reenviar en ${formatCountdown(seconds)}`,
  resent: 'Te enviamos otro enlace.',
  notYours: '¿No es tu correo?',
  change: 'Cámbialo',
  notNow: 'Ahora no',
  // w-verifyemail-change
  changeTitle: 'Cambia tu correo',
  changeLine: 'Te enviamos el enlace al correo nuevo. El anterior deja de servir.',
  cancel: 'Cancelar',
  sendLink: 'Enviar enlace',
  // Not drawn (missing-designs.md): only when the window no longer holds the
  // password she chose (opened again later) and Firebase asks for a recent sign-in.
  changePassword: 'Tu contraseña',
  // w-emailok, w-emailok-expired (oqupa.com/confirmar)
  okTitle: 'Correo confirmado',
  okBody: (first: string | null) =>
    `${first ? `Listo, ${first}.` : 'Listo.'} Ya puedes guardar casas y seguir inmobiliarias.`,
  toMap: 'Ir al mapa',
  // m-w-emailok-ios (VAR-04): the link opened on an iPhone after the account was made in the app.
  okBodyApp: 'Listo. Vuelve a la app de Oqupa: ya lo sabe.',
  openApp: 'Abrir la app',
  stayOnWeb: 'Seguir en la web',
  okApp: '¿Creaste tu cuenta en la app? Vuelve a la app: ya lo sabe.',
  okPhone: 'Para contactar o publicar te pediremos tu celular, una sola vez.',
  expiredTitle: 'Este enlace ya no sirve',
  expiredBody: 'Venció, o pediste uno más nuevo. Entra a Oqupa y te enviamos otro.',
  expiredEnter: 'Entrar',
  checking: 'Verificando tu correo...',
} as const

export type SignUpOutcome = 'neutral' | 'too-many' | 'network' | 'weak' | 'error'

/**
 * What a failed account creation shows. ADR-026: an address that already has
 * an account and an address Firebase refuses read exactly the same — «No
 * pudimos crear tu cuenta con este correo.» — with both ways forward. Only
 * answers that say nothing about the address keep their own words.
 */
export function signUpOutcome(code: string | undefined): SignUpOutcome {
  switch (code) {
    case 'auth/email-already-in-use':
    case 'auth/email-already-exists':
    case 'auth/credential-already-in-use':
    case 'auth/invalid-email':
    case 'auth/user-disabled':
      return 'neutral'
    case 'auth/too-many-requests':
      return 'too-many'
    case 'auth/network-request-failed':
      return 'network'
    case 'auth/weak-password':
    case 'auth/password-does-not-meet-requirements':
      return 'weak'
    default:
      return 'error'
  }
}

export interface NameParts {
  first: string
  others: string
  paternal: string
  maternal: string
}
export type NamePart = keyof NameParts

const NAME_CHARS = /^[\p{L}\p{M} '’.-]*$/u
const DIGITS = /\d/
const NAME_ERR = {
  missing: {
    first: 'Escribe tu primer nombre.',
    paternal: 'Escribe tu apellido paterno.',
    maternal: 'Escribe tu apellido materno.',
  },
  digits: 'No puede llevar números.',
  chars: "Usa solo letras, espacios, apóstrofo ('), guion (-) y punto (.).",
  long: 'Es demasiado largo.',
} as const

/**
 * The four fields as ACC-18 and the drawing ask: Primer nombre, Apellido
 * paterno and Apellido materno required, Otros nombres optional; letters,
 * spaces, apostrophe, hyphen and period, no digits (ADR-046 #10). «No tengo
 * apellido materno» waits on Jerson (ACC-18 question 3) and is not built.
 */
export function nameFieldErrors(parts: NameParts): Partial<Record<NamePart, string>> {
  const out: Partial<Record<NamePart, string>> = {}
  for (const key of ['first', 'others', 'paternal', 'maternal'] as const) {
    const value = parts[key].trim()
    const max = key === 'others' ? 100 : 50
    if (!value) {
      if (key !== 'others') out[key] = NAME_ERR.missing[key]
      continue
    }
    if (DIGITS.test(value)) out[key] = NAME_ERR.digits
    else if (!NAME_CHARS.test(value) || !/\p{L}/u.test(value)) out[key] = NAME_ERR.chars
    else if (value.length > max) out[key] = NAME_ERR.long
  }
  return out
}

/**
 * The name saved with the account: the four parts in order, as typed (the
 * service capitalizes it, ADR-060). Until ACC-18's rules land, the parts are
 * not stored separately — ACC-18 asks every account to confirm its split name
 * once, prefilled.
 */
export function fullNameFrom(parts: NameParts): string {
  return [parts.first, parts.others, parts.paternal, parts.maternal]
    .map((p) => p.trim())
    .filter(Boolean)
    .join(' ')
}

/** «Listo, Carmen.» — the first word of the saved name. */
export function firstNameOf(name: string | null | undefined): string | null {
  const first = (name ?? '').trim().split(/\s+/u)[0]
  return first ? first : null
}

/**
 * Where a new account goes once its email is confirmed. Batch A asks for the
 * phone only at contact or publish («Para contactar o publicar te pediremos
 * tu celular, una sola vez»): a plain sign-up stays on the page, signed in;
 * from the contact gate the listing asks for the phone over itself (DISC-21);
 * from PUBLICAR she goes on to publishing, whose guard asks for it.
 */
export function landingAfterSignUp(opener: Pick<EntrarContact, 'purpose'> | null): 'stay' | 'publish' {
  return opener?.purpose === 'publish' || opener?.purpose === 'join' ? 'publish' : 'stay'
}
