// ACT-CO — data for the company Actividad (Z50, Z51).
import { useQuery } from '@tanstack/react-query'
import { readTeam, readTeamList } from '@/app/features/inmobiliaria/services/membershipService'
import { fetchMyCompanyActivity, fetchTeamCompanyActivity } from './companyActivityService'

// A refusal by the rules will not change on its own; do not hammer them.
const retry = (count: number, err: unknown) =>
  !['permission-denied', 'failed-precondition'].includes((err as { code?: string } | null)?.code ?? '') && count < 2

/** What `uid` changed in the inmobiliaria (a member's whole view, an admin's «Mi actividad»). */
export function useOwnCompanyActivity(inmId: string, uid: string | null) {
  return useQuery({
    queryKey: ['activity', 'company', 'own', inmId, uid],
    queryFn: () => fetchMyCompanyActivity(inmId, uid!),
    enabled: !!uid && !!inmId,
    retry,
    staleTime: 30 * 1000,
  })
}

/** Everything the team changed — the administradora's «Sol del Norte» view. */
export function useTeamCompanyActivity(inmId: string, enabled: boolean) {
  return useQuery({
    queryKey: ['activity', 'company', 'team', inmId],
    queryFn: () => fetchTeamCompanyActivity(inmId),
    enabled: enabled && !!inmId,
    retry,
    staleTime: 30 * 1000,
  })
}

export interface Person { name: string; photoKey: string | null }

/** uid → name and photo, for the administradora's rows (membership.team is hers to read). */
export function useTeamPeople(inmId: string, enabled: boolean) {
  return useQuery({
    queryKey: ['activity', 'company', 'people', inmId],
    queryFn: async (): Promise<Record<string, Person>> => {
      const r = await readTeam(inmId)
      if (!r.ok) return {}
      return Object.fromEntries(r.team.members.map((m) => [m.uid, { name: m.name, photoKey: m.photoKey }]))
    },
    enabled: enabled && !!inmId,
    staleTime: 5 * 60 * 1000,
  })
}

/** The titular administradora's name, for a member's note («Carla, la administradora, …»). */
export function useAdminName(inmId: string, enabled: boolean) {
  return useQuery({
    queryKey: ['activity', 'company', 'admin', inmId],
    queryFn: async (): Promise<string | null> => {
      const r = await readTeamList(inmId)
      if (!r.ok) return null
      const a = r.members.find((m) => m.titular && m.role === 'admin') ?? r.members.find((m) => m.role === 'admin')
      return a ? a.name.trim().split(/\s+/)[0] ?? null : null
    },
    enabled: enabled && !!inmId,
    staleTime: 5 * 60 * 1000,
  })
}
