// ONB-02 — website email sign-in and passwords as concept batch A and D draw
// them: «Usar mi correo» inside the Entrar window (w-email), the neutral
// mismatch (w-email-nomatch), Olvidé mi contraseña with the same reply for any
// address (w-forgot, w-forgot-sent), the password link's page (w-newpass,
// w-newpass-expired, w-newpass-done) and Ajustes · Cambiar correo and Cambiar
// contraseña (w-x-emailchange, w-x-emailsent, w-x-password, w-x-password-wrong).
//
// Behind the `webEmailSignIn` server switch (config/capabilities, off until
// written true): off, every screen is exactly as before. The switch only
// decides what is SHOWN; who may sign in, and with what, stays with Firebase
// Auth, the rules and the server. Email confirmation is never skipped: a
// sign-in from any of these screens goes through /app/verify when the account
// is not finished.
import { useCapabilitySwitch } from '@/lib/capabilitySwitches'

export const EMAIL_SIGNIN_SWITCH = 'webEmailSignIn'

export function useEmailSignIn(): boolean {
  return useCapabilitySwitch(EMAIL_SIGNIN_SWITCH)
}

export const EMAIL_SIGNIN_COPY = {
  title: 'Entra con tu correo',
  email: 'Correo',
  password: 'Contraseña',
  forgotLink: '¿Olvidaste tu contraseña?',
  enter: 'Entrar',
  firstTime: '¿Primera vez en Oqupa?',
  create: 'Crear cuenta',
  createHere: 'Crear mi cuenta con este correo',
  mismatch: 'El correo y la contraseña no coinciden.',
  socialHint: '¿Entraste con Google o Apple? Vuelve y usa ese botón.',
  invalidEmail: 'Ingresa un correo válido.',
  noPassword: 'Escribe tu contraseña.',
  forgotTitle: '¿Olvidaste tu contraseña?',
  forgotLine: 'Escribe tu correo y te enviamos un enlace para crear una nueva.',
  send: 'Enviar enlace',
  sentTitle: 'Revisa tu correo',
  sent: (email: string) => `Si hay una cuenta con ${email}, te llegó un enlace para crear una contraseña nueva.`,
  sentSocial: '¿Entraste antes con Google o Apple? No necesitas contraseña: usa ese botón.',
  backToSignIn: 'Volver a entrar',
  resend: 'Reenviar correo',
  resent: 'Te enviamos otro enlace.',
  tooMany: 'Demasiados intentos. Espera unos minutos antes de intentar de nuevo.',
  network: 'Error de conexión a internet. Verifica tu conexión e intenta de nuevo.',
  sendFailed: 'No pudimos enviar el correo. Inténtalo de nuevo.',
} as const

const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function looksLikeEmail(value: string): boolean {
  return EMAIL_SHAPE.test(value.trim())
}

export type ForgotOutcome = 'sent' | 'too-many' | 'network' | 'invalid-email' | 'error'

/**
 * What Olvidé mi contraseña shows after asking for the link. ADR-026: the
 * reply never depends on whether the address has an account — so every "no
 * such account" answer Firebase could give (production hides it, a lighter
 * project may not) reads as sent. Only answers that say nothing about the
 * address are shown as failures.
 */
export function forgotOutcome(code: string | undefined): ForgotOutcome {
  switch (code) {
    case undefined:
    case 'auth/user-not-found':
    case 'auth/email-not-found':
    case 'auth/invalid-credential':
    case 'auth/user-disabled':
      return 'sent'
    case 'auth/too-many-requests':
      return 'too-many'
    case 'auth/network-request-failed':
      return 'network'
    case 'auth/invalid-email':
    case 'auth/missing-email':
      return 'invalid-email'
    default:
      return 'error'
  }
}

export function codeOf(err: unknown): string | undefined {
  return err && typeof err === 'object' && 'code' in err ? String((err as { code: unknown }).code) : undefined
}
