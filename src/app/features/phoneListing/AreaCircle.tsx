// VAR-03 (concept m-w-listing-2, W-L15) — «Ubicación»: the area as a circle on
// a still picture of the map, never the exact point. The centre is snapped
// (areaCenter) and the picture cannot be panned, so nothing finer than the
// circle can be read off it. The street comes after contacting.
import { useState } from 'react'
import { areaMapUrl, PHONE_LISTING_WORDS } from './phoneListing'

const TOKEN = (import.meta.env.VITE_MAPBOX_ACCESS_TOKEN as string | undefined) ?? ''

export default function AreaCircle({ point, place, exactShown = false }: { point: { lat: number; lng: number }; place: string; exactShown?: boolean }) {
  const url = areaMapUrl(point.lat, point.lng, TOKEN)
  const [failed, setFailed] = useState(false)
  return (
    <section data-testid="area-circle" className="mt-6 md:hidden">
      <h2 className="font-serif text-[20px] font-normal text-ink">{PHONE_LISTING_WORDS.location}</h2>
      <div className="relative mt-2.5 h-[150px] overflow-hidden rounded-2xl bg-surface-strong">
        {url && !failed && <img src={url} alt="" onError={() => setFailed(true)} className="h-full w-full object-cover" loading="lazy" />}
        <span aria-hidden="true" className="absolute left-1/2 top-1/2 size-[84px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-secondary/15 ring-2 ring-secondary/50" />
      </div>
      {/* The «exact address after contacting» line is only true while the address is hidden. */}
      <p className="mt-2 font-sans text-sm text-ink-secondary">{place}{place && !exactShown ? ' · ' : ''}{exactShown ? '' : PHONE_LISTING_WORDS.exactAfter}</p>
    </section>
  )
}
