// DISC-04 — Ya se vendió (concept board w-sold, m-w-sold). A sold or rented
// listing's link is never an empty page: it says what happened in words and
// shows similar homes nearby, with VER PARECIDAS CERCA opening the map where
// this one was. No way to contact (the server refuses it anyway).
import { Link } from 'react-router-dom'
import ListingTile, { type ListingTileData } from '@/app/components/ui/ListingTile'
import { ListingTileSkeleton } from '@/app/components/ui/ListingTile'
import { FOCUS_RING } from '@/app/components/ui/states'
import { card } from '@/lib/imageUrl'
import { isBoostLive } from '@/lib/boostState'
import { mapPointOf } from '@/lib/map/mapPoint'
import { rememberMapCamera } from '@/hooks/useMapCameraStorage'
import { closedLabel } from '@/app/features/listings/listingVisibility'
import { PROPERTY_TYPE_LABELS } from '@/types/enums'
import type { Listing } from '@/types/listing'
import type { Property } from '@/types/property'
import type { ListingWithProperty } from '@/types/explore'
import MiniListingCard from '@/app/features/phoneListing/MiniListingCard'
import { usePhoneListing, closedBadgeWord } from '@/app/features/phoneListing/phoneListing'
import { closedHeadline, priceWithPeriod, publicPlace, similarHeading, similarHomes } from './listingPageWords'

interface Props {
  listing: Listing
  property: Property
  photoUrl: string | null
  /** Active listings to pick from; undefined while they load. */
  candidates: ListingWithProperty[] | undefined
}

export function tileOf({ listing, property }: ListingWithProperty): ListingTileData {
  const ref = property.media?.photoKeys?.[0] ?? property.media?.propertyPhotoUrls?.[0]
  return {
    href: `/property/${listing.id}`,
    photoUrl: ref ? card(ref) : undefined,
    price: priceWithPeriod(listing.price, listing.operationType, property.rentalDurationType),
    operation: listing.operationType === 'alquiler' ? 'alquiler' : 'venta',
    typeLabel: PROPERTY_TYPE_LABELS[property.propertyType] ?? property.propertyType,
    bedrooms: property.specs?.bedroomCount ?? undefined,
    areaM2: property.specs?.totalAreaInSquareMeters ?? undefined,
    address: publicPlace(listing.showExactLocation, property.location),
    destacado: isBoostLive(listing),
  }
}

export default function ListingClosed({ listing, property, photoUrl, candidates }: Props) {
  const self = { listing, property }
  const similar = candidates ? similarHomes(self, candidates) : []
  const point = mapPointOf(self)
  const typeLabel = PROPERTY_TYPE_LABELS[property.propertyType] ?? property.propertyType
  const where = property.location?.distrito
  // The status badge's name, as on every card (Vendido / Alquilado — root CLAUDE.md).
  // VAR-03 (m-w-sold): at phone width the badge agrees with the home — «Vendida» a casa.
  const phoneListing = usePhoneListing()
  const label = (phoneListing ? closedBadgeWord(listing.status, property.propertyType) : null) ?? closedLabel(listing.status)

  return (
    <div className="mx-auto max-w-6xl px-4 pt-4 sm:px-6 lg:px-10 lg:pt-10">
      <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:gap-12">
        <div className="relative -mx-4 h-[260px] overflow-hidden bg-surface-muted sm:mx-0 sm:h-[360px] sm:rounded-[24px] lg:w-[520px] lg:flex-none">
          {photoUrl && <img src={photoUrl} alt="" className="h-full w-full object-cover grayscale-[.85]" />}
          {label && (
            <span role="status" className="absolute left-4 top-4 inline-flex h-7 items-center rounded-full bg-ink px-3 font-sans text-[12.5px] font-bold uppercase leading-none tracking-[0.6px] text-white">
              {label}
            </span>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <h1 className="font-serif text-[28px] font-normal leading-[1.15] text-ink sm:text-[32px] lg:text-[38px]">
            {closedHeadline(listing.status, property.propertyType)}
          </h1>
          <p className="mt-2 font-sans text-base text-ink-secondary">{where ? `${typeLabel} en ${where}` : typeLabel}</p>
          <Link
            to="/explorar"
            onClick={() => rememberMapCamera(point.lat, point.lng, 15)}
            className={`mt-6 inline-flex h-[52px] w-full items-center justify-center rounded-full bg-secondary px-[22px] font-sans text-button font-bold uppercase tracking-[1px] text-white no-underline transition-colors hover:bg-green-d sm:w-auto ${FOCUS_RING}`}
          >
            Ver parecidas cerca
          </Link>
        </div>
      </div>

      {candidates === undefined ? (
        <div className="mt-10 grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => <ListingTileSkeleton key={i} />)}
        </div>
      ) : similar.length > 0 ? (
        <section className="mt-10">
          <h2 className="font-serif text-[22px] font-normal leading-snug text-ink">{similarHeading(similar)}</h2>
          {phoneListing ? (
            <div className="mt-3 flex flex-col gap-2.5 md:hidden">
              {similar.map((s) => <MiniListingCard key={s.listing.id} id={s.listing.id} tile={tileOf(s)} />)}
            </div>
          ) : null}
          <div className={`mt-3.5 grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4 ${phoneListing ? 'max-md:hidden' : ''}`}>
            {similar.map((s) => <ListingTile key={s.listing.id} listing={tileOf(s)} />)}
          </div>
        </section>
      ) : null}
    </div>
  )
}
