import { isNuevo } from '@/app/features/guardados/guardadosModel'
import type { ListingWithProperty } from '@/types/explore'

/** The yellow NUEVO badge: published within the last three days (as in Guardados). */
export function listingIsNuevo(item: ListingWithProperty, now: number = Date.now()): boolean {
  const at = item.listing.publishedAt
  return at instanceof Date && isNuevo(at.toISOString(), now)
}
