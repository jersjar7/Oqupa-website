import type { Listing } from './listing'
import type { Property } from './property'
import type { RentalDurationType } from './enums'
import type { QueryDocumentSnapshot } from 'firebase/firestore'

export interface ListingWithProperty {
  listing: Listing
  property: Property
}

export interface ExploreListingsPage {
  items: ListingWithProperty[]
  lastDoc: QueryDocumentSnapshot | undefined
  hasMore: boolean
}

export interface MapFilters {
  operationType: 'venta' | 'alquiler' | null // null = all
  rentalDurationType: RentalDurationType | null // null = all
  propertyTypes: string[] // empty = all
  priceMin: number | null
  priceMax: number | null
  /** The currency the Mín/Máx boxes are typed in (dollars by default, as in
   *  the app). Each listing is compared in its own currency. */
  priceCurrency: 'USD' | 'PEN'
  /** DISC-02 (Explorar redesign only): "3+" habitaciones; absent or null = any. */
  bedroomsMin?: number | null
  /** DISC-02 (Explorar redesign only): who published it; absent or null = everyone. */
  publishedBy?: PublishedBy | null
}

/** Publicado por: an inmobiliaria, an independent asesor, or the owner directly. */
export type PublishedBy = 'inmobiliarias' | 'asesores' | 'dueno'
