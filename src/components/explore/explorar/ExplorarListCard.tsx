// DISC-02 — one listing in Explorar's list: the UI-03b card (board b-w-card).
// A pin chosen on the map rings its card in green (concept w-pinsel); the card
// under the pointer lights its pin. Half the card on screen for a second is an
// Aparición (ADR-051), as before; the heart is the one Guardados heart.
import { useMemo, type MouseEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import ListingTile from '@/app/components/ui/ListingTile'
import SaveButton from '@/components/lists/SaveButton'
import { useCountShownWhenVisible } from '@/hooks/useListingCounts'
import { blurHashToDataUrl } from '@/lib/blurhash'
import { explorarTile } from '@/lib/map/explorar'
import { listingIsNuevo } from '@/lib/map/nuevo'
import type { ListingWithProperty } from '@/types/explore'

export default function ExplorarListCard({
  item, highlighted, onHover, linkState, phone = false, first = false,
}: {
  item: ListingWithProperty
  highlighted: boolean
  onHover?: (id: string | null) => void
  /** DISC-25: router state the opened listing gets («Volver a Sol del Norte»). */
  linkState?: unknown
  /** VAR-02 (m-w-list-ios): one card per row with a tall photo and NUEVO. */
  phone?: boolean
  /** VAR-01: the first card of the list carries the «conexión lenta» line. */
  first?: boolean
}) {
  const navigate = useNavigate()
  const countRef = useCountShownWhenVisible(item.listing.id, item.listing.ownerId)
  const baseTile = explorarTile(item)
  // VAR-01: the stored preview (micro thumbnail, else the blurhash picture) shows blurred until the photo is in.
  const micro = item.property.media?.primaryPhotoMicroThumb
  const hash = item.property.media?.photoBlurHashes?.[0]
  const hashUrl = useMemo(() => (micro ? undefined : blurHashToDataUrl(hash)), [micro, hash])
  const placeholderUrl = micro ? `data:image/webp;base64,${micro}` : hashUrl
  const tile = placeholderUrl ? { ...baseTile, placeholderUrl } : baseTile
  // The card is a plain link; inside the site it opens without reloading the map.
  const openInPlace = (e: MouseEvent) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    const a = (e.target as HTMLElement).closest('a')
    if (!a || a.getAttribute('href') !== tile.href) return
    e.preventDefault()
    navigate(tile.href, linkState ? { state: linkState } : undefined)
  }
  return (
    <div
      ref={countRef}
      data-listing-id={item.listing.id}
      data-highlighted={highlighted ? '' : undefined}
      onClick={openInPlace}
      className={`relative rounded-card transition-shadow duration-150 ${highlighted ? 'ring-[3px] ring-secondary' : ''}`}
    >
      <ListingTile
        listing={tile}
        onHoverChange={onHover ? (h) => onHover(h ? item.listing.id : null) : undefined}
        className="h-full"
        announceSlow={first}
        {...(phone ? { photoClassName: 'h-[190px]', badge: listingIsNuevo(item) ? 'Nuevo' : undefined } : {})}
      />
      <SaveButton listingId={item.listing.id} variant="plain" className="absolute right-2 top-2 z-10 h-[38px]! w-[38px]! bg-white shadow-card" />
    </div>
  )
}
