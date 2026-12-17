// DISC-37 — reading `houses/{id}` (LST-02). Allowed by the rules only while
// the flag `sharedHousesRead` is on; a refusal is an answer like any other
// failure: the caller falls back to today's page.
import { collection, doc, documentId, getDoc, getDocs, query, where } from 'firebase/firestore'
import { db } from '@/lib/firebase'
import { parseHouse, type HouseDoc } from './sharedHouse'

/** Firestore's `in` takes at most 30 values. */
const CHUNK = 30

export const houseService = {
  async readHouse(houseId: string): Promise<HouseDoc | null> {
    const snap = await getDoc(doc(db, 'houses', houseId))
    return snap.exists() ? parseHouse(snap.id, snap.data()) : null
  },

  async readHouses(houseIds: string[]): Promise<Map<string, HouseDoc>> {
    const out = new Map<string, HouseDoc>()
    for (let i = 0; i < houseIds.length; i += CHUNK) {
      const chunk = houseIds.slice(i, i + CHUNK)
      const snap = await getDocs(query(collection(db, 'houses'), where(documentId(), 'in', chunk)))
      for (const d of snap.docs) {
        const house = parseHouse(d.id, d.data())
        if (house) out.set(d.id, house)
      }
    }
    return out
  },
}
