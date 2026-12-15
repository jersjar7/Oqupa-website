// DISC-11 — the website account (concept W-C1…W-C9, W-I9, W-I10):
//   Entrar over the page the person is on (Google, Apple, then email), the
//   avatar menu with the two doors into business, Ajustes with a left menu,
//   Cambiar celular, Cerrar sesión back to the map, Eliminar la cuenta and
//   Cuenta eliminada.
//
// Behind the `webAccount` server switch (config/capabilities, off on
// production): off, every screen is exactly as before DISC-11. The switch
// only decides what is SHOWN; who may do what stays with Firebase Auth, the
// rules and the server (deleteUserAccount, the phone link).
import { useCapabilitySwitch, useCapabilitySwitchState } from '@/lib/capabilitySwitches'
import type { AccountContext } from '@/app/features/account/accountContext'

export const WEB_ACCOUNT_SWITCH = 'webAccount'

export function useWebAccount(): boolean {
  return useCapabilitySwitch(WEB_ACCOUNT_SWITCH)
}

export function useWebAccountState(): boolean | 'loading' {
  return useCapabilitySwitchState(WEB_ACCOUNT_SWITCH)
}

/**
 * Where a sign-in from the Entrar window goes. The same test as the sign-in
 * page's GuestGuard: only an account with a confirmed email, a name and a
 * confirmed phone stays where it was; anything else goes through the steps
 * (/app/verify), which bring it back here. Email confirmation is never
 * skipped.
 */
export function landingAfterEntrar(
  firebaseUser: { emailVerified: boolean } | null,
  user: { name?: string; isPhoneVerified?: boolean } | null,
  opts: { phoneOverPage?: boolean } = {},
): 'stay' | 'verify' {
  // DISC-21: opened by the contact gate, the listing asks for the phone itself
  // («Tu celular» over the listing); email and name still go through the steps.
  const phoneDone = opts.phoneOverPage || user?.isPhoneVerified
  const done = Boolean(firebaseUser?.emailVerified && user?.name?.trim() && phoneDone)
  return done ? 'stay' : 'verify'
}

export interface WorkDoor {
  id: 'asesor' | 'negocio'
  label: string
  to: string
}

/**
 * "¿Trabajas en bienes raíces?" in the avatar menu (W-C2): Soy asesor and
 * Oqupa Negocio para inmobiliarias. A verified asesor is one already; a member
 * of an inmobiliaria has her Negocio in the top bar, so she sees neither.
 */
export function workDoors(ctx: AccountContext | null, isVerifiedRealtor: boolean): WorkDoor[] {
  if (ctx?.kind === 'member') return []
  const doors: WorkDoor[] = []
  if (!isVerifiedRealtor && ctx?.kind !== 'independent') {
    doors.push({ id: 'asesor', label: 'Soy asesor', to: '/app/realtor-registration' })
  }
  doors.push({ id: 'negocio', label: 'Oqupa Negocio para inmobiliarias', to: '/app/inmobiliaria/crear' })
  return doors
}

export interface DeleteAccountLines {
  goes: string[]
  stays: string[]
  /** The hand-over rule, one line, for the titular of an inmobiliaria only. */
  handOver: string | null
}

/**
 * "Antes de eliminar tu cuenta" (W-I9) — the same two lists as the phone.
 * The titular's company listings carry her as owner today, so the server
 * retires them with her account until the heir picker (ACC-12) exists: she is
 * told so, in one line, and never promised that they stay.
 *
 * An answer that could not be read is never taken for "no" (review round 1,
 * M3): `ctx` 'unknown' (her inmobiliaria could not be read) or `isTitular`
 * 'unknown' say the rule as a condition, so a titular is always told.
 */
export function deleteAccountLines(
  ctx: AccountContext | 'unknown' | null,
  isTitular: boolean | 'unknown',
): DeleteAccountLines {
  const goes = ['Tu perfil y tu cuenta', 'Las propiedades publicadas a tu nombre', 'Tus guardados y a quién sigues']
  const law = 'Algunos datos se guardan el tiempo que exige la ley.'
  const rule = 'antes, pásala a otra persona escribiéndonos desde Ayuda; si no, sus publicaciones se retiran con tu cuenta.'
  if (ctx === 'unknown') {
    return { goes, stays: [law], handOver: `Si eres titular de una inmobiliaria, ${rule}` }
  }
  if (ctx?.kind === 'member' && isTitular === true) {
    return { goes, stays: [law], handOver: `Eres titular de ${ctx.inmName}: ${rule}` }
  }
  if (ctx?.kind === 'member' && isTitular === 'unknown') {
    return { goes, stays: [law], handOver: `Si eres titular de ${ctx.inmName}, ${rule}` }
  }
  if (ctx?.kind === 'member') {
    return { goes, stays: [`Lo publicado como ${ctx.inmName} sigue con ${ctx.inmName}`, law], handOver: null }
  }
  return { goes, stays: [law], handOver: null }
}
