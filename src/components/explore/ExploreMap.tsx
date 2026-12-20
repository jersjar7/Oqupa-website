// The explore map — Mapbox, the same map the app uses (map plan step 4,
// ADR-031; the app moved in July, ADR-012). Style A (ADR-031 items 15–18): far
// out a small dot per listing with its type drawing; closer in a white pin per
// listing with the drawing, the type in words and the price, or a word group
// ("5 aquí") where pins would overlap. Boosted listings are the same size and
// never grouped: far out a gold-edged dot, closer a gold-edged pin with photo.
//
// What to draw is decided by MapMarkerIndex (pure, tested); this component only
// owns the Mapbox map, its DOM markers and the camera.
//
// UI-03c (decision #6): while the server's `newMapPins` switch is on, the
// markers are the new pins (newPins.ts) — Venta green, Alquiler outline,
// Destacado gold — built by the same index, with the same taps.
import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import mapboxgl from 'mapbox-gl'
import 'mapbox-gl/dist/mapbox-gl.css'
import { PIURA_CENTER } from '@/lib/constants'
import { MapMarkerIndex, type MapMarker } from '@/lib/map/mapMarkers'
import { showsDots } from '@/lib/map/zoomPolicy'
import type { Bounds } from '@/lib/map/mapPoint'
import { panToReveal, previewCardPosition, PREVIEW_CARD_HEIGHT, MAP_CARD_Z } from '@/lib/map/mapView'
import { createRaisedAnchorElement, RAISED_LEADER_PX, RAISED_ANCHOR_PX } from './mapbox/pinElements'
import { markerFactories } from './mapbox/newPins'
import { useCapabilitySwitch } from '@/lib/capabilitySwitches'
import { addDepartamentoBorder, setPrivacyCircle } from './mapbox/mapLayers'
import { loadMapboxCamera, saveMapboxCamera, MAPBOX_DEFAULT_ZOOM, MAPBOX_FOCUS_ZOOM } from './mapbox/mapCamera'
import CompactListingCard from './CompactListingCard'
import CountedSelectedCard from './CountedSelectedCard'
import MyLocationButton from './MyLocationButton'
import HoverPreviewCard from './HoverPreviewCard'
import type { ListingWithProperty } from '@/types/explore'
import { isBoostLive } from '@/lib/boostState'
import { lightPresetFor, styleFor, type MapLayersChoice } from '@/lib/map/explorar'
import type { LatLng } from '@/lib/map/myLocation'

export const MAPBOX_STYLE = 'mapbox://styles/mapbox/standard'
const TOKEN = (import.meta.env.VITE_MAPBOX_ACCESS_TOKEN as string | undefined) ?? ''

export interface ExploreMapProps {
  items: ListingWithProperty[]
  selectedId: string | null
  hoveredId: string | null
  onSelect: (id: string | null) => void
  onHover: (id: string | null) => void
  onBoundsChanged?: (bounds: Bounds, zoom: number) => void
  initialCenter?: { lat: number; lng: number }
  showPreviewCard: boolean
  isVenta: boolean
  /** A shared "N aquí" pin (listings at the identical point) was clicked:
   *  list exactly those. */
  onOpenSpot?: (items: ListingWithProperty[]) => void
  /** A listing pointed at in the list beside the map (computer): its pin
   *  takes the selected look and comes to the front, so it can be found. */
  emphasizedId?: string | null
  /** Phone: how much of the bottom of the screen the listing card and the
   *  VER LISTA button cover (px), so a chosen listing hidden there is brought
   *  into view. 0 when nothing covers it. */
  coveredBottom?: number
  /** DISC-02 Capas del mapa: Mapa or Satélite, Día or Noche. Absent = the classic map. */
  layers?: MapLayersChoice
  /** DISC-02: where Mi ubicación gets the position — our card first, then the browser's prompt. */
  locate?: () => Promise<LatLng | null>
  /** DISC-02: Mi ubicación's place on the redesigned page. */
  locateButtonClassName?: string
  /** DISC-02: px kept free at the bottom of the map for the Mapbox logo and ⓘ,
   *  which the computer's listing card never covers. */
  cardBottomReserve?: number
  /** DISC-02: lets the page move the camera (the search). */
  cameraRef?: React.MutableRefObject<MapCamera | null>
  /** DISC-25: an inmobiliaria's own map. It opens on these bounds and never
   *  reads or overwrites the camera Explorar remembers; no Mi ubicación. */
  ownBounds?: Bounds
  /** DISC-25: router state for the listing a pin opens («Volver a …»). */
  linkState?: unknown
  /** LAND-STYLE: the phone landing's map sits inside a scrolling page: one finger scrolls the page, two move the map. */
  cooperative?: boolean
}

