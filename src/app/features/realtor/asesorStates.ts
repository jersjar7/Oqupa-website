// PRO-13 — what an approved asesor sees on Soy asesor (/app/realtor-registration),
// concept batch C (Web PDF pp. 151–153):
//   C74 w-agentok-indep  «Ya eres asesor en Oqupa»
//   C75 w-join-noplace   he asked to join a Gratis inmobiliaria whose one
//                        place is taken: his request stays open until a day,
//                        he stays independent, his houses do not move
//   C76 w-join-closed    that request closed after 7 days
// The data is membership.mine's (PRO-00 adds `request.noPlace` and `closed`
// while the server's `cedePlace` is on). Behind `webAsesorStates` (with
// `soyAsesor`); off, the page is as before. A state the concept does not draw
// (a member, a request that only waits for a yes) keeps the page as before.
import { useCapabilitySwitchState } from '@/lib/capabilitySwitches'
import type { Mine } from '@/app/features/inmobiliaria/services/membershipService'

export const ASESOR_STATES_SWITCH = 'webAsesorStates'

export function useAsesorStatesState(): boolean | 'loading' {
  return useCapabilitySwitchState(ASESOR_STATES_SWITCH)
}

export type AsesorScreen =
  | { kind: 'ok' }
  | { kind: 'noplace'; inmName: string; until: number | null }
  | { kind: 'closed'; inmName: string; closedAt: number }
  | { kind: 'legacy' }

const nameOr = (name: string): string => name.trim() || 'La inmobiliaria'

/** `mine` null = memberships unknown (joining off, or the read failed). */
export function asesorScreen(mine: Mine | null): AsesorScreen {
  if (!mine) return { kind: 'ok' }
  if (mine.member) return { kind: 'legacy' }
  if (mine.request) {
    return mine.request.noPlace
      ? { kind: 'noplace', inmName: nameOr(mine.request.inmName), until: mine.request.expiresAt }
      : { kind: 'legacy' }
  }
  if (mine.closed) return { kind: 'closed', inmName: nameOr(mine.closed.inmName), closedAt: mine.closed.closedAt }
  return { kind: 'ok' }
}
