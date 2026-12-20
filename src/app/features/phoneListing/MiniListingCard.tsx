// VAR-03 (concept m-w-sold) — a similar home on the sold page at phone width: a
// small photo, the price, «Casa · 3 hab. · 160 m²», the place, and a heart.
import { Link } from 'react-router-dom'
import SaveButton from '@/components/lists/SaveButton'
import type { ListingTileData } from '@/app/components/ui/ListingTile'

export default function MiniListingCard({ id, tile }: { id: string; tile: ListingTileData }) {
  const facts = [tile.typeLabel, tile.bedrooms != null ? `${tile.bedrooms} hab.` : null, tile.areaM2 != null ? `${tile.areaM2} m²` : null].filter(Boolean).join(' · ')
  return (
    <div className="relative flex items-center gap-3 rounded-[18px] bg-white p-2.5 shadow-card">
      <Link to={tile.href} aria-label={`${tile.price}, ${facts}`} className="absolute inset-0 rounded-[18px]" />
      <div className="h-[72px] w-[84px] flex-none overflow-hidden rounded-xl bg-surface-strong">
        {tile.photoUrl && <img src={tile.photoUrl} alt="" loading="lazy" className="h-full w-full object-cover" />}
      </div>
      <div className="min-w-0 flex-1">
        <p className="font-sans text-base font-medium text-ink">{tile.price}</p>
        <p className="truncate font-sans text-sm text-ink">{facts}</p>
        <p className="truncate font-sans text-sm text-ink-secondary">{tile.address}</p>
      </div>
      <div className="relative flex-none"><SaveButton listingId={id} variant="plain" className="size-10" /></div>
    </div>
  )
}
