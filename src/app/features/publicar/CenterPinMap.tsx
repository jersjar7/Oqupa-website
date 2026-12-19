// Paso 3's map (concept w-x-pub3, redesigned 2026-12-11): the pin stays in
// the middle and the person moves the map under it — "Mueve el mapa para
// ajustar el punto". The point is taken when the person stops moving the map
// (never from the map opening on its own: no silent pin, ADR-043 D6), and a
// point outside the departamento de Piura is refused, as in LocationPicker.
import { useEffect, useRef, useState } from 'react'
import mapboxgl from 'mapbox-gl'
import 'mapbox-gl/dist/mapbox-gl.css'
import { AlertCircle, House, Move } from 'lucide-react'
import { PIURA_CENTER } from '@/lib/constants'
import { OUTSIDE_PIURA, PERU_BORDER_URL, publishBorder } from '@/lib/map/departamentoBorder'
import { BORDER_LABELS, borderLabelShows, insidePeruBox, pinVerdict } from '@/lib/map/peruFence'
import { addDepartamentoBorder } from '@/components/explore/mapbox/mapLayers'
import { MAPBOX_DEFAULT_ZOOM } from '@/components/explore/mapbox/mapCamera'
import { currentPointerKind } from '@/lib/pointerWords'

const MAPBOX_STYLE = 'mapbox://styles/mapbox/standard'
const TOKEN = (import.meta.env.VITE_MAPBOX_ACCESS_TOKEN as string | undefined) ?? ''
const TWO_FINGER_LOCALE = {
  'TouchPanBlocker.Message': 'Usa dos dedos para mover el mapa',
  'ScrollZoomBlocker.CtrlMessage': 'Usa Ctrl + rueda para acercar el mapa',
  'ScrollZoomBlocker.CmdMessage': 'Usa ⌘ + rueda para acercar el mapa',
}
export { OUTSIDE_PIURA }

/** PE-01 (D21): Peru's border, drawn green with no tint (the app's F20). */
function addPeruBorder(map: mapboxgl.Map) {
  // The switch can arrive after the map: Piura's border goes.
  for (const id of ['departamento-border-fill', 'departamento-border-line']) if (map.getLayer(id)) map.removeLayer(id)
  if (map.getSource('departamento-border')) map.removeSource('departamento-border')
  if (map.getSource('oqupa-peru-border')) return
  map.addSource('oqupa-peru-border', { type: 'geojson', data: PERU_BORDER_URL })
  map.addLayer({ id: 'oqupa-peru-border-line', type: 'line', source: 'oqupa-peru-border', paint: { 'line-color': '#3A6A55', 'line-width': 3 } })
  // D21: «PERÚ» and the neighbour on each side, as small white labels.
  const labels = BORDER_LABELS.map((label) => {
    const { name, lat, lng } = label
    const el = document.createElement('span')
    el.textContent = name
    el.setAttribute('aria-hidden', 'true')
    el.dataset.borderLabel = name
    el.className = 'pointer-events-none rounded-full bg-white px-2 py-0.5 font-sans text-[11px] font-medium uppercase tracking-[0.5px] text-ink-secondary shadow-card'
    return { label, marker: new mapboxgl.Marker({ element: el }).setLngLat([lng, lat]).addTo(map) }
  })
  const show = () => {
    const zoom = map.getZoom()
    for (const { label, marker } of labels) marker.getElement().style.visibility = borderLabelShows(label, zoom) ? 'visible' : 'hidden'
  }
  show()
  map.on('zoom', show)
}

interface CenterPinMapProps {
  latitude: number | null
  longitude: number | null
  /** The person stopped the map here (inside Piura). */
  onChange: (lat: number, lng: number) => void
  /** Fly here (a search result, or where the person is); a new key flies again. */
  focus?: { lat: number; lng: number; key: number } | null
  className?: string
  /** PE-01: the fence is down (`peruWide`) — Peru's border, not Piura's. */
  peruWide?: boolean
  /** PE-01 (D21): the pin is across the border (SIGUIENTE is off meanwhile). */
  onOutside?: (outside: boolean) => void
}

