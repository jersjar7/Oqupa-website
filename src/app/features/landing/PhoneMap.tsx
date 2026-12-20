// LAND-M — the real Mapbox map of the phone landing (concept m-w-land-map, L138). One finger
// scrolls the page and two fingers move the map (Mapbox's cooperative gestures, in Spanish).
// Price pins from the real listings; the chosen pin is yellow; the page owns the card.
import { useEffect, useRef } from 'react'
import mapboxgl from 'mapbox-gl'
import 'mapbox-gl/dist/mapbox-gl.css'
import { PIURA_CENTER } from '@/lib/constants'
import { mapPointOf } from '@/lib/map/mapPoint'
import type { ListingWithProperty } from '@/types/explore'
import { declutter, filterItems, pinPrice, type MapFilter } from './phoneLandingLogic'

const TOKEN = (import.meta.env.VITE_MAPBOX_ACCESS_TOKEN as string | undefined) ?? ''
const STYLE = 'mapbox://styles/mapbox/standard'
export const TWO_FINGERS = 'Usa dos dedos para mover el mapa'

const LOCALE = {
  'TouchPanBlocker.Message': TWO_FINGERS,
  'ScrollZoomBlocker.CtrlMessage': 'Usa Ctrl + desplazar para acercar el mapa',
  'ScrollZoomBlocker.CmdMessage': 'Usa ⌘ + desplazar para acercar el mapa',
}

interface Live { marker: mapboxgl.Marker; el: HTMLButtonElement }

export default function PhoneMap({ items, filter, selectedId, onPick }: {
  items: readonly ListingWithProperty[]
  filter: MapFilter
  selectedId: string | null
  onPick: (id: string) => void
}) {
  const box = useRef<HTMLDivElement>(null)
  const mapRef = useRef<mapboxgl.Map | null>(null)
  const live = useRef<Map<string, Live>>(new Map())
  const pick = useRef(onPick)
  pick.current = onPick
  const fitted = useRef(false)

  useEffect(() => {
    if (!box.current || !TOKEN) return
    mapboxgl.accessToken = TOKEN
    const map = new mapboxgl.Map({
      container: box.current,
      style: STYLE,
      center: [PIURA_CENTER.lng, PIURA_CENTER.lat],
      zoom: 12,
      cooperativeGestures: true,
      locale: LOCALE,
      attributionControl: false,
    })
    map.addControl(new mapboxgl.AttributionControl({ compact: true }), 'bottom-right')
    map.on('style.load', () => {
      for (const key of ['showPointOfInterestLabels', 'showTransitLabels', 'showLandmarkIcons', 'showLandmarkIconLabels']) {
        try { map.setConfigProperty('basemap', key, false) } catch { /* a key this style lacks */ }
      }
    })
    const refit = new ResizeObserver(() => map.resize())
    refit.observe(box.current)
    mapRef.current = map
    const markers = live.current
    return () => {
      refit.disconnect()
      for (const l of markers.values()) l.marker.remove()
      markers.clear()
      map.remove()
      mapRef.current = null
      fitted.current = false
    }
  }, [])

  // One price pin per listing; a new list redraws them.
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    const markers = live.current
    for (const l of markers.values()) l.marker.remove()
    markers.clear()
    const bounds = new mapboxgl.LngLatBounds()
    for (const item of items) {
      const p = mapPointOf(item)
      if (!Number.isFinite(p.lat) || !Number.isFinite(p.lng)) continue
      const el = document.createElement('button')
      el.type = 'button'
      el.className = `pin ${item.listing.operationType === 'alquiler' ? 'rent' : 'sale'}`
      el.textContent = pinPrice(item)
      el.setAttribute('aria-label', `${item.property.propertyType}, ${pinPrice(item)}`)
      el.addEventListener('click', (e) => { e.stopPropagation(); pick.current(item.listing.id) })
      const marker = new mapboxgl.Marker({ element: el }).setLngLat([p.lng, p.lat]).addTo(map)
      markers.set(item.listing.id, { marker, el })
      bounds.extend([p.lng, p.lat])
    }
    if (!fitted.current && !bounds.isEmpty()) {
      fitted.current = true
      map.fitBounds(bounds, { padding: { top: 40, bottom: 56, left: 62, right: 62 }, maxZoom: 14, duration: 0 })
    }
  }, [items])

  // The chip hides pins, pins that would overlap show once, and the chosen one is yellow.
  const view = useRef({ items, filter, selectedId })
  view.current = { items, filter, selectedId }
  const applyVisibility = useRef(() => {})
  applyVisibility.current = () => {
    const map = mapRef.current
    if (!map) return
    const { items: all, filter: f, selectedId: sel } = view.current
    const wanted = filterItems(all, f)
    const points = wanted.flatMap((i) => {
      const l = live.current.get(i.listing.id)
      if (!l) return []
      const { x, y } = map.project(l.marker.getLngLat())
      return [{ id: i.listing.id, x, y }]
    })
    const shown = declutter(points, { w: 104, h: 36 }, sel)
    for (const [id, l] of live.current) {
      l.el.classList.toggle('hide', !shown.has(id))
      l.el.classList.toggle('on', id === sel)
      l.el.tabIndex = shown.has(id) ? 0 : -1
    }
  }
  useEffect(() => { applyVisibility.current() }, [items, filter, selectedId])
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    const run = () => applyVisibility.current()
    map.on('moveend', run)
    map.on('zoomend', run)
    map.on('load', run)
    return () => { map.off('moveend', run); map.off('zoomend', run); map.off('load', run) }
  }, [])

  return (
    <div className="mapbox">
      <div ref={box} className="mapcanvas" data-testid="phone-map" style={{ position: 'absolute', inset: 0 }} />
      <div className="hint" aria-hidden="true">
        <svg viewBox="0 0 24 24"><path d="M8 12V6M12 12V4M16 12V6M5 12h14v3a6 6 0 01-6 6h-2a6 6 0 01-6-6z" /></svg>{TWO_FINGERS}
      </div>
    </div>
  )
}
