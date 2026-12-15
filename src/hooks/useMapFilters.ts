import { useMemo } from 'react'
import type { ListingWithProperty, MapFilters, PublishedBy } from '@/types/explore'
import type { Bounds } from '@/lib/map/mapPoint'
import { DEFAULT_PEN_PER_USD } from '@/lib/map/exchangeRates'
import { priceRangeInvalid } from '@/lib/map/filterCount'

/** A typed amount, converted into the listing's own currency (the app's
 *  displayListings rule: the range is held in both currencies and each
 *  listing is compared in the one it is priced in). */
function inListingCurrency(
  amount: number,
  typedIn: 'USD' | 'PEN',
  rawListingCurrency: string | undefined,
  penPerUsd: number,
): number {
  // No or an unknown currency counts as soles, the app's default.
  const listingCurrency = rawListingCurrency === 'USD' ? 'USD' : 'PEN'
  if (listingCurrency === typedIn) return amount
  if (typedIn === 'USD' && listingCurrency === 'PEN') return amount * penPerUsd
  return amount / penPerUsd
}

/** Who published a listing, for "Publicado por" (DISC-02): a company listing
 *  belongs to its inmobiliaria; otherwise an asesor's or the owner's own. */
export function publishedByOf(listing: Pick<ListingWithProperty['listing'], 'inmId' | 'role'>): PublishedBy {
  if (listing.inmId) return 'inmobiliarias'
  return listing.role === 'realtor' ? 'asesores' : 'dueno'
}

/** The listings the filters keep (every listing loaded, wherever it is on the map). */
export function filterListings(items: ListingWithProperty[], filters: MapFilters, penPerUsd: number = DEFAULT_PEN_PER_USD): ListingWithProperty[] {
  return items.filter(({ listing, property }) => {
    // operationType is filtered server-side via Firestore query
    if (filters.rentalDurationType && property.rentalDurationType !== filters.rentalDurationType) {
      return false
    }
    if (filters.propertyTypes.length > 0 && !filters.propertyTypes.includes(property.propertyType)) {
      return false
    }
    // DISC-02: "3+" keeps homes with at least that many; a type without
    // bedrooms (a terreno, a local) has none to count.
    if (filters.bedroomsMin != null && !((property.specs?.bedroomCount ?? -1) >= filters.bedroomsMin)) {
      return false
    }
    if (filters.publishedBy && publishedByOf(listing) !== filters.publishedBy) {
      return false
    }
    const { amount, currency } = listing.price
    const typedIn = filters.priceCurrency
    // An impossible range (min above max) does not filter; the panel says so.
    if (priceRangeInvalid(filters)) return true
    if (filters.priceMin != null && amount < inListingCurrency(filters.priceMin, typedIn, currency, penPerUsd)) {
      return false
    }
    if (filters.priceMax != null && amount > inListingCurrency(filters.priceMax, typedIn, currency, penPerUsd)) {
      return false
    }
    return true
  })
}

export function useMapFilters(
  items: ListingWithProperty[],
  filters: MapFilters,
  bounds?: Bounds | null,
  penPerUsd: number = DEFAULT_PEN_PER_USD,
) {
  const filtered = useMemo(() => filterListings(items, filters, penPerUsd), [items, filters, penPerUsd])
  // Items visible in the current map viewport (used for cards panel)
  const visible = useMemo(() => {
    if (!bounds) return filtered
    return filtered.filter(({ listing, property }) => {
      const lat = listing.displayLatitude ?? property.location.latitude
      const lng = listing.displayLongitude ?? property.location.longitude
      return (
        lat >= bounds.south &&
        lat <= bounds.north &&
        lng >= bounds.west &&
        lng <= bounds.east
      )
    })
  }, [filtered, bounds])

  return { filtered, visible, total: items.length }
}
