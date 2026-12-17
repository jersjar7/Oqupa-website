// PUB-23 — the houses behind her listings (LST-02: `houses/{houseId}`, world
// readable behind the `sharedHousesRead` rules flag), for «Lo ofrecen N» in
// Mis propiedades. Read only while the `sharedHouses` server switch is on and
// only for listings that have a house. A house that cannot be read (the rules
// flag off, a network error) simply shows no shared lines.
import { useQuery } from '@tanstack/react-query'
import { doc, getDoc } from 'firebase/firestore'
import { db } from '@/lib/firebase'
import { useCapabilitySwitch } from '@/lib/capabilitySwitches'
import type { Listing } from '@/types/listing'

export type HouseSummary = { summary?: Partial<Record<'venta' | 'alquiler', { onPinCount?: unknown } | null>> }

async function readHouses(ids: string[]): Promise<Map<string, HouseSummary>> {
  const out = new Map<string, HouseSummary>()
  await Promise.all(ids.map(async (id) => {
    try {
      const snap = await getDoc(doc(db, 'houses', id))
      if (snap.exists()) out.set(id, { summary: (snap.data() as HouseSummary).summary })
    } catch {
      // Not readable (flag off) or offline: no shared lines for this house.
    }
  }))
  return out
}

const EMPTY = new Map<string, HouseSummary>()

/** houseId → the house's summary, for the listings given. */
export function useSharedHouses(listings: Pick<Listing, 'houseId'>[]): Map<string, HouseSummary> {
  const on = useCapabilitySwitch('sharedHouses')
  const ids = [...new Set(listings.map((l) => l.houseId).filter((h): h is string => !!h))].sort()
  const q = useQuery({
    queryKey: ['sharedHouses', ids],
    queryFn: () => readHouses(ids),
    enabled: on && ids.length > 0,
    staleTime: 60_000,
  })
  return on && q.data ? q.data : EMPTY
}
