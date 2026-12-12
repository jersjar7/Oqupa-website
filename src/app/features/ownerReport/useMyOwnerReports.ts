// NEG-05 — the person's own owner reports (senderService.fetchMyOwnerReports).
import { useQuery } from '@tanstack/react-query'
import { fetchMyOwnerReports } from './senderService'
import { OWNER_REPORTS_QUERY_KEY } from './sender'

/** Off until `enabled` (the page's switch). */
export function useMyOwnerReports(uid: string | null | undefined, enabled: boolean) {
  return useQuery({
    queryKey: [...OWNER_REPORTS_QUERY_KEY, 'mine', uid],
    queryFn: () => fetchMyOwnerReports(uid!),
    enabled: enabled && !!uid,
    // A refusal by the rules (the `ownerReportsRead` flag off) or a missing
    // index will not change on its own; do not hammer them.
    retry: (count, err) => !['permission-denied', 'failed-precondition'].includes((err as { code?: string } | null)?.code ?? '') && count < 2,
    staleTime: 30 * 1000,
  })
}
