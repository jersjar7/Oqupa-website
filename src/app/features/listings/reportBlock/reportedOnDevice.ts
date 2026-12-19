// Listings reported from this browser (review 2026-11-02). Per-device only:
// the rules keep reports write-only, so the server cannot be asked. Shared by
// the old «Reportar anuncio» link and the ⋯ menu (GAP-02).
const REPORTED_KEY = 'oqupa_reported_listings_v1'

export function reportedIds(): string[] {
  try {
    const raw = localStorage.getItem(REPORTED_KEY)
    const ids: unknown = raw ? JSON.parse(raw) : []
    return Array.isArray(ids) ? ids.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}

export function markReported(listingId: string) {
  try {
    const ids = reportedIds()
    if (!ids.includes(listingId)) localStorage.setItem(REPORTED_KEY, JSON.stringify([...ids, listingId].slice(-200)))
  } catch {
    // A blocked storage only means the action stays available.
  }
}
