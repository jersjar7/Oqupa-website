// PRO-15 — is the signed-in person the administradora of a Gratis inmobiliaria,
// with `webNegocioFree` on? Decides what is SHOWN (the locked Negocio pages, the
// Gratis Resumen, Equipo with one place, Editar página without the cover); the
// server decides every read and change. The plan is the one Equipo and
// Propiedades read (membership.team); a failed read is "not Gratis": every
// screen stays as it was.
import { useEffect, useState } from 'react'
import { useCapabilitySwitchState } from '@/lib/capabilitySwitches'
import { useAccountContext } from '@/app/features/account/accountContext'
import { useViewAsOrSelf } from '@/app/components/shell/viewAsContext'
import { readPlanShared, type Plan } from '@/app/features/negocio/useNegocioPlan'
import { NEGOCIO_FREE_SWITCH } from './negocioFreeWords'

/**
 * `loading`: the switch or her account is still being read. `checking`: she is
 * an administradora and her plan is being read — a page that can show what it
 * showed before meanwhile (Resumen) does; one that is heavy waits.
 */
export type GratisInm =
  | { status: 'loading' }
  | { status: 'checking' }
  | { status: 'off' }
  | { status: 'on'; inmId: string; inmName: string }

export function useGratisInm(): GratisInm {
  const on = useCapabilitySwitchState(NEGOCIO_FREE_SWITCH)
  const { ctx, settled } = useAccountContext()
  const viewAs = useViewAsOrSelf()
  const admin = on === true && settled && viewAs === 'self' && ctx?.kind === 'member' && ctx.role === 'admin' ? ctx : null
  const inmId = admin ? admin.inmId : null
  const [read, setRead] = useState<{ inmId: string; plan: Plan | null } | null>(null)
  useEffect(() => {
    if (!inmId) return
    let live = true
    void readPlanShared(inmId).then((plan) => { if (live) setRead({ inmId, plan }) })
    return () => { live = false }
  }, [inmId])
  if (on === 'loading') return { status: 'loading' }
  if (!on || viewAs !== 'self') return { status: 'off' }
  if (!settled) return { status: 'loading' }
  if (!admin) return { status: 'off' }
  if (read?.inmId !== admin.inmId) return { status: 'checking' }
  return read.plan === 'gratis' ? { status: 'on', inmId: admin.inmId, inmName: admin.inmName } : { status: 'off' }
}
