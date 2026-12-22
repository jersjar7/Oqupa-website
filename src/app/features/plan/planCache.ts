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
