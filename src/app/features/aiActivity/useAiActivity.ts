import { useQuery } from '@tanstack/react-query'
import { readTeam } from '@/app/features/inmobiliaria/services/membershipService'
import { fetchTeamRows } from './aiActivityService'

const retry = (count: number, err: unknown) =>
  !['permission-denied', 'failed-precondition'].includes((err as { code?: string } | null)?.code ?? '') && count < 2

export function useTeamCompanyActivityRows(inmId: string) {
  return useQuery({ queryKey: ['aiActivity', 'team', inmId], queryFn: () => fetchTeamRows(inmId), enabled: !!inmId, retry, staleTime: 30_000 })
}

/** uid → name, from the team list she may read. */
export function useTeamPeopleNames(inmId: string) {
  return useQuery({
    queryKey: ['aiActivity', 'people', inmId],
    enabled: !!inmId,
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<Record<string, string>> => {
      const r = await readTeam(inmId)
      return r.ok ? Object.fromEntries(r.team.members.map((m) => [m.uid, m.name])) : {}
    },
  })
}
