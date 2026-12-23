// ASI-18 — who is losing la asistente at the end of the period already paid (`ending`) and when. The admin may read the
// allocation copies of her own inmobiliaria (seatAllocations, spec 03 §6.1). A convenience for the Plan page; the server
// decides every change. A failed or refused read means "nobody is ending".
export interface EndingHolder { uid: string; endsAt: number }

const millis = (v: unknown): number | null => {
  if (typeof v === 'number' && Number.isFinite(v)) return v
  const t = v as { toMillis?: () => number } | null
  return t && typeof t.toMillis === 'function' ? t.toMillis() : null
}

export async function readEndingHolders(inmId: string, nowMs: number = Date.now()): Promise<EndingHolder[]> {
  try {
    const [{ collection, getDocs, query, where }, { db }] = await Promise.all([import('firebase/firestore'), import('@/lib/firebase')])
    const snap = await getDocs(query(collection(db, 'seatAllocations'), where('inmId', '==', inmId)))
    const out: EndingHolder[] = []
    snap.forEach((d) => {
      const x = d.data() as { uid?: unknown; state?: unknown; source?: unknown; endsAt?: unknown }
      const at = millis(x.endsAt)
      if (typeof x.uid === 'string' && x.state === 'ending' && x.source === 'stripe' && at !== null && at > nowMs) out.push({ uid: x.uid, endsAt: at })
    })
    return out
  } catch {
    return []
  }
}
