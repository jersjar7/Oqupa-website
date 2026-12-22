// PLN-01 — what the server last said about the plan, kept in this browser for one reason: once a plan is ending the server
// refuses every preview (PAY-03: plan_ending), so the Plan page could no longer show the end date or the amounts. These are
// the server's own numbers from the last healthy read, shown again, never worked out here. Per viewer, may be missing.
export interface LastPlan {
  renewsAt: number
  totalCents: number
  negocioCents: number
  asistenteCents: number | null
}

const key = (inmId: string) => `oqupa.plan.last.${inmId}`
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

export function rememberPlan(inmId: string, last: LastPlan): void {
  try { window.sessionStorage.setItem(key(inmId), JSON.stringify(last)) } catch { /* storage may be blocked */ }
}

export function recallPlan(inmId: string): LastPlan | null {
  try {
    const raw = window.sessionStorage.getItem(key(inmId))
    if (!raw) return null
    const x = JSON.parse(raw) as Partial<LastPlan> | null
    if (!x || !isNum(x.renewsAt) || !isNum(x.totalCents) || !isNum(x.negocioCents)) return null
    return { renewsAt: x.renewsAt, totalCents: x.totalCents, negocioCents: x.negocioCents, asistenteCents: isNum(x.asistenteCents) ? x.asistenteCents : null }
  } catch {
    return null
  }
}

// Stripe's page sends her back to /app/payments (the address the server hands it). The Plan page marks the trip just before
// leaving, so that return lands on Plan, as drawn (F73: «Vuelve a Plan»), and Pagos stays Pagos for everyone else.
const TRIP = 'oqupa.plan.portalTrip'
const TRIP_MS = 60 * 60 * 1000

export function markPortalTrip(now = Date.now()): void {
  try { window.sessionStorage.setItem(TRIP, String(now)) } catch { /* storage may be blocked */ }
}

/** True once, within an hour of leaving for Stripe's page. */
export function takePortalTrip(now = Date.now()): boolean {
  try {
    const at = Number(window.sessionStorage.getItem(TRIP))
    window.sessionStorage.removeItem(TRIP)
    return Number.isFinite(at) && at > 0 && now - at >= 0 && now - at < TRIP_MS
  } catch {
    return false
  }
}
