// IA-30 — her approvals and her connections, read together (a waiting request is «En pausa» or «Permiso retirado» by its connection).
import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import { useConnections } from '@/app/features/aiConnections/useConnections'
import { useAccountContext } from '@/app/features/account/accountContext'
import { fetchApproval, fetchApprovals } from './approvalsService'
import type { ConnectionFacts } from './approvalsModel'

const retry = (count: number, err: unknown) =>
  !['permission-denied', 'failed-precondition'].includes((err as { code?: string } | null)?.code ?? '') && count < 2

export function useApprovals(uid: string | null | undefined, enabled: boolean, inmId: string | null = null) {
  return useQuery({
    queryKey: ['aiApprovals', 'list', uid, inmId],
    queryFn: () => (inmId ? fetchApprovals(uid!, inmId) : fetchApprovals(uid!)),
    enabled: enabled && !!uid,
    retry,
    staleTime: 15 * 1000,
  })
}

export function useApproval(uid: string | null | undefined, id: string, enabled: boolean) {
  return useQuery({
    queryKey: ['aiApprovals', 'one', uid, id],
    queryFn: () => fetchApproval(uid!, id),
    enabled: enabled && !!uid,
    retry,
    staleTime: 0,
  })
}

/** connectionId → its state and AI, from her own connection list. `ready` is false until it has been read. */
export function useConnectionFacts(uid: string | null | undefined): { facts: ConnectionFacts; ready: boolean } {
  const { state } = useConnections(uid ?? null)
  return useMemo(() => {
    const facts: ConnectionFacts = new Map()
    if (state.kind === 'ready') for (const r of state.rows) if (r.connectionId) facts.set(r.connectionId, { status: r.status, provider: r.provider })
    return { facts, ready: state.kind === 'ready' }
  }, [state])
}

/** The inmobiliaria she works in as an asesor (her approvals on its listings are hers to read), or null. */
export function useCompanyInmId(): string | null {
  const { ctx } = useAccountContext()
  return ctx && ctx.kind === 'member' ? ctx.inmId : null
}
