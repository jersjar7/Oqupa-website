// NEG-20 — when the business Resumen and Propiedades replace Mi panel and
// Mis propiedades. Only for an active member of an open inmobiliaria (NEG-13's
// account context), and only while the server switches they need are on —
// all off on production, so every screen there stays as it was.
//
//   Propiedades  commandGateway + inmobiliarias + accountContext (listing.list)
//                + companyListings (representation.assign)
//   Resumen      the same + teamNumbers (the nightly team numbers), admins only
//   Analítica    the same + teamNumbers (NEG-24): any member; Equipo for admins
//   Grupos, bulk the same + listingGroups (LST-05): Mover a grupo, Pausar and
//                one-request Asignar asesor in Propiedades — admins, on Negocio
//
// This decides only what is SHOWN; every read and change is decided again by
// the server and the rules (`companyListingsRead`, `teamNumbersRead`).
import { useCapabilitySwitchState } from '@/lib/capabilitySwitches'
import { useAccountContext } from '@/app/features/account/accountContext'

export const PROPIEDADES_SWITCHES = ['commandGateway', 'inmobiliarias', 'accountContext', 'companyListings'] as const
export const RESUMEN_SWITCH = 'teamNumbers'
export const GROUPS_SWITCH = 'listingGroups'

export type NegocioPages =
  | { status: 'loading' }
  | { status: 'off' }
  | { status: 'on'; inmId: string; inmName: string; role: 'admin' | 'asesor'; resumen: boolean; teamNumbers: boolean; groups: boolean }

export function useNegocioPages(): NegocioPages {
  const gateway = useCapabilitySwitchState(PROPIEDADES_SWITCHES[0])
  const inm = useCapabilitySwitchState(PROPIEDADES_SWITCHES[1])
  const context = useCapabilitySwitchState(PROPIEDADES_SWITCHES[2])
  const company = useCapabilitySwitchState(PROPIEDADES_SWITCHES[3])
  const team = useCapabilitySwitchState(RESUMEN_SWITCH)
  const groups = useCapabilitySwitchState(GROUPS_SWITCH)
  const { ctx, settled } = useAccountContext()
  const all = [gateway, inm, context, company, team, groups]
  if (all.includes('loading')) return { status: 'loading' }
  if (!(gateway && inm && context && company)) return { status: 'off' }
  if (!settled) return { status: 'loading' }
  if (!ctx || ctx.kind !== 'member') return { status: 'off' }
  return { status: 'on', inmId: ctx.inmId, inmName: ctx.inmName, role: ctx.role, resumen: team === true && ctx.role === 'admin', teamNumbers: team === true, groups: groups === true }
}
