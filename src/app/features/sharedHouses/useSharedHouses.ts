// DISC-37 — the houses Explorar and the listing page read, behind the website
// switch `webSharedHouses`. Off, refused or failed: nothing changes.
import { useEffect, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useCapabilitySwitch } from '@/lib/capabilitySwitches'
import type { Listing } from '@/types/listing'
import type { ListingWithProperty } from '@/types/explore'
import { collapseSharedHouses, houseIdsWorthReading, sharedViewOf, sideOf, soldClaimLine, SHARED_HOUSES_SWITCH, type HouseDoc, type SharedView } from './sharedHouse'

const EMPTY = new Map<string, HouseDoc>()

/**
 * Explorar: the shared houses among every loaded listing (before the filters,
 * so a house whose cheaper offer is filtered out is still known). Off, refused
 * or failed: an empty map, and collapseSharedHouses then changes nothing.
 */
export function useSharedHouseMap(items: ListingWithProperty[]): ReadonlyMap<string, HouseDoc> {
  const on = useCapabilitySwitch(SHARED_HOUSES_SWITCH)
  const ids = useMemo(() => (on ? houseIdsWorthReading(items) : []), [on, items])
  const { data } = useQuery({
    queryKey: ['sharedHouses', ids.join(',')],
    queryFn: async () => (await import('./houseService')).houseService.readHouses(ids),
    enabled: on && ids.length > 0,
    staleTime: 60_000,
    retry: false,
  })
  return on && data && ids.length > 0 ? data : EMPTY
}

/** One item per shared house (spec 02 §2.4); the items as given when there are no houses. */
export function useOneHouseOnePin(items: ListingWithProperty[], houses: ReadonlyMap<string, HouseDoc>): ListingWithProperty[] {
  return useMemo(() => collapseSharedHouses(items, houses), [items, houses])
}

export interface HouseOffers {
  house: HouseDoc
  view: SharedView
  /** The offers' own listings, in card order (newest first); those that could not be read are left out. */
  offers: Listing[]
}

/**
 * The listing page: the house this offer is on and its offers' listings, or
 * null for today's page (switch off, no house, a house of one, a refused read).
 * Plain state rather than a query: the page renders in places with no query
 * client, and with the switch off this reads nothing at all.
 */
/** Readers of a house never fetch more offers than this. */
export const MAX_OFFER_READS = 10

export function useHouseOffers(listing: Listing | null): HouseOffers | null {
  return useHouseRead(listing).offers
}

export interface HouseRead {
  offers: HouseOffers | null
  /** PUB-21b (A17): «Un anunciante indica que ya se vendió» while a claim runs on this offer's side; null otherwise. */
  soldClaim: string | null
}

const NOTHING: HouseRead = { offers: null, soldClaim: null }

/** The listing page's one read of its house: the offers, and a «se vendió» claim running. */
export function useHouseRead(listing: Listing | null): HouseRead {
  const on = useCapabilitySwitch(SHARED_HOUSES_SWITCH)
  const houseId = on ? listing?.houseId : undefined
  const [found, setFound] = useState<{ key: string; value: HouseRead } | null>(null)
  const key = houseId && listing ? `${listing.id}|${houseId}|${listing.status}` : ''
  useEffect(() => {
    if (!key || !listing || !houseId) return
    let alive = true
    void (async () => {
      let value: HouseOffers | null = null
      let soldClaim: string | null = null
      try {
        // Loaded on demand: with the switch off the page never pulls Firestore in for this.
        const [{ houseService }, { firestoreService }] = await Promise.all([import('./houseService'), import('@/services/firestoreService')])
        const house = await houseService.readHouse(houseId)
        const view = house ? sharedViewOf(listing, house) : null
        // Only on an offer still open to buyers: the claimant's own page says it closed.
        if (house && house.id === listing.houseId && listing.status === 'active') soldClaim = soldClaimLine(house, sideOf(listing.operationType))
        if (house && view) {
          const read = await Promise.all(
            // At most MAX_OFFER_READS reads, whatever the house doc says (the page's own offer always kept).
            view.cardIds
              .filter((id, i) => id === listing.id || i < MAX_OFFER_READS)
              .map((id) => (id === listing.id ? Promise.resolve(listing) : firestoreService.getListingById(id).catch(() => null))),
          )
          // Only offers still open to buyers, that say they are on this house and this side; the cards' own order.
          const offers = read.filter(
            (l): l is Listing => !!l && l.houseId === house.id && sideOf(l.operationType) === view.side && l.status === 'active',
          )
          if (view.offerClosed ? offers.length >= 1 : offers.length >= 2) value = { house, view, offers }
        }
      } catch {
        // Refused (flag off) or offline: the page as before.
      }
      if (alive) setFound({ key, value: { offers: value, soldClaim } })
    })()
    return () => {
      alive = false
    }
    // The listing object changes on every read; its id, house and status decide.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return key && found?.key === key ? found.value : NOTHING
}
