// NEG-29 — who already has la asistente, so the list offers only those who do not. The admin may read the allocation
// copies of her own inmobiliaria (seatAllocations, firestore.rules; spec 03 §6.1). It is a convenience, not the truth:
// a failed or refused read means "nobody", and the server's preview then counts only who would really be charged.
export async function readAsistenteHolders(inmId: string): Promise<string[]> {
  try {
    const [{ collection, getDocs, query, where }, { db }] = await Promise.all([import('firebase/firestore'), import('@/lib/firebase')])
    const snap = await getDocs(query(collection(db, 'seatAllocations'), where('inmId', '==', inmId)))
    const out: string[] = []
    snap.forEach((d) => {
      const x = d.data() as { uid?: unknown; state?: unknown }
      if (typeof x.uid === 'string' && (x.state === 'active' || x.state === 'ending')) out.push(x.uid)
    })
    return out
  } catch {
    return []
  }
}
