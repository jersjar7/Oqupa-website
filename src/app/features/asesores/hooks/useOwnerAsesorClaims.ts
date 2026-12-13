// PUB-16 — the offers Mis propiedades needs for its banners and the card's
// "Con Miguel Castro": one read of the owner's realtorClaims (the rules allow
// listingOwnerId == uid), only when a listing needs it.
import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { Listing } from '@/types/listing'
import type { RealtorClaim } from '@/types/realtorClaim'

/** Active listings with an asesor (chosen or invited), or help on with offers. */
export function listingsNeedingOffers<L extends Pick<Listing, 'status' | 'assignedRealtorId' | 'wantsRealtorHelp' | 'currentClaimsCount'>>(listings: L[]): L[] {
  return listings.filter((l) => l.status === 'active'
    && (!!l.assignedRealtorId || (!!l.wantsRealtorHelp && (l.currentClaimsCount ?? 0) > 0)))
}

/** The owner's offers by listing id; undefined while loading or not needed. */
export function useOwnerAsesorClaims(ownerId: string | undefined, listings: Listing[]): Record<string, RealtorClaim[]> | undefined {
  const needed = listingsNeedingOffers(listings).length > 0
  const q = useQuery({
    // Under ['leads', …] so a choice or a stop (which invalidate ['leads']) reads it again.
    queryKey: ['leads', 'owner-claims', ownerId],
    // Firebase is imported when the read runs: Mis propiedades must not start it.
    queryFn: async () => (await import('@/services/firestoreService')).firestoreService.getClaimsForOwner(ownerId!),
    enabled: !!ownerId && needed,
  })
  return useMemo(() => {
    if (!q.data) return undefined
    const by: Record<string, RealtorClaim[]> = {}
    for (const c of q.data) (by[c.listingId] ??= []).push(c)
    return by
  }, [q.data])
}
