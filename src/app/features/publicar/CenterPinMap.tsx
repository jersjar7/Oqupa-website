// Paso 3's map (concept w-x-pub3, redesigned 2026-12-11): the pin stays in
// the middle and the person moves the map under it — "Mueve el mapa para
// ajustar el punto". The point is taken when the person stops moving the map
// (never from the map opening on its own: no silent pin, ADR-043 D6), and a
// point outside the departamento de Piura is refused, as in LocationPicker.
import { useEffect, useRef, useState } from 'react'
import mapboxgl from 'mapbox-gl'
import 'mapbox-gl/dist/mapbox-gl.css'
import { House, Move } from 'lucide-react'
import { PIURA_CENTER } from '@/lib/constants'
import { DepartamentoBorder } from '@/lib/map/departamentoBorder'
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
export const OUTSIDE_PIURA = 'Ese punto está fuera del departamento de Piura. Mueve el mapa hasta tu propiedad.'

interface CenterPinMapProps {
  latitude: number | null
  longitude: number | null
  /** The person stopped the map here (inside Piura). */
  onChange: (lat: number, lng: number) => void
  /** Fly here (a search result, or where the person is); a new key flies again. */
  focus?: { lat: number; lng: number; key: number } | null
  className?: string
}

export default function CenterPinMap({ latitude, longitude, onChange, focus = null, className = '' }: CenterPinMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const mapRef = useRef<mapboxgl.Map | null>(null)
  const [outside, setOutside] = useState(false)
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
    map.on('load', () => addDepartamentoBorder(map))
    // Only a move the person made sets the point (originalEvent is set for
    // drags, wheel and pinch; flights we start have none).
    map.on('moveend', (e: { originalEvent?: unknown }) => {
      if (!e.originalEvent) return
      const c = map.getCenter()
      void (async () => {
        let inside = true
        try {
          inside = (await DepartamentoBorder.load()).contains(c.lat, c.lng)
        } catch {
          // Permissive while the border cannot load, as LocationPicker.
        }
        if (!inside) {
          setOutside(true)
          if (lastValid.current) map.easeTo({ center: lastValid.current })
          return
        }
        setOutside(false)
        latest.current(c.lat, c.lng)
      })()
    })
    return () => {
      map.remove()
      mapRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !focus) return
    setOutside(false)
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
      {outside && <p role="alert" className="mt-2 font-sans text-small text-error-strong">{OUTSIDE_PIURA}</p>}
    </div>
  )
}
