// PUB-41 — where each of her Dueño-directo listings stands as the owner of a shared house, read from the server
// (`ownerHouse` «state», codes only): «Esperando tu DNI» for an offer waiting on her check, and the confirmed
// owner's whole-house Reservada with its ask dates. Only for the listings that can have such a state: hers, a
// private owner's, waiting (draft) or named by its house. Off with the `sharedHouseOwner` switch.
import { useQueries } from '@tanstack/react-query'
import { useCapabilitySwitch } from '@/lib/capabilitySwitches'
import { useAuthStore } from '@/stores/authStore'
import type { Listing } from '@/types/listing'
import type { HouseSummary } from '@/app/features/listings/myListings/useSharedHouses'
import { callOwnerHouse, type OwnerHouseAnswer } from './ownerHouseService'
import { SHARED_HOUSE_OWNER_SWITCH } from './ownerWords'

export const OWNER_HOUSE_KEY = 'ownerHouse'

/** Which of her listings can have an owner state. */
export function mayHaveOwnerState(listing: Pick<Listing, 'id' | 'ownerId' | 'role' | 'inmId' | 'status' | 'houseId'>, uid: string | undefined, house: Pick<HouseSummary, 'ownerListingId'> | undefined): boolean {
  if (!uid || listing.ownerId !== uid || listing.role !== 'owner' || listing.inmId || !listing.houseId) return false
  return listing.status === 'draft' || house?.ownerListingId === listing.id
}

/** listingId → her state, for the listings that can have one (others are absent). */
export function useOwnerHouseStates(listings: Listing[], houses: Map<string, HouseSummary>): Map<string, OwnerHouseAnswer> {
  const on = useCapabilitySwitch(SHARED_HOUSE_OWNER_SWITCH)
  const uid = useAuthStore().user?.id
  const eligible = on ? listings.filter((l) => mayHaveOwnerState(l, uid, l.houseId ? houses.get(l.houseId) : undefined)) : []
  const results = useQueries({
    queries: eligible.map((l) => ({
      queryKey: [OWNER_HOUSE_KEY, l.id, l.status, l.version ?? 0],
      queryFn: async () => {
        const out = await callOwnerHouse('state', l.id)
        if (!out.ok) throw new Error(out.message)
        return out
      },
      staleTime: 60_000,
      refetchOnWindowFocus: true,
      retry: false,
    })),
  })
  const out = new Map<string, OwnerHouseAnswer>()
  eligible.forEach((l, i) => {
    const d = results[i]?.data
    if (d) out.set(l.id, d)
  })
  return out
}
