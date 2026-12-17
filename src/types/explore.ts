import type { Listing, Price } from './listing'
import type { Property } from './property'
import type { RentalDurationType } from './enums'
import type { QueryDocumentSnapshot } from 'firebase/firestore'

export interface ListingWithProperty {
  listing: Listing
  property: Property
  /**
   * DISC-37: set only on the one item that stands for a shared house on
   * Explorar (switch `webSharedHouses`): «Lo ofrecen N» and «Desde …».
   */
  house?: HouseOnPin
}

/** A shared house as one pin shows it (houses/{id}.summary, one side). */
export interface HouseOnPin {
  id: string
  /** «Lo ofrecen N»: the side's offers on the pin. */
  count: number
  /** «Desde …»: the cheapest offer in its own currency (never a bait price); null when none is priced. */
  minPrice: Price | null
  /** Server ms of the newest offer. */
  newestAt: number | null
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
