// DISC-02 / WEB-CARD — one listing in Explorar's list: the one listing card (K20).
// A pin chosen on the map rings its card in green (concept w-pinsel); the card
// under the pointer lights its pin. Half the card on screen for a second is an
// Aparición (ADR-051), as before; the heart is the one Guardados heart.
import ListingCard from '@/components/listing/ListingCard'
import { useCountShownWhenVisible } from '@/hooks/useListingCounts'
import type { ListingWithProperty } from '@/types/explore'

export default function ExplorarListCard({
  item, highlighted, onHover, linkState, phone = false, first = false,
}: {
  item: ListingWithProperty
  highlighted: boolean
  onHover?: (id: string | null) => void
  /** DISC-25: router state the opened listing gets («Volver a Sol del Norte»). */
  linkState?: unknown
  /** The phone's list: one card per row with the taller photo (200–214). */
  phone?: boolean
  /** VAR-01: the first card of the list carries the «conexión lenta» line. */
  first?: boolean
}) {
  const countRef = useCountShownWhenVisible(item.listing.id, item.listing.ownerId)
  return (
    <div ref={countRef} data-listing-id={item.listing.id} data-highlighted={highlighted ? '' : undefined}>
      <ListingCard
        item={item}
        highlighted={highlighted}
        linkState={linkState}
        announceSlow={first}
        onHover={onHover ? (h) => onHover(h ? item.listing.id : null) : undefined}
        photoClassName={phone ? 'h-[206px]' : undefined}
      />
    </div>
  )
}