export default function CenterPinMap({ latitude, longitude, onChange, focus = null, className = '', peruWide = false, onOutside }: CenterPinMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const mapRef = useRef<mapboxgl.Map | null>(null)
  const [outside, setOutsideState] = useState<string | null>(null)
  const reportOutside = useRef(onOutside)
  reportOutside.current = onOutside
  const setOutside = (message: string | null) => {
    setOutsideState(message)
    reportOutside.current?.(message != null)
  }
  // Read at each move, not at mount: the switch is read after the page opens
  // (hostile review r1 #1).
  const styleReady = useRef(false)
  const peruWideRef = useRef(peruWide)
  peruWideRef.current = peruWide
  const latest = useRef(onChange)
  latest.current = onChange
  const lastValid = useRef<[number, number] | null>(null)
  lastValid.current = latitude != null && longitude != null ? [longitude, latitude] : lastValid.current

  useEffect(() => {
    if (!TOKEN || !containerRef.current) return
    mapboxgl.accessToken = TOKEN
    const touch = currentPointerKind() === 'touch'
    const has = latitude != null && longitude != null
    const map = new mapboxgl.Map({
      container: containerRef.current,
      style: MAPBOX_STYLE,
      center: has ? [longitude!, latitude!] : [PIURA_CENTER.lng, PIURA_CENTER.lat],
      zoom: has ? 16 : MAPBOX_DEFAULT_ZOOM,
      ...(touch ? { cooperativeGestures: true, locale: TWO_FINGER_LOCALE } : {}),
    })
    mapRef.current = map
    map.addControl(new mapboxgl.NavigationControl({ showCompass: false }), 'bottom-right')
    map.on('load', () => {
      styleReady.current = true
      if (peruWideRef.current) addPeruBorder(map)
      else addDepartamentoBorder(map)
    })
    // Only a move the person made sets the point (originalEvent is set for
    // drags, wheel and pinch; flights we start have none).
    map.on('moveend', (e: { originalEvent?: unknown }) => {
      if (!e.originalEvent) return
      const c = map.getCenter()
      void (async () => {
        const wide = peruWideRef.current
        let inside = true
        try {
          inside = (await publishBorder(wide)).contains(c.lat, c.lng)
        } catch {
          // Piura: permissive while the border cannot load, as LocationPicker.
          // Peru: never wide open — Peru's box at least (hostile review r1 #3).
          if (wide) inside = insidePeruBox(c.lat, c.lng)
        }
        const verdict = pinVerdict({ inside, peruWide: wide })
        if (!verdict.take) {
          setOutside(verdict.message)
          if (verdict.snapBack && lastValid.current) map.easeTo({ center: lastValid.current })
          return
        }
        setOutside(null)
        latest.current(c.lat, c.lng)
      })()
    })
    return () => {
      map.remove()
      mapRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // The switch arrived after the map was drawn: draw Peru's border instead.
  useEffect(() => {
    const map = mapRef.current
    if (!map || !peruWide) return
    // Before 'load', the load handler reads the ref and draws Peru's border
    // (hostile review r2 #1: isStyleLoaded is false while tiles load).
    if (styleReady.current) addPeruBorder(map)
  }, [peruWide])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !focus) return
    setOutside(null)
    map.easeTo({ center: [focus.lng, focus.lat], zoom: Math.max(map.getZoom?.() ?? 0, 16) })
    // A new key is a new request, even to the same place.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus?.key])

  if (!TOKEN) {
    return (
      <div className={`flex items-center justify-center rounded-card bg-white p-6 text-center text-small text-ink-secondary shadow-card ${className}`}>
        El mapa no está disponible en este momento. Intenta de nuevo más tarde.
      </div>
    )
  }

  return (
    <div>
      <div className={`relative overflow-hidden rounded-card inset-ring-1 inset-ring-ink/10 ${className}`}>
        {/* Not absolute: mapbox-gl.css makes .mapboxgl-map position: relative. */}
        <div ref={containerRef} className="h-full w-full" />
        <span className="pointer-events-none absolute left-1/2 top-3 z-10 inline-flex h-9 max-w-[calc(100%-24px)] -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full bg-white px-3.5 font-sans text-[14px] font-medium text-ink shadow-card">
          <Move aria-hidden="true" className="h-4 w-4 shrink-0" strokeWidth={2} />
          <span className="truncate">Mueve el mapa para ajustar el punto</span>
        </span>
        {/* The pin: its dot is the exact centre of the map. */}
        <span aria-hidden="true" data-testid="center-pin" className="pointer-events-none absolute left-1/2 top-1/2 z-10">
          <span className="absolute left-[-4px] top-[-4px] block size-2 rounded-full bg-ink ring-2 ring-white" />
          <span className="absolute bottom-0 left-[-1px] block h-7 w-0.5 bg-ink" />
          <span className="absolute bottom-7 left-[-21px] flex size-[42px] items-center justify-center rounded-full bg-primary shadow-float">
            <House className="h-5 w-5 text-ink" strokeWidth={2} />
          </span>
        </span>
      </div>
      {outside && (
        <p role="alert" className="mt-2 flex items-start gap-1.5 font-sans text-[14px] leading-[19px] text-error-strong">
          <AlertCircle aria-hidden="true" className="mt-px h-4 w-4 shrink-0 text-error" />
          <span>{outside}</span>
        </p>
      )}
    </div>
  )
}
