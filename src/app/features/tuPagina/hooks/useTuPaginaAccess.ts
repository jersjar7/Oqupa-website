// NEG-22 — who may open «Tu página y QR».
//
// An active ADMIN of an inmobiliaria in her company context, while the
// switches are on (TU_PAGINA_SWITCHES, all off on production). This decides
// only what is SHOWN: every change is decided again by the server
// (inmobiliaria.updateProfile) and the numbers by the rules
// (inmobiliariaStats: the admins only). Kept apart from the reads so the
// dashboard shell can ask without loading them.
import { useCapabilitySwitchState } from '@/lib/capabilitySwitches'
import { useAccountContext } from '@/app/features/account/accountContext'
import { TU_PAGINA_SWITCHES } from '../lib/tuPagina'

export type TuPaginaAccess =
  | { status: 'loading' }
  | { status: 'off' }
  | { status: 'on'; inmId: string; inmName: string }

export function useTuPaginaAccess(): TuPaginaAccess {
  const a = useCapabilitySwitchState(TU_PAGINA_SWITCHES[0])
  const b = useCapabilitySwitchState(TU_PAGINA_SWITCHES[1])
  const c = useCapabilitySwitchState(TU_PAGINA_SWITCHES[2])
  const { ctx, settled } = useAccountContext()
  if ([a, b, c].includes('loading')) return { status: 'loading' }
  if (!(a && b && c)) return { status: 'off' }
  if (!settled) return { status: 'loading' }
  if (!ctx || ctx.kind !== 'member' || ctx.role !== 'admin') return { status: 'off' }
  return { status: 'on', inmId: ctx.inmId, inmName: ctx.inmName }
}
