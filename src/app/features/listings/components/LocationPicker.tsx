// The publish form's map: tap or drag to place the pin. Mapbox, the same map as
// the explore page and the app (map plan step 4; the app moved in July,
// ADR-012). A pin outside the departamento de Piura is refused.
import { useEffect, useRef, useState } from 'react'
import mapboxgl from 'mapbox-gl'
import 'mapbox-gl/dist/mapbox-gl.css'
import { PIURA_CENTER } from '@/lib/constants'
import { publishBorder } from '@/lib/map/departamentoBorder'
import { useCapabilitySwitch } from '@/lib/capabilitySwitches'
import { PERU_FENCE_WORDS, PERU_WIDE_SWITCH } from '@/lib/map/peruFence'
import { addDepartamentoBorder } from '@/components/explore/mapbox/mapLayers'
import { MAPBOX_DEFAULT_ZOOM } from '@/components/explore/mapbox/mapCamera'
import { currentPointerKind, pointerWords, usePointerKind } from '@/lib/pointerWords'

const MAPBOX_STYLE = 'mapbox://styles/mapbox/standard'
const TOKEN = (import.meta.env.VITE_MAPBOX_ACCESS_TOKEN as string | undefined) ?? ''

/** Mapbox's own overlay while one finger tries to move the map. */
const TWO_FINGER_LOCALE = {
  'TouchPanBlocker.Message': 'Usa dos dedos para mover el mapa',
  'ScrollZoomBlocker.CtrlMessage': 'Usa Ctrl + rueda para acercar el mapa',
  'ScrollZoomBlocker.CmdMessage': 'Usa ⌘ + rueda para acercar el mapa',
}

interface LocationPickerProps {
  latitude: number | null
  longitude: number | null
  onChange: (lat: number, lng: number) => void
  /** Where the person is, shown while the page asks "¿Ubicación es correcta?" (D6). */
  provisional?: { lat: number; lng: number } | null
  /** Move the map here (the person, a search result); a new key moves it again. */
  focus?: { lat: number; lng: number; key: number } | null
}

/** The brand green, read from the page's tokens (no hard-coded colour). */
function brandGreen(): string {
  try {
    return getComputedStyle(document.documentElement).getPropertyValue('--color-secondary').trim() || 'currentColor'
  } catch {
    return 'currentColor'
  }
}

export default function LocationPicker(props: LocationPickerProps) {
  return <LocationPickerMap token={TOKEN} {...props} />
}

