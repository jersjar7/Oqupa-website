// NEG-34 — the month's Oportunidades allowance on the screen (LEAD-00):
// a Negocio team's shared «3 de hasta 5», or an asesor's own «0 de 1».
// Behind the server switch `claimsByPlan` (LEAD-04): off, the page is exactly as
// it was (5 a month each). Only decides what is SHOWN — claimOpportunity decides
// again on every claim, so a stale or missing number never lets anyone claim.
import { useQuery } from '@tanstack/react-query'
import { doc, getDoc } from 'firebase/firestore'
import { db } from '@/lib/firebase'
import { useAuthStore } from '@/stores/authStore'
import { useCapabilitySwitchState } from '@/lib/capabilitySwitches'
import { useAccountContext } from '@/app/features/account/accountContext'
import { allowanceOf, limaMonth, type Allowance } from '../lib/leadsAllowance'

export const CLAIMS_BY_PLAN_SWITCH = 'claimsByPlan'
const TEAM_LIMIT = 5
const FREE_LIMIT = 1

export type LeadsAllowance =
  | { status: 'loading' }
  | { status: 'off' }
  | { status: 'on'; allowance: Allowance }

/** The team's counter document: `{used, extra}`; a month not yet written is 0 used. null: could not be read. */
export async function readTeamUsage(inmId: string, month: string): Promise<{ used: number; extra: number } | null> {
  try {
    const snap = await getDoc(doc(db, 'opportunityUsage', `inm_${inmId}_${month}`))
    const d = snap.exists() ? (snap.data() as { used?: unknown; extra?: unknown }) : {}
    const used = typeof d.used === 'number' ? d.used : 0
    const extra = typeof d.extra === 'number' && d.extra > 0 ? Math.floor(d.extra) : 0
    return { used, extra }
  } catch {
    return null
  }
}

export function useLeadsAllowance(): LeadsAllowance {
  const on = useCapabilitySwitchState(CLAIMS_BY_PLAN_SWITCH)
  const { ctx, settled } = useAccountContext()
  const user = useAuthStore((s) => s.user)
  const month = limaMonth()
  const teamId = ctx?.kind === 'member' ? ctx.inmId : null
  const team = useQuery({
    // Under 'leads' so a claim (which invalidates it) refreshes the number.
    queryKey: ['leads', 'team-usage', teamId, month],
    queryFn: () => readTeamUsage(teamId!, month),
    enabled: on === true && !!teamId,
  })
  if (on === 'loading') return { status: 'loading' }
  if (!on) return { status: 'off' }
  if (!settled) return { status: 'loading' }
  if (ctx?.kind === 'member') {
    if (team.isLoading) return { status: 'loading' }
    const usage = team.data ?? null
    return {
      status: 'on',
      allowance: allowanceOf({
        scope: 'team', name: ctx.inmName, used: usage ? usage.used : null,
        limit: TEAM_LIMIT + (usage ? usage.extra : 0), month,
      }),
    }
  }
  const used = user && user.claimMonth === month ? user.claimsThisMonth : 0
  return { status: 'on', allowance: allowanceOf({ scope: 'asesor', name: 'Tú', used, limit: FREE_LIMIT, month }) }
}
