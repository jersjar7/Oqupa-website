// STU-WEB-REQ — who may open the Estudio IA video screens: behind the server switches `estudioIA` AND `estudioAutoVideo`
// (config/capabilities, off on production). The account is her own (uid), or `inm_<id>` when she is an active member of an
// inmobiliaria — any role: an asesora may ask for a video; whether she spends the company's credits or asks an admin is the
// server's decision at GENERAR. Buying credits is only for her own account or an admin (and needs `estudioCredits`).
// This decides what is SHOWN; the server decides every read and change again.
import { useCapabilitySwitchState } from '@/lib/capabilitySwitches'
import { useAccountContext, type AccountContext } from '@/app/features/account/accountContext'
import { useAuthStore } from '@/stores/authStore'

export type VideoAccess =
  | { status: 'loading' }
  | { status: 'off' }
  | { status: 'on'; uid: string; accountKey: string; company: { inmId: string; inmName: string; logoKey: string | null; role: 'admin' | 'asesor' } | null; canBuy: boolean; email: string | null }

/** Pure part: the account key and company, or 'wait' while her account is still being read. */
export function accountFor(uid: string | null, ctx: AccountContext | null, settled: boolean): { accountKey: string; company: Extract<VideoAccess, { status: 'on' }>['company'] } | null | 'wait' {
  if (!uid) return null
  if (!settled) return 'wait'
  if (ctx?.kind === 'member') return { accountKey: `inm_${ctx.inmId}`, company: { inmId: ctx.inmId, inmName: ctx.inmName, logoKey: ctx.logoKey, role: ctx.role } }
  return { accountKey: uid, company: null }
}

export function useStudioVideoAccess(): VideoAccess {
  const ia = useCapabilitySwitchState('estudioIA')
  const video = useCapabilitySwitchState('estudioAutoVideo')
  const credits = useCapabilitySwitchState('estudioCredits')
  const { ctx, settled } = useAccountContext()
  const fb = useAuthStore((s) => s.firebaseUser)
  const uid = fb?.uid ?? null
  if (ia === 'loading' || video === 'loading' || credits === 'loading') return { status: 'loading' }
  if (!(ia && video)) return { status: 'off' }
  const a = accountFor(uid, ctx, settled)
  if (a === 'wait') return { status: 'loading' }
  if (!a || !uid) return { status: 'off' }
  return { status: 'on', uid, accountKey: a.accountKey, company: a.company, canBuy: credits === true && (!a.company || a.company.role === 'admin'), email: fb?.email ?? null }
}
