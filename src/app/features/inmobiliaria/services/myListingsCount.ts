// NEG-11 — how many listings the creator has published, for the line that
// says they move to her inmobiliaria with her in charge (ADR-083). Drafts were
// never published. Never throws: a failed read is null and the line drops the
// number.
import { firestoreService } from '@/services/firestoreService'

export async function countMyListings(uid: string): Promise<number | null> {
  try {
    const listings = await firestoreService.getUserListings(uid)
    return listings.filter((l) => l.status !== 'draft').length
  } catch {
    return null
  }
}
