// Batch 4 (H4 w-props-lapsed, L78 m-w-negocio) — her inmobiliaria's plan, for
// the side menu's locks and the phone list's line. Read from the server
// (membership.team, the same answer Propiedades reads), only for an admin
// while groups are on; shared by the menu and the pages for a minute, so one
// page view asks once. A failed read is "not known": no lock, nothing said.
import { useEffect, useState } from 'react'
import { readTeam, type Places } from '@/app/features/inmobiliaria/services/membershipService'

export type Plan = Places['plan']

const TTL_MS = 60_000
const cache = new Map<string, { at: number; plan: Promise<Plan | null> }>()

export function readPlanShared(inmId: string, now = Date.now()): Promise<Plan | null> {
  const hit = cache.get(inmId)
  if (hit && now - hit.at < TTL_MS) return hit.plan
  const plan = readTeam(inmId).then((out) => (out.ok ? out.team.places.plan : null)).catch(() => null)
  cache.set(inmId, { at: now, plan })
  // A failed read is not remembered: the next page asks again.
  void plan.then((p) => { if (p === null && cache.get(inmId)?.plan === plan) cache.delete(inmId) })
  return plan
}

/** For tests. */
export function forgetPlans() { cache.clear() }

/** The plan, or null while unknown (not asked, loading, or the read failed). */
export function useNegocioPlan(inmId: string | null): Plan | null {
  const [plan, setPlan] = useState<{ inmId: string; plan: Plan | null } | null>(null)
  useEffect(() => {
    if (!inmId) return
    let live = true
    void readPlanShared(inmId).then((p) => { if (live) setPlan({ inmId, plan: p }) })
    return () => { live = false }
  }, [inmId])
  return inmId && plan?.inmId === inmId ? plan.plan : null
}

/** NEG-32: like `useNegocioPlan`, but says when the read is still going (`undefined`), so a page can wait instead of guessing. */
export function useNegocioPlanRead(inmId: string | null): Plan | null | undefined {
  const [plan, setPlan] = useState<{ inmId: string; plan: Plan | null } | null>(null)
  useEffect(() => {
    if (!inmId) return
    let live = true
    void readPlanShared(inmId).then((p) => { if (live) setPlan({ inmId, plan: p }) })
    return () => { live = false }
  }, [inmId])
  if (!inmId) return null
  return plan?.inmId === inmId ? plan.plan : undefined
}
