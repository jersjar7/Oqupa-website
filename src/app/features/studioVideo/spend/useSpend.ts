// STU-SPEND-APPROVAL — the administrator's waiting requests and one request, read from the server (never from a browser rule: the
// quotes are server-only). Only an active administrator of an inmobiliaria asks; everyone else reads nothing and sees nothing.
import { useQuery } from '@tanstack/react-query'
import { useStudioVideoAccess, type VideoAccess } from '../request/videoAccess'
import { spendList, spendRead, type SpendView } from '../studioVideoApi'

export type AdminAccess = Extract<VideoAccess, { status: 'on' }> & { company: NonNullable<Extract<VideoAccess, { status: 'on' }>['company']> }
export const isAdminAccess = (a: VideoAccess): a is AdminAccess => a.status === 'on' && a.company !== null && a.company.role === 'admin'

const POLL_MS = 20_000

/** The waiting requests (empty for anyone who is not an administrator). */
export function useSpendWaiting(): { access: VideoAccess; rows: SpendView[]; isLoading: boolean; error: boolean; refetch: () => void } {
  const access = useStudioVideoAccess()
  const admin = isAdminAccess(access)
  const q = useQuery({
    queryKey: ['studioSpend', 'list', admin ? access.accountKey : null],
    enabled: admin,
    refetchInterval: POLL_MS,
    staleTime: 10_000,
    queryFn: async () => {
      const out = await spendList({ accountKey: (access as AdminAccess).accountKey, uid: (access as AdminAccess).uid })
      if (!out.ok) throw new Error(out.code)
      return out.requests
    },
  })
  return { access, rows: admin ? (q.data ?? []) : [], isLoading: admin && q.isLoading, error: admin && q.isError, refetch: () => { void q.refetch() } }
}

/** One request, by the administrator or the member who asked. `null` data with no error = the server says it is not hers to see. */
export function useSpendOne(quoteId: string) {
  const access = useStudioVideoAccess()
  const on = access.status === 'on' && access.company !== null
  return {
    access,
    ...useQuery({
      queryKey: ['studioSpend', 'one', on ? access.accountKey : null, quoteId],
      enabled: on,
      staleTime: 0,
      queryFn: async (): Promise<SpendView | null> => {
        const out = await spendRead({ accountKey: (access as Extract<VideoAccess, { status: 'on' }>).accountKey, uid: (access as Extract<VideoAccess, { status: 'on' }>).uid }, quoteId)
        if (out.ok) return out.request
        if (out.code === 'not_found') return null
        throw new Error(out.code)
      },
    }),
  }
}
