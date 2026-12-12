// F-06 — the person's own Papelera entries (services/papeleraService).
import { useQuery } from '@tanstack/react-query'
import { fetchMyTrash } from '../services/papeleraService'
import { PAPELERA_QUERY_KEY } from '../papeleraSwitch'

/** Off until `enabled` (the page's switch). */
export function useMyTrash(uid: string | null | undefined, enabled: boolean) {
  return useQuery({
    queryKey: [...PAPELERA_QUERY_KEY, 'mine', uid],
    queryFn: () => fetchMyTrash(uid!),
    enabled: enabled && !!uid,
    // A refusal by the rules (the `papeleraRead` flag off) or a missing index
    // will not change on its own; do not hammer them.
    retry: (count, err) => !['permission-denied', 'failed-precondition'].includes((err as { code?: string } | null)?.code ?? '') && count < 2,
    staleTime: 30 * 1000,
  })
}
