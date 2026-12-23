// PUB-23 — the houses behind her listings (LST-02: `houses/{houseId}`, world
// readable behind the `sharedHousesRead` rules flag), for «Lo ofrecen N» in
// Mis propiedades. Read only while the `sharedHouses` server switch is on and
// only for listings that have a house. A house that cannot be read (the rules
// flag off, a network error) simply shows no shared lines.
//
// PUB-21b — and who the other offers are (E18 «Miguel y tú», E19 «Quiénes la
// ofrecen»): each other offer on the pin is read from its public listing (at
// most MAX_OFFERS per house). An offer that cannot be read is left out of the
// names; the count stays the house's own.
import { useQuery } from '@tanstack/react-query'
import { doc, getDoc } from 'firebase/firestore'
import { db } from '@/lib/firebase'
import { useCapabilitySwitch } from '@/lib/capabilitySwitches'
import type { Listing } from '@/types/listing'
import { offererOf, type OtherOfferer } from './sharedLines'

export type OfferEntry = { operationType: 'venta' | 'alquiler'; onPin: boolean; publishedAt: number }
export type HouseSummary = {
  summary?: Partial<Record<'venta' | 'alquiler', { onPinCount?: unknown } | null>>
  /** PUB-21b: the house's offers on the pin, by listing id. */
  offers?: Record<string, OfferEntry>
  /** PUB-21b: the offers read, by listing id (not every offer may be here). */
  offerers?: Record<string, OtherOfferer>
  /** PUB-41: the offer the house names as its confirmed owner's (written only by the server). */
  ownerListingId?: string | null
}

const MAX_OFFERS = 6
const ID_RE = /^[A-Za-z0-9_-]{1,128}$/

function offersOf(raw: unknown): Record<string, OfferEntry> {
  const out: Record<string, OfferEntry> = {}
  if (!raw || typeof raw !== 'object') return out
  for (const [id, o] of Object.entries(raw as Record<string, unknown>)) {
    if (!ID_RE.test(id) || !o || typeof o !== 'object') continue
    const e = o as Record<string, unknown>
    if (e.onPin !== true) continue
    out[id] = {
      operationType: e.operationType === 'alquiler' ? 'alquiler' : 'venta',
      onPin: true,
      publishedAt: typeof e.publishedAt === 'number' && Number.isFinite(e.publishedAt) ? e.publishedAt : 0,
    }
  }
  return out
}

async function readOfferers(ids: string[], mine: Set<string>): Promise<Record<string, OtherOfferer>> {
  const out: Record<string, OtherOfferer> = {}
  await Promise.all(ids.filter((id) => !mine.has(id)).slice(0, MAX_OFFERS).map(async (id) => {
    try {
      const snap = await getDoc(doc(db, 'listings', id))
      if (!snap.exists()) return
      const l = snap.data() as Record<string, unknown>
      if (l.status !== 'active') return
      out[id] = offererOf({
        role: typeof l.role === 'string' ? l.role : undefined,
        ownerDisplayName: typeof l.ownerDisplayName === 'string' ? l.ownerDisplayName : undefined,
        ownerId: typeof l.ownerId === 'string' ? l.ownerId : undefined,
        inmId: typeof l.inmId === 'string' && l.inmId ? l.inmId : null,
        price: l.price as never,
        operationType: typeof l.operationType === 'string' ? l.operationType : undefined,
      })
    } catch {
      // Not readable: left out of the names.
    }
  }))
  return out
}

async function readHouses(ids: string[], mine: Set<string>): Promise<Map<string, HouseSummary>> {
  const out = new Map<string, HouseSummary>()
  await Promise.all(ids.map(async (id) => {
    try {
      const snap = await getDoc(doc(db, 'houses', id))
      if (!snap.exists()) return
      const data = snap.data() as Record<string, unknown>
      const offers = offersOf(data.offers)
      const shared = Object.keys(offers).length >= 2
      out.set(id, {
        summary: (data as HouseSummary).summary,
        ownerListingId: typeof data.ownerListingId === 'string' ? data.ownerListingId : null,
        offers,
        offerers: shared ? await readOfferers(Object.keys(offers), mine) : {},
      })
    } catch {
      // Not readable (flag off) or offline: no shared lines for this house.
    }
  }))
  return out
}

const EMPTY = new Map<string, HouseSummary>()

/** houseId → the house's summary and its other offers, for the listings given. */
export function useSharedHouses(listings: Pick<Listing, 'houseId' | 'id'>[]): Map<string, HouseSummary> {
  const on = useCapabilitySwitch('sharedHouses')
  const ids = [...new Set(listings.map((l) => l.houseId).filter((h): h is string => !!h))].sort()
  const mine = listings.map((l) => l.id).sort()
  const q = useQuery({
    queryKey: ['sharedHouses', ids, mine],
    queryFn: () => readHouses(ids, new Set(mine)),
    enabled: on && ids.length > 0,
    // The other offers change rarely: at most one read of them every 5 minutes.
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: false,
  })
  return on && q.data ? q.data : EMPTY
}