/** Exported with an explicit token so it can be tested without env vars. */
export function LocationPickerMap({ token, latitude, longitude, onChange, provisional = null, focus = null }: LocationPickerProps & { token: string }) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const mapRef = useRef<mapboxgl.Map | null>(null)
  const markerRef = useRef<mapboxgl.Marker | null>(null)
  const provisionalRef = useRef<mapboxgl.Marker | null>(null)
  const [outsideBoundary, setOutsideBoundary] = useState(false)
  // PE-01 (ADR-096): with the fence down, Peru's border instead of Piura's.
  const peruWide = useCapabilitySwitch(PERU_WIDE_SWITCH)
  const pointer = usePointerKind()
  const latest = useRef(onChange)
  latest.current = onChange
  const hasPosition = latitude != null && longitude != null
  // The last place the pin was accepted at: a pin dropped outside Piura goes
  // back there instead of staying where it was refused.
  const lastValid = useRef<[number, number] | null>(null)
  lastValid.current = hasPosition ? [longitude!, latitude!] : null

  const tryPlace = async (lat: number, lng: number) => {
    let inside = true
    try {
      inside = (await publishBorder(peruWide)).contains(lat, lng)
    } catch {
      // Permissive while the border can't load, as before.
    }
    if (!inside) {
      setOutsideBoundary(true)
      if (lastValid.current) {
        markerRef.current?.setLngLat(lastValid.current)
      } else {
        // No valid place to go back to: the refused pin leaves the map.
        markerRef.current?.remove()
        markerRef.current = null
      }
      return
    }
    setOutsideBoundary(false)
    latest.current(lat, lng)
  }
  const tryPlaceRef = useRef(tryPlace)
  tryPlaceRef.current = tryPlace

  useEffect(() => {
    if (!token || !containerRef.current) return
    mapboxgl.accessToken = token
    // On a phone the map sits in a page that scrolls: one finger scrolls the
    // page, two fingers move the map (before, the map took every swipe and
    // the page could not be scrolled past it).
    const touch = currentPointerKind() === 'touch'
    const map = new mapboxgl.Map({
      container: containerRef.current,
      style: MAPBOX_STYLE,
      center: hasPosition ? [longitude!, latitude!] : [PIURA_CENTER.lng, PIURA_CENTER.lat],
      zoom: hasPosition ? 15 : MAPBOX_DEFAULT_ZOOM,
      ...(touch ? { cooperativeGestures: true, locale: TWO_FINGER_LOCALE } : {}),
    })
    mapRef.current = map
    map.addControl(new mapboxgl.NavigationControl({ showCompass: false }), 'top-right')
    map.on('load', () => addDepartamentoBorder(map))
    map.on('click', (e: mapboxgl.MapMouseEvent) => void tryPlaceRef.current(e.lngLat.lat, e.lngLat.lng))
    return () => {
      markerRef.current?.remove()
      markerRef.current = null
      provisionalRef.current?.remove()
      provisionalRef.current = null
      map.remove()
      mapRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !hasPosition) return
    if (!markerRef.current) {
      const marker = new mapboxgl.Marker({ color: '#F47843', draggable: true }).setLngLat([longitude!, latitude!]).addTo(map)
      marker.on('dragend', () => {
        const ll = marker.getLngLat()
        void tryPlaceRef.current(ll.lat, ll.lng)
      })
      markerRef.current = marker
    } else {
      markerRef.current.setLngLat([longitude!, latitude!])
    }
  }, [latitude, longitude, hasPosition])

  // The person's own place, while asked about: a green marker, not the pin.
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    if (!provisional) {
      provisionalRef.current?.remove()
      provisionalRef.current = null
      return
    }
    if (!provisionalRef.current) {
      provisionalRef.current = new mapboxgl.Marker({ color: brandGreen() }).setLngLat([provisional.lng, provisional.lat]).addTo(map)
    } else {
      provisionalRef.current.setLngLat([provisional.lng, provisional.lat])
    }
  }, [provisional, hasPosition])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !focus) return
    map.easeTo({ center: [focus.lng, focus.lat], zoom: Math.max(map.getZoom?.() ?? 0, 16) })
    // A new key is a new request, even to the same place.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus?.key])

  if (!token) {
    return (
      <div className="flex h-[300px] items-center justify-center rounded-xl border border-border bg-cream p-6 text-center text-sm text-text-secondary">
        El mapa no está disponible en este momento. Intenta de nuevo más tarde.
      </div>
    )
  }

  return (
    <div>
      <div ref={containerRef} className="h-[300px] overflow-hidden rounded-xl border border-border" />
      {outsideBoundary && (
        <p className="mt-2 text-xs text-error">
          {peruWide ? PERU_FENCE_WORDS.outsidePeru : 'Fuera de zona permitida — selecciona una ubicación dentro del departamento de Piura'}
        </p>
      )}
      {pointer === 'touch' && (
        <p className="mt-2 text-xs text-text-tertiary">Usa dos dedos para mover el mapa.</p>
      )}
      {hasPosition && !outsideBoundary && (
        <p className="mt-2 text-xs text-text-tertiary">
          {pointerWords(pointer).locationPickerHint} — {latitude!.toFixed(6)}, {longitude!.toFixed(6)}
        </p>
      )}
    </div>
  )
}
