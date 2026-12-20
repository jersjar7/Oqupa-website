// m-w-pinsel — the card of the chosen pin on a phone: a tall photo on the left
// (NUEVO on it), «Desde» price and the heart, the facts, the place and, for a
// shared house, «Lo ofrecen N». The X above its corner lets go of the pin.
// Used while the `phoneExplorar` switch is on; the whole card opens the listing.
import { Users, X } from 'lucide-react'
import AnimatedImage from '@/app/components/ui/AnimatedImage'
import SaveButton from '@/components/lists/SaveButton'
import { thumbnail } from '@/lib/imageUrl'
import { listingLocationLine } from '@/lib/map/listLogic'
import { explorarTile } from '@/lib/map/explorar'
import { listingFacts } from '@/app/components/ui/ListingTile'
import { listingIsNuevo } from '@/lib/map/nuevo'
import { FOCUS_RING } from '@/app/components/ui/states'
import type { ListingWithProperty } from '@/types/explore'

export default function PhonePinCard({ item, onClose }: { item: ListingWithProperty; onClose: () => void }) {
  const { listing, property } = item
  const tile = explorarTile(item)
  const photos = property.media.photoKeys?.length ? property.media.photoKeys : property.media.propertyPhotoUrls
  const photoRef = photos[0]
  return (
    <div className="relative">
      <button
        type="button"
        onClick={(e) => { e.stopPropagation(); onClose() }}
        onKeyDown={(e) => e.stopPropagation()}
        aria-label="Cerrar"
        className={`absolute -top-[52px] right-1 flex size-[38px] cursor-pointer items-center justify-center rounded-full bg-white text-ink shadow-medium ${FOCUS_RING}`}
      >
        <X aria-hidden="true" className="h-[18px] w-[18px]" />
      </button>
      <div data-testid="phone-pin-card" className="relative flex min-h-[146px] overflow-hidden rounded-[20px] bg-white shadow-float">
        <div className="relative w-[128px] shrink-0 bg-surface-muted">
          {photoRef && <AnimatedImage src={thumbnail(photoRef)} alt={`${tile.typeLabel} en ${listingLocationLine(item)}`} className="absolute inset-0 h-full w-full object-cover" />}
          {listingIsNuevo(item) && (
            <span className="absolute left-2.5 top-2.5 inline-flex h-6 items-center rounded-full bg-accent px-[9px] font-sans text-[11.5px] font-bold uppercase leading-none tracking-[0.6px] text-ink">Nuevo</span>
          )}
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-1 py-3 pl-3.5 pr-3">
          <div className="flex items-start justify-between gap-1">
            <span className="truncate font-sans text-[17px] font-bold leading-[22px] text-ink">{tile.price}</span>
            <SaveButton listingId={listing.id} variant="plain" className="-mr-2 -mt-2 shrink-0" />
          </div>
          <span className="truncate text-sm text-ink">{listingFacts({ ...tile, bathrooms: undefined })}</span>
          <span className="truncate text-sm text-ink-secondary">{listingLocationLine(item)}</span>
          {item.house && item.house.count > 1 && (
            <span className="mt-1 inline-flex h-7 items-center gap-1.5 self-start rounded-full bg-green-soft px-2.5 font-sans text-[13px] font-medium text-green-d">
              <Users aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={2} />
              Lo ofrecen {item.house.count}
            </span>
          )}
        </div>
      </div>
    </div>
  )
}