const COOPERATIVE_LOCALE = {
  'TouchPanBlocker.Message': 'Usa dos dedos para mover el mapa',
  'ScrollZoomBlocker.CtrlMessage': 'Usa Ctrl + desplazar para acercar el mapa',
  'ScrollZoomBlocker.CmdMessage': 'Usa ⌘ + desplazar para acercar el mapa',
}

/** What the page may ask of the camera. */
export interface MapCamera {
  fitBounds: (b: Bounds) => void
  flyTo: (lat: number, lng: number, zoom: number) => void
}

/** The computer's floating card is w-[370px]. */
const PREVIEW_CARD_WIDTH = 370

interface LiveMarker { key: string; marker: mapboxgl.Marker; el: HTMLElement }

export default function ExploreMap(props: ExploreMapProps) {
  if (!TOKEN) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-cream p-6 text-center text-sm text-text-secondary">
        El mapa no está disponible en este momento. Intenta de nuevo más tarde.
      </div>
    )
  }
  return <MapboxExploreMap {...props} />
}

function MapboxExploreMap({
  items, selectedId, hoveredId, onSelect, onHover, onBoundsChanged, initialCenter, showPreviewCard, isVenta, onOpenSpot,
  emphasizedId = null, coveredBottom = 0, layers, locate, locateButtonClassName, cardBottomReserve = 0, cameraRef,
  ownBounds, linkState, cooperative = false,
}: ExploreMapProps) {
  const navigate = useNavigate()
  const containerRef = useRef<HTMLDivElement | null>(null)
  const mapRef = useRef<mapboxgl.Map | null>(null)
  const liveRef = useRef<Map<string, LiveMarker>>(new Map())
  const [mapReady, setMapReady] = useState(false)
  const [previewEl, setPreviewEl] = useState<HTMLElement | null>(null)
  // Bumped each time a new map style has loaded (Capas del mapa), so the layers
  // we add are added again — a style change drops them.
  const [styleEpoch, setStyleEpoch] = useState(0)
  const layersRef = useRef(layers)
  layersRef.current = layers
  // The far-out dot whose pin is raised on a leader line (ADR-033). The
  // selected listing is raised whatever this says (ADR-048).
  const [raisedId, setRaisedId] = useState<string | null>(null)
  // UI-03c: the new pins, only while the server switch is literally on.
  const newPins = useCapabilitySwitch('newMapPins')

  // Latest callbacks/values for listeners registered once.
  const latest = useRef({ onSelect, onHover, onBoundsChanged, selectedId, isVenta, showPreviewCard, onOpenSpot, raisedId, emphasizedId, newPins })
  latest.current = { onSelect, onHover, onBoundsChanged, selectedId, isVenta, showPreviewCard, onOpenSpot, raisedId, emphasizedId, newPins }

  const index = useMemo(() => new MapMarkerIndex(items), [items])
  const indexRef = useRef(index)
  indexRef.current = index

  // --- the map, created once -------------------------------------------------
  useEffect(() => {
    if (!containerRef.current) return
    mapboxgl.accessToken = TOKEN
    const saved = ownBounds ? null : loadMapboxCamera()
    const start = initialCenter
      ? { center: initialCenter, zoom: MAPBOX_FOCUS_ZOOM }
      : saved
        ? { center: { lat: saved.lat, lng: saved.lng }, zoom: saved.zoom }
        : { center: PIURA_CENTER, zoom: MAPBOX_DEFAULT_ZOOM }
    if (initialCenter) saveMapboxCamera(initialCenter.lat, initialCenter.lng, MAPBOX_FOCUS_ZOOM)

    const map = new mapboxgl.Map({
      container: containerRef.current,
      style: layers ? styleFor(layers.base) : MAPBOX_STYLE,
      center: [start.center.lng, start.center.lat],
      zoom: start.zoom,
      ...(ownBounds ? {
        bounds: [[ownBounds.west, ownBounds.south], [ownBounds.east, ownBounds.north]] as [[number, number], [number, number]],
        fitBoundsOptions: { padding: { top: 96, bottom: 56, left: 56, right: 56 }, maxZoom: 15 },
      } : {}),
      attributionControl: true,
      ...(cooperative ? { cooperativeGestures: true, locale: COOPERATIVE_LOCALE } : {}),
    })
    // + / − only on a computer: on a phone, pinching does it (UX review
    // 2026-10-25).
    if (window.matchMedia?.('(min-width: 768px)').matches) {
      map.addControl(new mapboxgl.NavigationControl({ showCompass: false }), 'top-right')
    }
    mapRef.current = map
    let firstLoadDone = false

    const reportBounds = () => {
      const b = map.getBounds()
      if (!b) return
      latest.current.onBoundsChanged?.(
        { south: b.getSouth(), west: b.getWest(), north: b.getNorth(), east: b.getEast() },
        map.getZoom(),
      )
      if (ownBounds) return
      const c = map.getCenter()
      saveMapboxCamera(c.lat, c.lng, map.getZoom())
    }
    // The map keeps the size its box had when it started. Seen 2026-10-24 on
    // staging at 1440×900: the box grew to 769 px after start-up and the map
    // stayed 300 px tall, the rest blank, until the window was resized. Fit
    // it again once loaded and whenever the box changes.
    const container = containerRef.current
    const refit = new ResizeObserver(() => map.resize())
    refit.observe(container)
    // No business, transit or landmark names on the base map: they compete
    // with the dots (Jerson, 2026-10-25, ADR-033 — like Redfin; the app
    // already hid them). Streets and neighbourhoods stay.
    map.on('style.load', () => {
      for (const key of ['showPointOfInterestLabels', 'showTransitLabels', 'showLandmarkIcons', 'showLandmarkIconLabels']) {
        try {
          map.setConfigProperty('basemap', key, false)
        } catch {
          /* a key this style version lacks */
        }
      }
      const chosen = layersRef.current
      if (chosen) {
        try {
          map.setConfigProperty('basemap', 'lightPreset', lightPresetFor(chosen.light))
        } catch {
          /* a style without light presets */
        }
        // After a change of style (not the first load): our layers again.
        if (firstLoadDone) {
          addDepartamentoBorder(map)
          setStyleEpoch((n) => n + 1)
        }
      }
    })
    map.on('load', () => {
      firstLoadDone = true
      map.resize()
      addDepartamentoBorder(map)
      setMapReady(true)
      reportBounds()
    })
    map.on('moveend', reportBounds)
    if (cameraRef) {
      cameraRef.current = {
        fitBounds: (b) => map.fitBounds([[b.west, b.south], [b.east, b.north]], { padding: 40, maxZoom: 15, essential: true }),
        flyTo: (lat, lng, zoom) => map.flyTo({ center: [lng, lat], zoom, essential: true }),
      }
    }
    map.on('click', () => {
      // A raised pin drops back into its dot (ADR-033).
      setRaisedId(null)
      latest.current.onSelect(null)
    })

    return () => {
      refit.disconnect()
      if (cameraRef) cameraRef.current = null
      for (const live of liveRef.current.values()) live.marker.remove()
      liveRef.current.clear()
      map.remove()
      mapRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Closing the card (or opening another listing) drops the raised pin back
  // into its dot.
  useEffect(() => {
    if (raisedId && selectedId !== raisedId) setRaisedId(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId])

  // --- Capas del mapa: a new style for Satélite, the light preset for Noche ----
  const styleRef = useRef(layers ? styleFor(layers.base) : MAPBOX_STYLE)
  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapReady || !layers) return
    const want = styleFor(layers.base)
    if (styleRef.current !== want) {
      styleRef.current = want
      map.setStyle(want) // style.load applies the light and our layers
      return
    }
    try {
      map.setConfigProperty('basemap', 'lightPreset', lightPresetFor(layers.light))
    } catch {
      /* not ready yet: style.load applies it */
    }
  }, [mapReady, layers?.base, layers?.light]) // eslint-disable-line react-hooks/exhaustive-deps

  // --- markers: redrawn on every camera move and when the data changes --------
  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapReady) return
    let frame = 0
    const draw = () => {
      frame = 0
      const b = map.getBounds()
      if (!b) return
      // Close in every listing is already its own pin; the open one stays
      // raised whatever its zoom (ADR-048), which markersFor handles.
      if (latest.current.raisedId && !showsDots(map.getZoom()) && latest.current.raisedId !== latest.current.selectedId) setRaisedId(null)
      const wanted = indexRef.current.markersFor(
        { south: b.getSouth(), west: b.getWest(), north: b.getNorth(), east: b.getEast() },
        map.getZoom(),
        latest.current.selectedId,
        latest.current.raisedId,
        latest.current.emphasizedId,
      )
      reconcile(map, wanted)
    }
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(draw)
    }
    draw()
    map.on('move', schedule)
    return () => {
      map.off('move', schedule)
      if (frame) cancelAnimationFrame(frame)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapReady, index, selectedId, isVenta, raisedId, emphasizedId, newPins])

  function reconcile(map: mapboxgl.Map, wanted: MapMarker[]) {
    const live = liveRef.current
    const keep = new Set<string>()
    for (const m of wanted) {
      const key = keyOf(m, latest.current.selectedId, latest.current.isVenta, latest.current.emphasizedId, latest.current.newPins)
      keep.add(key)
      let entry = live.get(key)
      if (!entry) {
        const el = elementFor(m)
        const marker = new mapboxgl.Marker({ element: el, anchor: m.kind === 'dot' || m.kind === 'anchor' ? 'center' : 'bottom' })
          .setLngLat([m.lng, m.lat])
          .addTo(map)
        // Boosted markers sit above everything else; the selected one above them.
        // New pins: "N aquí" sits over single pins so the listings under it stay reachable.
        if (m.kind === 'group' && latest.current.newPins) el.style.zIndex = '1'
        if (m.kind !== 'group' && isBoostLive(m.item.listing)) el.style.zIndex = '2'
        if (m.kind === 'raised' || m.kind === 'anchor') el.style.zIndex = '4'
        if (m.kind === 'pin' && (m.item.listing.id === latest.current.selectedId || m.item.listing.id === latest.current.emphasizedId)) el.style.zIndex = '3'
        entry = { key, marker, el }
        live.set(key, entry)
      } else {
        entry.marker.setLngLat([m.lng, m.lat])
      }
    }
    for (const [key, entry] of live) {
      if (!keep.has(key)) {
        entry.marker.remove()
        live.delete(key)
      }
    }
  }

  function elementFor(m: MapMarker): HTMLElement {
    const make = markerFactories(latest.current.newPins)
    if (m.kind === 'pin') {
      const id = m.item.listing.id
      // New pins: a listing pointed at in the list takes the hover look
      // (board b-w-pins); today's pins take the selected look.
      const emphasized = id === latest.current.emphasizedId && id !== latest.current.selectedId
      const selected = id === latest.current.selectedId || (!latest.current.newPins && emphasized)
      const state = { selected, demo: latest.current.newPins && emphasized ? ('hover' as const) : undefined }
      const el = isBoostLive(m.item.listing) ? make.boosted(m.item, state) : make.pin(m.item, state)
      el.dataset.markerId = id
      el.addEventListener('click', (e) => {
        e.stopPropagation()
        latest.current.onSelect(id)
      })
      el.addEventListener('mouseenter', () => latest.current.onHover(id))
      el.addEventListener('mouseleave', () => latest.current.onHover(null))
      return el
    }
    if (m.kind === 'dot') {
      // A tap raises the pin of the dot it landed on, on its leader line, and
      // opens that listing's card at the same time — one tap, not two (Jerson,
      // 2026-10-30; same as the app). The raised pin shows which dot it was.
      const id = m.item.listing.id
      return make.dot(m.item, () => {
        setRaisedId(id)
        latest.current.onSelect(id)
      })
    }
    if (m.kind === 'raised' || m.kind === 'anchor') {
      const id = m.item.listing.id
      const open = () => latest.current.onSelect(id)
      return m.kind === 'raised'
        ? make.raised(m.item, open, { selected: id === latest.current.selectedId })
        : createRaisedAnchorElement(m.item, open)
    }
    // A shared pin: listings at the identical point, which no zoom can split
    // (ADR-032). A click lists exactly those.
    return make.group(m.count, latest.current.isVenta, () => {
      latest.current.onOpenSpot?.(m.items)
    })
  }

  // --- the selected listing: privacy circle + (computer) pinned preview -------
  const selectedItem = useMemo(() => items.find((i) => i.listing.id === selectedId) ?? null, [items, selectedId])
  // The open listing sits higher, on its leader line — every selected listing
  // does since ADR-048, at any zoom.
  const lift = selectedItem ? RAISED_LEADER_PX + RAISED_ANCHOR_PX / 2 : 0
  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapReady) return
    try {
      setPrivacyCircle(map, selectedItem && selectedItem.listing.showExactLocation === false ? selectedItem : null)
    } catch {
      /* a style still loading: the next style.load draws it */
    }
  }, [mapReady, selectedItem, styleEpoch])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapReady || !showPreviewCard || !selectedItem) {
      setPreviewEl(null)
      return
    }
    const el = document.createElement('div')
    const lat = selectedItem.listing.displayLatitude ?? selectedItem.property.location.latitude
    const lng = selectedItem.listing.displayLongitude ?? selectedItem.property.location.longitude
    // Beside the pin (above it, or below near the top), and always wholly
    // inside the map: near an edge it slides in rather than being cut off
    // (production, 2026-11-02). The map never moves for it (ADR-033/036).
    const marker = new mapboxgl.Marker({ element: el, anchor: 'top-left' }).setLngLat([lng, lat]).addTo(map)
    const place = () => {
      const box = map.getContainer().getBoundingClientRect()
      const point = map.project([lng, lat])
      const { left, top } = previewCardPosition({
        point,
        // DISC-02: the card stays clear of the Mapbox logo and ⓘ at the bottom.
        map: { width: box.width, height: box.height - cardBottomReserve },
        card: { width: PREVIEW_CARD_WIDTH, height: el.offsetHeight || PREVIEW_CARD_HEIGHT },
        lift,
      })
      marker.setOffset([left - point.x, top - point.y])
    }
    place()
    requestAnimationFrame(place) // once the card has its real height
    map.on('move', place)
    // Above every pin (one lit up from the list is 3), below the filters.
    marker.getElement().style.zIndex = String(MAP_CARD_Z)
    setPreviewEl(el)
    return () => {
      map.off('move', place)
      marker.remove()
      setPreviewEl(null)
    }
  }, [mapReady, showPreviewCard, selectedItem, lift, cardBottomReserve])

  // Phone: a listing just chosen can sit under the card at the bottom (or the
  // VER LISTA button above it). Bring it into view — only when it is hidden,
  // and without changing the zoom (UX review 2026-10-25; ADR-033).
  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapReady || showPreviewCard || !selectedItem || coveredBottom <= 0) return
    const lat = selectedItem.listing.displayLatitude ?? selectedItem.property.location.latitude
    const lng = selectedItem.listing.displayLongitude ?? selectedItem.property.location.longitude
    const box = map.getContainer().getBoundingClientRect()
    const coveredInMap = Math.max(0, box.bottom - (window.innerHeight - coveredBottom))
    // The middle of the pin, which sits above its point.
    const dy = panToReveal({ pointY: map.project([lng, lat]).y - 22 - lift, mapHeight: box.height, coveredBottom: coveredInMap })
    if (dy !== 0) map.panBy([0, dy], { duration: 300 })
  }, [mapReady, showPreviewCard, selectedItem, coveredBottom, lift])

  const hoveredItem = useMemo(
    () => (selectedId || !hoveredId ? null : items.find((i) => i.listing.id === hoveredId) ?? null),
    [items, hoveredId, selectedId],
  )

  return (
    <>
      <div ref={containerRef} className="h-full w-full" data-testid="explore-map" />
      {/* My Location, top right in the controls column (ADR-040, ADR-046 #4). */}
      {!ownBounds && <MyLocationButton
        onTarget={(t) => mapRef.current?.flyTo({ center: [t.lng, t.lat], zoom: t.zoom, essential: true })}
        {...(locate ? { locate } : {})}
        className={locateButtonClassName}
      />}
      {previewEl && selectedItem &&
        createPortal(
          <div
            role="button"
            tabIndex={0}
            aria-label="Ver detalles de la propiedad"
            className="cursor-pointer"
            onClick={(e) => {
              e.stopPropagation()
              navigate(`/property/${selectedItem.listing.id}`, linkState ? { state: linkState } : undefined)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                navigate(`/property/${selectedItem.listing.id}`, linkState ? { state: linkState } : undefined)
              }
            }}
          >
            <CountedSelectedCard item={selectedItem}>
              <CompactListingCard item={selectedItem} className="w-[370px]" />
            </CountedSelectedCard>
          </div>,
          previewEl,
        )}
      {showPreviewCard && <HoverPreviewCard item={hoveredItem} onHover={onHover} />}
    </>
  )
}

function keyOf(m: MapMarker, selectedId: string | null, isVenta: boolean, emphasizedId: string | null = null, newPins = false): string {
  // The style is part of every key, so turning the switch redraws every marker.
  const mode = `${isVenta ? 'v' : 'a'}${newPins ? 'n' : ''}`
  if (m.kind === 'pin') {
    const l = m.item.listing
    return `pin:${l.id}:${l.id === selectedId || l.id === emphasizedId ? 's' : ''}:${l.price.amount}:${l.price.currency}:${isBoostLive(l) ? 'b' : ''}:${mode}`
  }
  if (m.kind === 'raised') return `raised:${m.item.listing.id}:${m.item.listing.id === selectedId ? 's' : ''}:${mode}`
  if (m.kind === 'anchor') return `anchor:${m.item.listing.id}`
  if (m.kind === 'dot') return `dot:${m.item.listing.id}:${m.item.property.propertyType}:${isBoostLive(m.item.listing) ? 'b' : ''}:${mode}`
  return `group:${m.id}:${m.count}:${mode}`
}
