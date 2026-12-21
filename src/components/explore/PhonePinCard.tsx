// m-w-s-pincard — the card of the chosen pin on a phone: the one listing card
// (WEB-CARD, K20) floating over the map, full width, with the white X sitting
// on its top-right corner to let go of the pin. The whole card opens the listing.
import { X } from 'lucide-react'
import ListingCard from '@/components/listing/ListingCard'
import { FOCUS_RING } from '@/app/components/ui/states'
import type { ListingWithProperty } from '@/types/explore'

export default function PhonePinCard({ item, onClose }: { item: ListingWithProperty; onClose: () => void }) {
  return (
    <div className="relative" data-testid="phone-pin-card">
      <ListingCard item={item} floating photoClassName="h-[140px]" />
      <button
        type="button"
        onClick={(e) => { e.stopPropagation(); onClose() }}
        onKeyDown={(e) => e.stopPropagation()}
        aria-label="Cerrar"
        className={`absolute right-1 -top-4 flex size-10 cursor-pointer items-center justify-center rounded-full bg-white text-ink ${FOCUS_RING}`}
        style={{ boxShadow: 'var(--oq-shadow-float), var(--oq-edge)' }}
      >
        <X aria-hidden="true" className="h-[18px] w-[18px]" />
      </button>
    </div>
  )
}
