// IA-24 — who she is (an administradora of one inmobiliaria), and the team's connections loaded once per page.
import { useCallback, useEffect, useRef, useState } from 'react'
import { useAuthStore } from '@/stores/authStore'
import { useCapabilitySwitchState } from '@/lib/capabilitySwitches'
import { AI_CONNECTIONS_SWITCH } from '@/app/features/aiHelp/aiHelpWords'
import { useMembershipJoinState } from '@/app/features/inmobiliaria/inmobiliariaSwitches'
import { readMine, readTeam } from '@/app/features/inmobiliaria/services/membershipService'
import { readTeamConnections } from './aiTeamService'
import type { RoleMap, TeamRead } from './aiTeamModel'

export type AdminState = { kind: 'loading' } | { kind: 'off' } | { kind: 'signedOut' } | { kind: 'notAdmin' } | { kind: 'admin'; uid: string; inmId: string }

/** Behind `aiConnections` and the Equipo switches; only an active administradora gets in (the server checks every call again). */
export function useAdminInmobiliaria(): AdminState {
  const ai = useCapabilitySwitchState(AI_CONNECTIONS_SWITCH)
  const join = useMembershipJoinState()
  const uid = useAuthStore((s: { firebaseUser: { uid: string } | null }) => s.firebaseUser?.uid ?? null)
  const isInitialized = useAuthStore((s: { isInitialized: boolean }) => s.isInitialized)
  const [mine, setMine] = useState<{ inmId: string } | null | 'loading'>('loading')
  const on = ai === true && join === true
  useEffect(() => {
    if (!on || !uid) return
    let live = true
    void readMine(uid).then((out) => {
      if (!live) return
      const m = out.ok ? out.mine.member : null
      setMine(m && m.admin ? { inmId: m.inmId } : null)
    })
    return () => { live = false }
  }, [on, uid])
  if (ai === false || join === false) return { kind: 'off' }
  if (ai === 'loading' || join === 'loading' || !isInitialized) return { kind: 'loading' }
  if (!uid) return { kind: 'signedOut' }
  if (mine === 'loading') return { kind: 'loading' }
  return mine ? { kind: 'admin', uid, inmId: mine.inmId } : { kind: 'notAdmin' }
}

export type TeamState =
  | { kind: 'loading' }
  | { kind: 'failed'; message: string }
  | { kind: 'ready'; read: TeamRead; roles: RoleMap }

export function useTeamConnections(inmId: string | null): { state: TeamState; reload: () => Promise<void> } {
  const [state, setState] = useState<TeamState>({ kind: 'loading' })
  const alive = useRef(true)
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])
  const reload = useCallback(async () => {
    if (!inmId) return
    const [r, t] = await Promise.all([readTeamConnections(inmId), readTeam(inmId)])
    if (!alive.current) return
    if (!r.ok) { setState({ kind: 'failed', message: r.message }); return }
    // Roles come from the team list; if it fails the page still works, only without the role line.
    const roles: RoleMap = new Map(t.ok ? t.team.members.map((m) => [m.uid, { role: m.role }] as const) : [])
    setState({ kind: 'ready', read: r.value, roles })
  }, [inmId])
  useEffect(() => { void reload() }, [reload])
  return { state, reload }
}
