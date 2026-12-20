// NEG-06 (boards w-an-map, w-an-heat, w-an-region) — the Analítica maps on
// Mapbox, as the Explorar map (ExploreMap.tsx): the official district outlines
// (IGN Perú, the file the site already serves) coloured by the numbers the
// server sent. A district or province without a number keeps the empty
// colour: never a shade for something the server did not name (AN-00).
import { useEffect, useRef, useState } from 'react'
import mapboxgl from 'mapbox-gl'
import 'mapbox-gl/dist/mapbox-gl.css'
import { DISTRICT_OUTLINES_URL } from '@/lib/map/districtResolver'
import { districtNameOf } from '@/lib/districtCodes'
import { fillExpression, provinceOf } from '../mapRows'
import { boxesByCode, focusBox, PERU_BOX, REGION_BOX, unionBox, type LngLatBox } from '../mapView'
import { token } from '../tokens'
import { useChartPalette } from '../palette'

/** The same base map as Explorar (ExploreMap's MAPBOX_STYLE). */
const MAPBOX_STYLE = 'mapbox://styles/mapbox/standard'
const TOKEN = (import.meta.env.VITE_MAPBOX_ACCESS_TOKEN as string | undefined) ?? ''
const SOURCE = 'analitica-districts'
const FILL = `${SOURCE}-fill`
const LINE = `${SOURCE}-line`
const OUTLINE = `${SOURCE}-outline`

export type MapTone = 'green' | 'heat'
export const RAMPS: Record<MapTone, string[]> = {
  green: ['map-1', 'map-2', 'map-3', 'map-4', 'map-5'],
  heat: ['accent', 'boost', 'primary', 'primary-hover'],
}

/** What the hover card says about a place: its name and its number, or that it has none. */
export interface Describe { title: string; line: string }

export interface DistrictMapProps {
  level: 'district' | 'province' | 'department'
  /** PE-08: the outlines file to draw (a departamento's districts, or all departamentos); Piura's own file by default. */
  outlinesUrl?: string
  /** PE-08: the departamento the map is framed on — the whole of it is shown when no place has a number. Piura keeps its box. */
  frame?: string
  /** PE-08 (the «Perú» view): this departamento is drawn with a black outline. */
  outlineCode?: string
  shaded: Record<string, number>
  tone?: MapTone
  /** The hover card for a place with a number; places without one say "Pocos datos". */
  describe?: (key: string) => Describe | null
  /** A small picture that does not move (General's card). */
  still?: boolean
  label: string
  className?: string
}

const outlinesByUrl = new Map<string, Promise<{ features?: unknown[] }>>()
const loadOutlines = (url: string) => {
  let hit = outlinesByUrl.get(url)
  if (!hit) {
    hit = fetch(url).then((r) => {
      if (!r.ok) throw new Error(String(r.status))
      return r.json() as Promise<{ features?: unknown[] }>
    }).catch((e: unknown) => { outlinesByUrl.delete(url); throw e })
    outlinesByUrl.set(url, hit)
  }
  return hit
}

function placeName(level: 'district' | 'province' | 'department', key: string, fallback: unknown): string {
  if (level === 'department') return typeof fallback === 'string' ? fallback : key
  if (level === 'province') return `Provincia de ${provinceOf(`${key}01`)?.name ?? key}`
  return districtNameOf(key) ?? (typeof fallback === 'string' ? fallback : key)
}

