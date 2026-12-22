// NEG-28 — the RUC and legal name an inmobiliaria's admin may read (inmobiliarias/{id}/private/legal, spec 03 §1.4.8).
// Shown on the review step so the person sees what goes on the receipt; the server takes the RUC from this same
// document when it opens Stripe's page (the screen never sends one). A failed or empty read is "no RUC".
export interface CompanyLegal { ruc: string | null; legalName: string | null }

export async function readCompanyLegal(inmId: string): Promise<CompanyLegal | null> {
  try {
    const [{ doc, getDoc }, { db }] = await Promise.all([import('firebase/firestore'), import('@/lib/firebase')])
    const snap = await getDoc(doc(db, 'inmobiliarias', inmId, 'private', 'legal'))
    if (!snap.exists()) return null
    const d = snap.data() as Record<string, unknown>
    const ruc = typeof d.ruc === 'string' && /^\d{11}$/.test(d.ruc) ? d.ruc : null
    if (!ruc) return null
    return { ruc, legalName: typeof d.legalName === 'string' && d.legalName.trim() ? d.legalName.trim() : null }
  } catch {
    return null
  }
}
