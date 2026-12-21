// The old Explorar list card, now the one listing card (WEB-CARD, K20).
import ListingCard from '@/components/listing/ListingCard'
import { useCountShownWhenVisible } from '@/hooks/useListingCounts'
import type { ListingWithProperty } from '@/types/explore'

interface ListingListCardProps {
  item: ListingWithProperty
  isHighlighted?: boolean
}

export default function ListingListCard({ item, isHighlighted = false }: ListingListCardProps) {
  // ADR-051: half the card on screen for 1 second is an Aparición.
  const countRef = useCountShownWhenVisible(item.listing.id, item.listing.ownerId)
  return (
    <div ref={countRef} data-testid="listing-list-card">
      <ListingCard item={item} highlighted={isHighlighted} />
    </div>
  )
}
