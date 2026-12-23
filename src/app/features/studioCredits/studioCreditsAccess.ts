// STU-L2 — who may open Comprar créditos and Movimientos de créditos, behind the server switches `estudioIA` AND
// `estudioCredits` (config/capabilities, like negocioSwitches.ts). Only the person's own account, or an inmobiliaria's
// ACTIVE ADMIN; an asesor member is turned away. This decides what is SHOWN: the server decides every read and purchase
// again (forbidden). accountKey is the person's uid, or `inm_<inmId>` for the inmobiliaria.
import { useCapabilitySwitchState } from '@/lib/capabilitySwitches'
import { useAccountContext, type AccountContext } from '@/app/features/account/accountContext'
import { useAuthStore } from '@/stores/authStore'

export const STUDIO_SWITCHES = ['estudioIA', 'estudioCredits'] as const

export type StudioAccess =
  | { status: 'loading' }
  | { status: 'off' }
  | { status: 'denied' }
  | { status: 'on'; accountKey: string }

/** Pure part: the account key for this person, or null when she may not use the credits. */
export function accountKeyFor(uid: string | null, ctx: AccountContext | null, settled: boolean): string | null | 'wait' {
  if (!uid) return null
  if (!settled) return 'wait'
  if (!ctx) return uid // the account-context switch is off or unread: the person's own account
  if (ctx.kind === 'member') return ctx.role === 'admin' ? `inm_${ctx.inmId}` : null
  return uid
}

export function useStudioCreditsAccess(): StudioAccess {
  const ia = useCapabilitySwitchState(STUDIO_SWITCHES[0])
  const credits = useCapabilitySwitchState(STUDIO_SWITCHES[1])
  const { ctx, settled } = useAccountContext()
  const uid = useAuthStore((s) => s.firebaseUser?.uid ?? null)
  if (ia === 'loading' || credits === 'loading') return { status: 'loading' }
  if (!(ia && credits)) return { status: 'off' }
  const key = accountKeyFor(uid, ctx, settled)
  if (key === 'wait') return { status: 'loading' }
  return key ? { status: 'on', accountKey: key } : { status: 'denied' }
}