export default function DistrictMap({ level, shaded, tone = 'green', describe, still = false, label, className = '', outlinesUrl = DISTRICT_OUTLINES_URL, frame, outlineCode }: DistrictMapProps) {
  const box = useRef<HTMLDivElement>(null)
  const mapRef = useRef<mapboxgl.Map | null>(null)
  const boxes = useRef<Map<string, LngLatBox> | null>(null)
  // The outlines file whose layers are in the map: a map made again for another file is not ready until its own are.
  const [readyFor, setReadyFor] = useState<string | null>(null)
  const ready = readyFor === outlinesUrl
  const [failed, setFailed] = useState(!TOKEN)
  // ALN-05: the heat ramp in greens when webConceptAlign is on.
  const heat = useChartPalette().heat
  const latest = useRef({ level, shaded, tone, describe })
  latest.current = { level, shaded, tone, describe }

  // The map, created once.
  useEffect(() => {
    if (!box.current || !TOKEN) return
    let map: mapboxgl.Map
    try {
      mapboxgl.accessToken = TOKEN
      map = new mapboxgl.Map({
        container: box.current,
        style: MAPBOX_STYLE,
        bounds: level === 'department' ? PERU_BOX : REGION_BOX,
        fitBoundsOptions: { padding: 16 },
        interactive: !still,
        attributionControl: true,
        language: 'es',
      })
    } catch {
      setFailed(true)
      return
    }
    mapRef.current = map
    if (!still && window.matchMedia?.('(min-width: 768px)').matches) {
      map.addControl(new mapboxgl.NavigationControl({ showCompass: false }), 'top-right')
    }
    if (!still) map.scrollZoom?.disable()
    const refit = new ResizeObserver(() => map.resize())
    refit.observe(box.current)
    // As on Explorar: no business, transit or landmark names (ADR-033).
    map.on('style.load', () => {
      for (const key of ['showPointOfInterestLabels', 'showTransitLabels', 'showLandmarkIcons', 'showLandmarkIconLabels']) {
        try { map.setConfigProperty('basemap', key, false) } catch { /* a key this style version lacks */ }
      }
    })
    let gone = false
    map.on('load', () => {
      loadOutlines(outlinesUrl).then((geo) => {
        if (gone) return
        boxes.current = boxesByCode(geo as Parameters<typeof boxesByCode>[0])
        map.addSource(SOURCE, { type: 'geojson', data: geo as GeoJSON.FeatureCollection })
        map.addLayer({ id: FILL, type: 'fill', source: SOURCE, paint: { 'fill-color': token('map-empty'), 'fill-opacity': 0.72 } })
        map.addLayer({ id: LINE, type: 'line', source: SOURCE, paint: { 'line-color': 'white', 'line-width': 0.8 } })
        // PE-08: the framed departamento is outlined in black on the «Perú» map.
        map.addLayer({ id: OUTLINE, type: 'line', source: SOURCE, filter: ['==', ['get', 'ubigeo'], ''], paint: { 'line-color': '#1c1c1c', 'line-width': 2.2 } })
        setReadyFor(outlinesUrl)
      }).catch(() => { if (!gone) setFailed(true) })
    })
    map.on('error', (e) => {
      // A refused token or style: say so instead of an empty box.
      const status = (e?.error as { status?: number } | undefined)?.status
      if (status === 401 || status === 403) setFailed(true)
    })

    // The hover card: the place's name and its number, or "Pocos datos".
    let popup: mapboxgl.Popup | null = null
    if (!still) {
      popup = new mapboxgl.Popup({ closeButton: false, closeOnClick: false, offset: 12, className: 'analitica-popup' })
      map.on('mousemove', FILL, (e: mapboxgl.MapLayerMouseEvent) => {
        const f = e.features?.[0]
        const ubigeo = typeof f?.properties?.ubigeo === 'string' ? f.properties.ubigeo : ''
        if (!ubigeo || !popup) return
        const { level: lv, shaded: sh, describe: ds } = latest.current
        const key = lv === 'province' ? ubigeo.slice(0, 6) : ubigeo
        const said = sh[key] ? ds?.(key) : null
        const el = document.createElement('div')
        const t = document.createElement('p')
        t.className = 'font-sans text-sm font-medium text-ink'
        t.textContent = said?.title ?? placeName(lv, key, lv === 'department' ? f?.properties?.departamento : f?.properties?.distrito)
        const l = document.createElement('p')
        l.className = 'text-[13px] text-ink-secondary'
        l.textContent = said?.line ?? 'Pocos datos'
        el.append(t, l)
        map.getCanvas().style.cursor = 'default'
        popup.setLngLat(e.lngLat).setDOMContent(el).addTo(map)
      })
      map.on('mouseleave', FILL, () => popup?.remove())
    }
    return () => {
      gone = true
      refit.disconnect()
      popup?.remove()
      map.remove()
      mapRef.current = null
    }
  }, [still, outlinesUrl])

  // Colours and where it looks, whenever the numbers change.
  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return
    const ramp = (tone === 'heat' ? heat : RAMPS[tone]).map((t) => token(t))
    map.setPaintProperty(FILL, 'fill-color', fillExpression(shaded, ramp, token('map-empty'), level) as mapboxgl.ExpressionSpecification)
    map.setPaintProperty(LINE, 'line-width', level === 'province' ? 0.4 : 0.8)
    map.setFilter(OUTLINE, ['==', ['get', 'ubigeo'], outlineCode ?? ''])
    const keys = Object.keys(shaded)
    // Piura keeps its own box (the city of Piura when a district has a number); another departamento, or the whole of Peru, is shown whole.
    const piura = !frame || frame === 'PE20'
    const target = level === 'department' ? PERU_BOX
      : !boxes.current ? REGION_BOX
        : piura ? (level === 'province' ? REGION_BOX : focusBox(boxes.current, keys))
          : unionBox(boxes.current)
    map.fitBounds(target, { padding: still ? 12 : 40, maxZoom: 10.5, duration: 0 })
  }, [ready, shaded, tone, level, still, heat, frame, outlineCode])

  return (
    <div className={`relative overflow-hidden rounded-[16px] bg-surface-muted ${className}`}>
      <div ref={box} className="h-full w-full" role="img" aria-label={label} data-testid="analytics-map" />
      {failed && (
        <p className="absolute inset-0 flex items-center justify-center px-6 text-center text-sm text-ink-secondary">
          No pudimos cargar el mapa. Los números están al lado.
        </p>
      )}
    </div>
  )
}
