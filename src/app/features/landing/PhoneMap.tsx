// LAND-M / LAND-STYLE — the phone landing's map (concept m-w-land-map, L138) is the site's REAL Explorar map
// (components/explore/ExploreMap): the same Mapbox style, the same price pins and groups, the same camera memory.
// Inside a scrolling page one finger scrolls and two fingers move the map (cooperative gestures, in Spanish).
// The chip filters what it draws; the page owns the card under it.
import { useMemo } from 'react'
import ExploreMap from '@/components/explore/ExploreMap'
import type { ListingWithProperty } from '@/types/explore'
import { filterItems, type MapFilter } from './phoneLandingLogic'

export const TWO_FINGERS = 'Usa dos dedos para mover el mapa'

export default function PhoneMap({ items, filter, selectedId, onPick }: {
  items: readonly ListingWithProperty[]
  filter: MapFilter
  selectedId: string | null
  onPick: (id: string) => void
}) {
  const shown = useMemo(() => filterItems(items, filter), [items, filter])
  return (
    <div className="mapbox">
      <div className="mapcanvas" data-testid="phone-map" style={{ position: 'absolute', inset: 0 }}>
        <ExploreMap
          items={shown}
          selectedId={selectedId}
          hoveredId={null}
          onSelect={(id) => { if (id) onPick(id) }}
          onHover={() => {}}
          showPreviewCard={false}
          isVenta={filter !== 'rent'}
          cooperative
        />
      </div>
      <div className="hint" aria-hidden="true">
        <svg viewBox="0 0 24 24"><path d="M8 12V6M12 12V4M16 12V6M5 12h14v3a6 6 0 01-6 6h-2a6 6 0 01-6-6z" /></svg>{TWO_FINGERS}
      </div>
    </div>
  )
}
