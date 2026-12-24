// IA-30 / IA-32 — the listing an approval or an Actividad row is about, as the drawings show it («Casa en Los Álamos»,
// «3 dormitorios · 2 baños · 150 m²», price, address, photos). Listings and properties are readable like any visitor's.
import { useQuery } from '@tanstack/react-query'
import { firestoreService } from '@/services/firestoreService'
import { CURRENCY_SYMBOLS, LISTING_STATUS_LABELS, OPERATION_TYPE_LABELS, PROPERTY_TYPE_LABELS } from '@/types/enums'

export interface ListingFacts {
  label: string
  typeLine: string
  priceText: string
  sizeText: string
  specsText: string
  address: string
  place: string
  photoCount: number
  photos: string[]
  description: string
  operation: string
  status: string
  statusLabel: string
}

export function useListingFacts(listingId: string | null | undefined) {
  return useQuery({
    queryKey: ['aiListingFacts', listingId],
    enabled: !!listingId,
    staleTime: 60 * 1000,
    retry: 1,
    queryFn: async (): Promise<ListingFacts | null> => {
      const r = await firestoreService.getListingWithProperty(listingId!)
      if (!r) return null
      const { listing, property } = r
      const type = PROPERTY_TYPE_LABELS[property.propertyType] ?? 'Propiedad'
      const place = property.location?.distrito ?? ''
      const op = OPERATION_TYPE_LABELS[listing.operationType] ?? ''
      const cur = CURRENCY_SYMBOLS[listing.price.currency] ?? ''
      const bed = property.specs.bedroomCount
      const bath = property.specs.bathroomCount
      const area = property.specs.totalAreaInSquareMeters
      const parts = [
        bed ? `${bed} ${bed === 1 ? 'dormitorio' : 'dormitorios'}` : null,
        bath ? `${bath} ${bath === 1 ? 'baño' : 'baños'}` : null,
        area ? `${area} m²` : null,
      ].filter(Boolean) as string[]
      const loc = property.location
      const refs = listing.media.photoKeys?.length ? listing.media.photoKeys : listing.media.propertyPhotoUrls
      const rent = listing.operationType === 'alquiler'
      return {
        label: place ? `${type} en ${place}` : type,
        typeLine: `${type} en ${rent ? 'alquiler' : 'venta'}`,
        priceText: `${cur} ${listing.price.amount.toLocaleString('en-US')}${rent ? ' al mes' : ''}`,
        sizeText: parts.join(' · '),
        specsText: parts.join(' · '),
        address: [loc?.calle, loc?.urbanizacion, loc?.distrito].filter(Boolean).join(', '),
        place,
        photoCount: refs?.length ?? 0,
        photos: refs ?? [],
        description: listing.description ?? '',
        operation: op,
        status: listing.status,
        statusLabel: LISTING_STATUS_LABELS[listing.status as keyof typeof LISTING_STATUS_LABELS] ?? '',
      }
    },
  })
}
