// STU-WEB-PROJ — who sees Mis proyectos and the video page: behind the server switches `estudioIA` AND `estudioAutoVideo` (off on
// production). Her own account, or the inmobiliaria's when she is an active member (an asesor sees only the projects she made; the
// server decides again on every read). `accountKey` is her uid, or `inm_<inmId>`.
import { useCapabilitySwitchState } from '@/lib/capabilitySwitches'
import { useAccountContext } from '@/app/features/account/accountContext'
import { useAuthStore } from '@/stores/authStore'

export const PROJECT_SWITCHES = ['estudioIA', 'estudioAutoVideo'] as const

export type ProjectsAccess =
  | { status: 'loading' }
  | { status: 'off' }
  | { status: 'on'; uid: string; accountKey: string; companyName: string | null }

export function useProjectsAccess(): ProjectsAccess {
  const ia = useCapabilitySwitchState(PROJECT_SWITCHES[0])
  const video = useCapabilitySwitchState(PROJECT_SWITCHES[1])
  const { ctx, settled } = useAccountContext()
  const uid = useAuthStore((s) => s.firebaseUser?.uid ?? null)
  if (ia === 'loading' || video === 'loading') return { status: 'loading' }
  if (!(ia && video) || !uid) return { status: 'off' }
  if (!settled) return { status: 'loading' }
  if (ctx && ctx.kind === 'member') return { status: 'on', uid, accountKey: `inm_${ctx.inmId}`, companyName: ctx.inmName ?? null }
  return { status: 'on', uid, accountKey: uid, companyName: null }
}
