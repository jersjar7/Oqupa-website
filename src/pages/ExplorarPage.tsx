// DISC-02 — the website's Explorar redesign (concept w-home, w-x-filters,
// w-x-sort, w-x-layers, w-pinsel, w-locask, w-sys-location; phone m-w-home).
//
// Computer: the list and the map side by side; moving the map updates the
// list, choosing a pin rings its card. Phone: the map first (ADR-030), the
// list one tap away. Filtros is one window (a sheet on a phone) with the
// count it leaves; Ordenar sorts the list; Capas del mapa switches Mapa /
// Satélite and Día / Noche; Mi ubicación shows our card before the browser's
// prompt, and only a district ever leaves the browser. No Avísame and no
// saved searches (ADR-085). The search finds places only until DISC-31.
//
// Behind `newExplorar` (ExplorePage decides); off, /explorar is unchanged.
//
// MAP-ALL-w (ADR-100, switch `webMapAllDefault`): it opens on every listing,
// sale and rent; tapping the chosen chip again shows everything (lib/map/mapAll).
// FIX-O-w (same switch, batch O): the price follows the kind — none with
// «Todas», dollars to buy, soles a month to rent (lib/map/priceByOperation).
// FIX-P-w (batch P): to rent, the Plazo picks a month or a night; «Todos» has none.
import { useCallback, useEffect, useMemo, useRef, useState, lazy, Suspense } from 'react'
import { createPortal } from 'react-dom'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { Check, ChevronDown, List, Map as MapIcon, MapPin, MapPinOff, Search, SearchX, SlidersHorizontal } from 'lucide-react'
import { useExploreListings } from '@/hooks/useExploreListings'
import { filterListings, useMapFilters } from '@/hooks/useMapFilters'
import { useMapSearchReport } from '@/hooks/useMapSearchReport'
import { firestoreService } from '@/services/firestoreService'
import { useInfiniteScroll } from '@/hooks/useInfiniteScroll'
import { useDocumentMeta } from '@/hooks/useDocumentMeta'
import { useExploreInteraction } from '@/hooks/useExploreInteraction'
import { useMediaQuery } from '@/hooks/useMediaQuery'
import { useFilterAnalytics } from '@/hooks/useFilterAnalytics'
import { useOneHouseOnePin, useSharedHouseMap } from '@/app/features/sharedHouses/useSharedHouses'
import type { MapCamera } from '@/components/explore/ExploreMap'
import MobileListingSheet from '@/components/explore/MobileListingSheet'
import FiltrosPanel from '@/components/explore/explorar/FiltrosPanel'
import LayersControl from '@/components/explore/explorar/LayersControl'
import LocationAskCard from '@/components/explore/explorar/LocationAskCard'
import ExplorarListCard from '@/components/explore/explorar/ExplorarListCard'
import PhoneMapLoading from '@/components/explore/explorar/PhoneMapLoading'
import Button from '@/app/components/ui/Button'
import { searchPlaces, PLACE_SEARCH_PLACEHOLDER, type PlaceHit } from '@/components/explore/explorar/placeSearch'
import { PeruPlaces } from '@/lib/map/peruPlaces'
import { ExplorarFooter } from '@/components/layout/Footer'
import SearchBox, { type SearchResult } from '@/app/components/ui/SearchBox'
import { DIRECTORY_SWITCH } from '@/app/features/directory/directoryModel'
import { searchPeople } from '@/app/features/directory/directoryService'
import { peopleRows, withGroups } from '@/app/features/directory/searchRows'
import Menu from '@/app/components/ui/Menu'
import Modal from '@/app/components/ui/Modal'
import { ListingTileSkeleton } from '@/app/components/ui/ListingTile'
import { CHIP, CHIP_IDLE, CHIP_ON } from '@/app/components/ui/Chip'
import { FOCUS_RING } from '@/app/components/ui/states'
import { activeFilterCount, clearedFilters } from '@/lib/map/filterCount'
import { MAP_FILTERS_Z } from '@/lib/map/mapView'
import { emptyListOtherOperation, emptyListTitle, listingsInsideBounds, sortListingsForList, type ListSort } from '@/lib/map/listLogic'
import { penPerUsdForThisVisit, penPerUsdRightNow } from '@/lib/map/exchangeRates'
import { currentPosition, currentPositionOrDenied, type LatLng } from '@/lib/map/myLocation'
import { useCapabilitySwitch } from '@/lib/capabilitySwitches'
import { currencyFor, priceThatApplies, withOperation } from '@/lib/map/priceByOperation'
import { BOTH_KINDS_MAX_PAGES, MAP_ALL_SWITCH, MAP_ALL_WORDS, keepOperation, nextOperation, otherOperationCount as otherKindInView, startingOperation } from '@/lib/map/mapAll'
import { PERU_FENCE_WORDS, PERU_WIDE_SWITCH, showEmptyPlace } from '@/lib/map/peruFence'
import { FIRST_VISIT_SWITCH } from '@/app/features/firstVisit/firstVisit'
import { DistrictResolver } from '@/lib/map/districtResolver'
import {
  EXPLORAR_SORTS, LOCATION_DENIED_MESSAGE, bedroomsChipLabel, geolocationPermission, locateWithAsk, loadLayers, phoneButtonBottom, priceChipLabel, propertiesCount, nearYouHeading,
  publishedByChipLabel, saveLayers, seeListLabel, sortLabel, typeChipLabel, type MapLayersChoice,
} from '@/lib/map/explorar'
import { exploreLoadErrorMessage } from '@/lib/exploreEmptyState'
import { BUSCAR_PATH, BUSCAR_WORDS, usePhoneDirectory, type ZoneFocus } from '@/app/features/phoneDirectory/phoneDirectory'
import { PHONE_EXPLORAR_SWITCH, PHONE_EXPLORAR_WORDS, emptyFiltersSummary, expandBounds, phoneSortLabel } from '@/lib/map/phoneExplorar'
import { pointerWords, usePointerKind } from '@/lib/pointerWords'
import { isAlquilerOnlyType, type PropertyType } from '@/types/enums'
import type { Bounds } from '@/lib/map/mapPoint'
import type { ListingWithProperty, MapFilters } from '@/types/explore'

const ExploreMap = lazy(() => import('@/components/explore/ExploreMap'))
const TOKEN = (import.meta.env.VITE_MAPBOX_ACCESS_TOKEN as string | undefined) ?? ''

/** Room kept at the bottom of the computer's map for the Mapbox logo and ⓘ. */
const LOGO_RESERVE = 36

const chip = (on: boolean) => `${CHIP} ${FOCUS_RING} ${on ? CHIP_ON : CHIP_IDLE}`

/**
 * LAND-W: `embedded` draws the computer's map and list as a section of the new
 * oqupa.com landing (a fixed-height block in the page, not the whole screen),
 * with the drawn heading «Propiedades cerca de ti · N». Everything else (the
 * map, the filters, the listings) is this same page.
 */
export default function ExplorarPage({ embedded = false }: { embedded?: boolean } = {}) {
  const location = useLocation()
  const navigate = useNavigate()
  // WEB-CARD (K20): below 1000 px Explorar behaves as on the phone — the list full width, VER MAPA floating.
  const isDesktop = useMediaQuery('(min-width: 1000px)')
  const pointer = usePointerKind()
  // VAR-02: the phone's drawn Explorar, behind the `phoneExplorar` switch.
  const phoneSwitch = useCapabilitySwitch(PHONE_EXPLORAR_SWITCH)
  const phoneNew = phoneSwitch && !isDesktop
  // VAR-16: the phone's search is its own page (Buscar), behind `phoneDirectory`.
  const buscarPage = usePhoneDirectory()

  useDocumentMeta({
    title: 'Explorar Propiedades - Oqupa',
    description:
      'Explora propiedades en venta y alquiler. Encuentra casas, departamentos, terrenos y más en el mapa interactivo de Oqupa.',
    url: `${window.location.origin}/explorar`,
  })

  // After publishing: the map opens on the new listing (and on Alquiler for a
  // rental, PUB-08). Read once, then cleared so a refresh does not re-focus.
  const arrival = useMemo(() => {
    const state = location.state as (ZoneFocus & { focusOperation?: string }) | null
    const center = state?.focusLat != null && state?.focusLng != null ? { lat: state.focusLat, lng: state.focusLng } : undefined
    // VAR-16: a zone chosen on the Buscar page (a district's box).
    const box = state?.focusBox
    if (state && (center || box || state.focusOperation)) navigate(location.pathname, { replace: true, state: {} })
    const op = state?.focusOperation
    return { center, box, operation: op === 'alquiler' ? ('alquiler' as const) : op === 'venta' ? ('venta' as const) : undefined }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // MAP-ALL-w: ExplorePage mounts this page only once the switches are read,
  // so the first render already knows how the map opens.
  const allDefault = useCapabilitySwitch(MAP_ALL_SWITCH)
  const [chosenFilters, setFilters] = useState<MapFilters>(() => ({
    operationType: startingOperation(allDefault, arrival.operation),
    rentalDurationType: null,
    propertyTypes: [],
    priceMin: null,
    priceMax: null,
    priceCurrency: allDefault ? currencyFor(startingOperation(allDefault, arrival.operation)) : 'USD',
    bedroomsMin: null,
    publishedBy: null,
  }))
  // FIX-O-w: on, the price as it really applies (none with «Todas»); off, as chosen.
  const filters = useMemo(() => (allDefault ? priceThatApplies(chosenFilters) : chosenFilters), [allDefault, chosenFilters])
  const [penPerUsd, setPenPerUsd] = useState(penPerUsdRightNow)
  const [mapBounds, setMapBounds] = useState<Bounds | null>(null)
  const {
    data: items, isLoading, error, fetchNextPage, hasNextPage, isFetchingNextPage, hitPageCeiling, refetch,
  } = useExploreListings(allDefault ? null : filters.operationType, allDefault ? { maxPages: BOTH_KINDS_MAX_PAGES } : {})
  // On: both kinds are loaded once and the chosen kind is picked here.
  const kindItems = useMemo(() => (allDefault ? keepOperation(items, filters.operationType) : items), [allDefault, items, filters.operationType])
  const { filtered: offersFiltered, visible: offersVisible } = useMapFilters(kindItems, filters, mapBounds, penPerUsd)
  // DISC-37: one pin and one card per shared house (switch webSharedHouses);
  // off, these are the filtered offers exactly as before.
  const houses = useSharedHouseMap(items)
  const filtered = useOneHouseOnePin(offersFiltered, houses)
  // The list shows the same item for a house as the map (so a chosen pin rings its card).
  const visible = useMemo(
    () => (houses.size === 0 ? offersVisible : mapBounds ? listingsInsideBounds(filtered, mapBounds) : filtered),
    [houses, offersVisible, filtered, mapBounds],
  )
  useMapSearchReport(filters, mapBounds, penPerUsd, (s) => firestoreService.recordMapSearch(s))
  useFilterAnalytics(filters, filtered.length, !isLoading && !error && !isFetchingNextPage && (!hasNextPage || hitPageCeiling))
  const isVenta = filters.operationType !== 'alquiler'
  const bothKinds = filters.operationType === null

  useEffect(() => {
    let alive = true
    void penPerUsdForThisVisit().then((rate) => alive && setPenPerUsd(rate))
    return () => {
      alive = false
    }
  }, [])

  // --- the list -------------------------------------------------------------
  const [sort, setSort] = useState<ListSort>('recomendados')
  const [sessionSeed] = useState(() => Math.floor(Math.random() * 2 ** 31))
  const [listOpen, setListOpen] = useState(false) // phone only
  const [spotItems, setSpotItems] = useState<ListingWithProperty[] | null>(null)
  const [listHoverId, setListHoverId] = useState<string | null>(null)
  const listItems = spotItems ?? visible
  const sorted = useMemo(() => sortListingsForList(listItems, sort, sessionSeed, penPerUsd), [listItems, sort, sessionSeed, penPerUsd])
  const openSpot = useCallback((group: ListingWithProperty[]) => {
    setSpotItems(group)
    setListOpen(true)
  }, [])

  // The other operation, offered only when this part of the map has none.
  const otherOperation = isVenta ? 'alquiler' : 'venta'
  const listEmpty = !isLoading && visible.length === 0
  const { data: otherItems } = useExploreListings(otherOperation, { enabled: listEmpty && !allDefault })
  const otherOperationCount = useMemo(
    () => (!listEmpty ? 0 : allDefault ? otherKindInView(items, filters.operationType, mapBounds) : mapBounds ? listingsInsideBounds(otherItems, mapBounds).length : 0),
    [otherItems, items, mapBounds, listEmpty, allDefault, filters.operationType],
  )

  const { hoveredId, selectedId, panelRef, handleMarkerHover, handleMarkerClick, handleDismiss } = useExploreInteraction()
  const selectedItem = useMemo(() => (selectedId ? filtered.find((i) => i.listing.id === selectedId) ?? null : null), [filtered, selectedId])

  const setOperation = useCallback((tapped: 'venta' | 'alquiler') => {
    handleDismiss()
    setSpotItems(null)
    setFilters((prev) => {
      const op = nextOperation(prev.operationType, tapped, allDefault)
      return {
        // FIX-O-w: another kind clears a price that no longer applies.
        ...(allDefault ? withOperation(prev, op) : prev),
        operationType: op,
        rentalDurationType: op === 'alquiler' ? (prev.rentalDurationType ?? null) : null,
        propertyTypes: op === 'venta' ? prev.propertyTypes.filter((t) => !isAlquilerOnlyType(t as PropertyType)) : prev.propertyTypes,
      }
    })
  }, [handleDismiss, allDefault])

  const handleBoundsChanged = (bounds: Bounds) => {
    setMapBounds(bounds)
    if (isDesktop) setSpotItems(null)
  }

  const sentinelRef = useInfiniteScroll(fetchNextPage, hasNextPage && !isFetchingNextPage)

  // --- Filtros ----------------------------------------------------------------
  const [filtersOpen, setFiltersOpen] = useState(false)
  const inView = useMemo(() => (mapBounds ? listingsInsideBounds(items, mapBounds) : items), [items, mapBounds])
  const countFor = useCallback(
    (draft: MapFilters) => (allDefault ? filterListings(keepOperation(inView, draft.operationType), priceThatApplies(draft), penPerUsd) : filterListings(inView, draft, penPerUsd)).length,
    [inView, penPerUsd, allDefault],
  )
  const closeFilters = useCallback(() => setFiltersOpen(false), [])
  const activeCount = activeFilterCount(filters)

  // --- Capas del mapa ----------------------------------------------------------
  const [layers, setLayers] = useState<MapLayersChoice>(() => loadLayers())
  const changeLayers = (v: MapLayersChoice) => {
    setLayers(v)
    saveLayers(v)
  }

  // --- Mi ubicación: our card first, then the browser's prompt ------------------
  const [askOpen, setAskOpen] = useState(false)
  const askAnswer = useRef<((yes: boolean) => void) | null>(null)
  const answerAsk = useCallback((yes: boolean) => {
    setAskOpen(false)
    askAnswer.current?.(yes)
    askAnswer.current = null
  }, [])
  // GAP-01 (w-locdenied): a no in the browser's own prompt gets the same
  // line on the padlock, with the drawn icon; the map stays on Piura.
  const firstVisitOn = useCapabilitySwitch(FIRST_VISIT_SWITCH)
  const peruWide = useCapabilitySwitch(PERU_WIDE_SWITCH)
  // DISC-31: with `directoryWeb` on, the one search also finds inmobiliarias and asesores.
  const directoryOn = useCapabilitySwitch(DIRECTORY_SWITCH)
  const peoplePaths = useRef(new Map<string, string>())
  const locate = useCallback(
    (): Promise<LatLng | null> =>
      locateWithAsk({
        permission: () => geolocationPermission(),
        ask: () => new Promise<boolean>((resolve) => {
          askAnswer.current = resolve
          setAskOpen(true)
        }),
        position: () => (firstVisitOn ? currentPositionOrDenied() : currentPosition()),
        onDenied: () => (firstVisitOn
          ? toast(LOCATION_DENIED_MESSAGE, { id: 'location-denied', icon: <MapPinOff aria-hidden="true" className="h-5 w-5" strokeWidth={2} /> })
          : toast(LOCATION_DENIED_MESSAGE)),
      }),
    [firstVisitOn],
  )
  useEffect(() => () => askAnswer.current?.(false), [])

  // --- the search: places only until DISC-31 -------------------------------------
  const cameraRef = useRef<MapCamera | null>(null)
  const hitsRef = useRef(new Map<string, PlaceHit>())
  // VAR-16: a zone chosen on the Buscar page moves the map once it is ready.
  const pendingBox = useRef(arrival.box)
  useEffect(() => {
    if (!pendingBox.current || !cameraRef.current) return
    cameraRef.current.fitBounds(pendingBox.current)
    pendingBox.current = undefined
  }, [mapBounds])
  // PE-04: with `peruWide` on, the districts of all of Peru (the national
  // names index), each with how many of the loaded listings it holds.
  const itemsRef = useRef(items)
  itemsRef.current = items
  // PE-04b: the zones near the map view come first (sent rounded, ~11 km).
  const boundsRef = useRef(mapBounds)
  boundsRef.current = mapBounds
  const runSearch = useCallback(async (q: string): Promise<SearchResult[]> => {
    const national = peruWide ? await PeruPlaces.load().catch(() => undefined) : undefined
    let countOf: ((code: string) => number) | undefined
    if (national) {
      const counts = new Map<string, number>()
      for (const it of itemsRef.current ?? []) {
        const l = it.property.location
        const code = national.codeOf(l.distrito, l.provincia, l.departamento)
        if (code) counts.set(code, (counts.get(code) ?? 0) + 1)
      }
      countOf = (code) => counts.get(code) ?? 0
    }
    const b = boundsRef.current
    const near = b ? { lat: (b.south + b.north) / 2, lng: (b.west + b.east) / 2 } : undefined
    const [placed, found] = await Promise.all([
      searchPlaces(q, { token: TOKEN, national, countOf, near }),
      directoryOn ? searchPeople(q).catch(() => []) : Promise.resolve([]),
    ])
    hitsRef.current = placed.hits
    const people = peopleRows(found)
    peoplePaths.current = people.paths
    return withGroups(placed.results, people.rows)
  }, [peruWide, directoryOn])
  const openPlace = useCallback(async (r: SearchResult) => {
    const page = peoplePaths.current.get(r.id)
    if (page) { navigate(page); return }
    const hit = hitsRef.current.get(r.id)
    if (!hit) return
    handleDismiss()
    if (hit.kind === 'point') {
      cameraRef.current?.flyTo(hit.lat, hit.lng, 15)
      return
    }
    if (hit.box) {
      cameraRef.current?.fitBounds(hit.box)
      return
    }
    try {
      const box = (await DistrictResolver.load()).boundsOf(hit.district)
      if (box) cameraRef.current?.fitBounds(box)
    } catch {
      /* the outlines could not be read: the map stays where it is */
    }
  }, [handleDismiss, navigate])
  const openFirstPlace = useCallback(async (q: string) => {
    const results = await runSearch(q).catch(() => [])
    if (results[0]) void openPlace(results[0])
  }, [runSearch, openPlace])

  // --- what covers the bottom of the phone's map (the logo and ⓘ sit above it) ---
  const [sheetHeight, setSheetHeight] = useState(0)
  const [phonePanelHeight, setPhonePanelHeight] = useState(0)
  const phonePanelRef = useRef<HTMLDivElement | null>(null)
  const phonePanelOpen = !isDesktop && (filtersOpen || askOpen)
  useEffect(() => {
    const el = phonePanelRef.current
    if (!phonePanelOpen || !el) {
      setPhonePanelHeight(0)
      return
    }
    const report = () => setPhonePanelHeight(el.getBoundingClientRect().height)
    report()
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(report)
    ro?.observe(el)
    return () => ro?.disconnect()
  }, [phonePanelOpen, filtersOpen, askOpen])
  const phoneCover = isDesktop ? 0 : phonePanelOpen ? phonePanelHeight : listOpen ? 0 : sheetHeight

  // --- pieces shared by both widths ------------------------------------------------
  const chipRow = (
    <div className="-mx-1 flex gap-2 overflow-x-auto py-0.5 pl-1 pr-8 [mask-image:linear-gradient(to_right,#000_calc(100%-24px),transparent)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      <button type="button" onClick={() => setFiltersOpen(true)} aria-label={activeCount ? `Filtros, ${activeCount} activos` : 'Filtros'} className={chip(false)}>
        <SlidersHorizontal aria-hidden="true" className="h-[17px] w-[17px]" />
        {/* m-w-home: on a phone the button is the icon alone (its name is for screen readers). */}
        {!phoneNew && 'Filtros'}
        {activeCount > 0 && <span className="rounded-full bg-secondary px-1.5 py-px font-sans text-xs font-bold text-white">{activeCount}</span>}
      </button>
      <button type="button" aria-pressed={!bothKinds && isVenta} onClick={() => setOperation('venta')} className={chip(!bothKinds && isVenta)}>Comprar</button>
      <button type="button" aria-pressed={!bothKinds && !isVenta} onClick={() => setOperation('alquiler')} className={chip(!bothKinds && !isVenta)}>Alquilar</button>
      {[
        { label: typeChipLabel(filters), on: filters.propertyTypes.length > 0 },
        { label: priceChipLabel(filters), on: filters.priceMin != null || filters.priceMax != null },
        { label: bedroomsChipLabel(filters), on: filters.bedroomsMin != null },
        { label: publishedByChipLabel(filters), on: !!filters.publishedBy },
      ].map((c, i) => (
        <button key={i} type="button" onClick={() => setFiltersOpen(true)} className={chip(c.on)}>
          {c.label}
          <ChevronDown aria-hidden="true" className="h-4 w-4" />
        </button>
      ))}
    </div>
  )

  // Phone: Ordenar is a bottom sheet (concept L6); computer: a menu (A3).
  const [sortSheetOpen, setSortSheetOpen] = useState(false)
  const sortTriggerClass = `flex min-h-11 shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full px-1 font-sans text-[15px] font-medium text-secondary hover:text-green-d ${FOCUS_RING}`
  const sortMenu = !isDesktop ? (
    <>
      <button type="button" onClick={() => setSortSheetOpen(true)} aria-haspopup="dialog" aria-label={`Ordenar: ${sortLabel(sort)}`} className={sortTriggerClass}>
        {phoneNew ? phoneSortLabel(sort) : sortLabel(sort)}
        <ChevronDown aria-hidden="true" className="h-4 w-4" />
      </button>
      <Modal isOpen={sortSheetOpen} onClose={() => setSortSheetOpen(false)} title="Ordenar" placement="sheet">
        <ul className="-mx-1 flex flex-col">
          {EXPLORAR_SORTS.map((s) => {
            const on = s.id === sort
            return (
              <li key={s.id} className="border-b border-border last:border-b-0">
                <button
                  type="button"
                  aria-pressed={on}
                  onClick={() => {
                    setSort(s.id)
                    setSortSheetOpen(false)
                  }}
                  className={`flex min-h-12 w-full cursor-pointer items-center justify-between gap-3 rounded-md px-1 text-left font-sans text-base ${on ? 'font-medium text-secondary' : 'text-ink'} ${FOCUS_RING}`}
                >
                  {s.label}
                  {on && <Check aria-hidden="true" className="h-5 w-5 shrink-0 text-secondary" strokeWidth={2.4} />}
                </button>
              </li>
            )
          })}
        </ul>
      </Modal>
    </>
  ) : (
    <Menu
      label="Ordenar"
      align="right"
      panelClassName="w-[280px]"
      entries={EXPLORAR_SORTS.map((s) => ({ id: s.id, label: s.label, checked: s.id === sort, onSelect: () => setSort(s.id) }))}
      renderTrigger={({ ref, open: _open, ...p }) => (
        <button ref={ref} type="button" {...p} aria-label={`Ordenar: ${sortLabel(sort)}`} className={`flex min-h-11 shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full px-1 font-sans text-[15px] font-medium text-secondary hover:text-green-d ${FOCUS_RING}`}>
          {sortLabel(sort)}
          <ChevronDown aria-hidden="true" className="h-4 w-4" />
        </button>
      )}
    />
  )

  const listHeader = (
    <div data-testid="map-list-header" className="flex items-center justify-between gap-3">
      <p className="flex min-w-0 flex-wrap items-baseline gap-x-1.5">
        <span className={`${embedded ? 'min-w-0' : 'whitespace-nowrap'} font-serif font-normal text-ink ${phoneNew ? 'text-[19px] leading-6' : 'text-[22px] leading-7'}`}>{embedded ? nearYouHeading(listItems.length) : propertiesCount(listItems.length)}</span>
        {!embedded && <span className="whitespace-nowrap text-[15px] text-ink-secondary">{spotItems ? 'en este punto' : allDefault ? MAP_ALL_WORDS.zone : 'en esta zona del mapa'}</span>}
      </p>
      <div className="shrink-0">{sortMenu}</div>
    </div>
  )

  const offer = emptyListOtherOperation(otherOperationCount, !isVenta)
  // PE-01 (A28 / L111): with the fence down, a place nobody has published in
  // yet says so in one line — no filters on, nothing else to offer.
  const emptyPlace = showEmptyPlace({
    peruWide, loading: isLoading, failed: !!error, boundsKnown: mapBounds != null, spotOpen: !!spotItems,
    inView: visible.length, activeFilters: activeCount, otherOperationOffer: !!offer,
  })
  // m-w-empty: filters on and nothing of it here — a card over the map.
  const emptyFiltersCard = phoneNew && !isLoading && !error && !emptyPlace && !spotItems && mapBounds != null && visible.length === 0 && activeCount > 0
  // W-L135 (m-w-empty-plain): the same card when nothing is filtered — only the wider zone to offer.
  const emptyZoneCard = phoneNew && !isLoading && !error && !emptyPlace && !spotItems && mapBounds != null && visible.length === 0 && activeCount === 0
  const listBody = isLoading ? (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-5">
      {Array.from({ length: 6 }).map((_, i) => <ListingTileSkeleton key={i} />)}
    </div>
  ) : error ? null : emptyPlace ? (
    <div className="flex flex-col items-center gap-6 px-6 py-24 text-center">
      <span className="flex h-[88px] w-[88px] items-center justify-center rounded-full bg-secondary/10">
        <MapPin aria-hidden="true" className="h-8 w-8 text-secondary" />
      </span>
      <p className="max-w-[300px] font-sans text-[17px] leading-[24px] text-ink">{PERU_FENCE_WORDS.emptyPlace}</p>
    </div>
  ) : listItems.length === 0 && phoneNew && !spotItems && activeCount > 0 ? (
    // m-w-empty, reached from the open list: the same card as on the map.
    <div data-testid="empty-filters-list" className="mx-auto mt-6 max-w-sm rounded-3xl bg-white px-[18px] pb-4 pt-5 text-center shadow-float">
      <span aria-hidden="true" className="mx-auto flex size-[60px] items-center justify-center rounded-full bg-green-soft">
        <SearchX className="h-7 w-7 text-secondary" strokeWidth={2} />
      </span>
      <h2 className="mt-2 font-serif text-[22px] font-normal leading-7 text-ink">{PHONE_EXPLORAR_WORDS.emptyTitle}</h2>
      <p className="mt-1 text-[15px] leading-5 text-ink-secondary">{emptyFiltersSummary(filters)}</p>
      <div className="mt-3.5 flex gap-2">
        <Button variant="outline" size="sm" className="min-w-0 flex-1 px-2! tracking-[0.5px]!" onClick={() => { handleDismiss(); setFilters(clearedFilters(chosenFilters)) }}>{PHONE_EXPLORAR_WORDS.clearFilters}</Button>
        <Button variant="main" size="sm" className="min-w-0 flex-1 px-2! tracking-[0.5px]!" onClick={() => { setListOpen(false); if (mapBounds) cameraRef.current?.fitBounds(expandBounds(mapBounds, 2)) }}>{PHONE_EXPLORAR_WORDS.widenArea}</Button>
      </div>
    </div>
  ) : listItems.length === 0 ? (
    <div className="flex flex-col items-center gap-3 px-6 py-16 text-center">
      <h3 className="font-serif text-2xl font-normal text-ink">{phoneNew && !spotItems ? PHONE_EXPLORAR_WORDS.emptyNoFilters : bothKinds ? MAP_ALL_WORDS.emptyAll : emptyListTitle(isVenta)}</h3>
      <p className="text-[15px] leading-relaxed text-ink-secondary">{pointerWords(pointer).emptyListZoomOutHint}</p>
      {offer && (
        <button type="button" onClick={() => setOperation(otherOperation)} className={`cursor-pointer rounded text-[15px] font-medium text-secondary underline underline-offset-2 ${FOCUS_RING}`}>
          {offer}
        </button>
      )}
    </div>
  ) : (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-5">
      {sorted.map((item, i) => (
        <ExplorarListCard
          key={item.listing.id}
          item={item}
          highlighted={(hoveredId ?? selectedId) === item.listing.id}
          onHover={isDesktop ? setListHoverId : undefined}
          phone={phoneNew}
          first={i === 0}
        />
      ))}
    </div>
  )

  const ceilingNote = hitPageCeiling && (
    <p className="mb-3 rounded-lg bg-accent/40 px-3 py-2 text-[13px] text-ink">
      Mostrando las propiedades más recientes. Usa los filtros o acerca el mapa para ver el resto.
    </p>
  )

  const controlButton = isDesktop
    ? 'absolute right-[10px] z-10 flex size-[29px] cursor-pointer items-center justify-center rounded-md bg-white text-ink shadow-medium hover:bg-surface-muted disabled:opacity-60 [&_svg]:size-4'
    : 'absolute right-3 z-10 flex size-11 cursor-pointer items-center justify-center rounded-full bg-white text-ink shadow-medium hover:bg-surface-muted disabled:opacity-60'

  const map = (
    <div
      className="explorar-map relative h-full w-full"
      style={{ ['--explorar-cover' as string]: `${phoneCover}px` }}
    >
      {error && (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-cream/80">
          <p className="px-6 text-center text-sm text-error-strong">
            {exploreLoadErrorMessage(typeof navigator === 'undefined' || navigator.onLine !== false)}
          </p>
          <button onClick={() => refetch()} className="min-h-11 rounded-full bg-secondary px-5 font-sans text-sm font-bold uppercase tracking-[1px] text-white hover:bg-green-d">
            Reintentar
          </button>
        </div>
      )}
      {isLoading && (phoneNew ? <PhoneMapLoading /> : (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-cream/70">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-secondary border-t-transparent" />
        </div>
      ))}
      <Suspense fallback={phoneNew ? <PhoneMapLoading /> : <div className="h-full w-full bg-cream" />}>
        <ExploreMap
          items={filtered}
          selectedId={selectedId}
          hoveredId={hoveredId}
          onSelect={handleMarkerClick}
          onHover={handleMarkerHover}
          onBoundsChanged={handleBoundsChanged}
          initialCenter={arrival.center}
          showPreviewCard={isDesktop}
          isVenta={isVenta}
          onOpenSpot={openSpot}
          emphasizedId={isDesktop ? listHoverId : null}
          coveredBottom={!isDesktop && !listOpen && sheetHeight > 0 ? sheetHeight + 60 : 0}
          layers={layers}
          locate={locate}
          locateButtonClassName={`${controlButton} ${isDesktop ? 'top-[84px]' : 'top-[184px]'} ${phonePanelOpen ? 'hidden' : ''}`}
          cardBottomReserve={isDesktop ? LOGO_RESERVE : 0}
          cameraRef={cameraRef}
        />
      </Suspense>
      <LayersControl
        value={layers}
        onChange={changeLayers}
        buttonClassName={`${controlButton} ${isDesktop ? 'top-[121px]' : 'top-[128px]'} ${phonePanelOpen ? 'hidden' : ''}`}
        panelClassName={`absolute z-30 ${isDesktop ? 'right-[48px] top-[84px] w-[320px]' : 'right-[64px] top-[128px] w-[min(320px,calc(100%-80px))]'}`}
      />
      {isDesktop && askOpen && (
        <div className="absolute left-0 right-[52px] top-[96px] z-30 flex justify-center px-3">
          <LocationAskCard variant="card" onYes={() => answerAsk(true)} onNo={() => answerAsk(false)} />
        </div>
      )}
    </div>
  )

  // --- computer --------------------------------------------------------------------
  if (isDesktop) {
    return (
      <div className={embedded ? 'relative flex h-full w-full' : 'fixed inset-x-0 bottom-0 top-16 flex sm:top-[72px]'}>
        <aside className="relative flex w-[46%] min-w-[340px] max-w-[660px] shrink-0 flex-col border-r border-border bg-cream oq-page-bg">
          <div className="flex flex-col gap-3 px-5 pb-3 pt-4">
            <SearchBox recents={[]} search={runSearch} onOpen={openPlace} onOpenAll={openFirstPlace} placeholder={directoryOn ? 'Zona, inmobiliaria o asesor' : PLACE_SEARCH_PLACEHOLDER} keyHint={directoryOn} className="max-w-none" />
            {chipRow}
            {/* A28: the empty place is the one line — no «0 propiedades», no Ordenar. */}
            {!emptyPlace && listHeader}
          </div>
          <div ref={panelRef} className="min-h-0 flex-1 overflow-y-auto px-5 pb-6 pt-1">
            {ceilingNote}
            {listBody}
            <div ref={sentinelRef} className="h-1" />
            {isFetchingNextPage && (
              <div className="flex justify-center py-6">
                <div className="h-6 w-6 animate-spin rounded-full border-4 border-secondary border-t-transparent" />
              </div>
            )}
          </div>
          <ExplorarFooter className="border-t border-border bg-white px-6 py-1.5" />
          {filtersOpen && (
            <div className="absolute inset-0 z-30 flex items-start justify-center bg-ink/20 px-6 py-4" onMouseDown={(e) => { if (e.target === e.currentTarget) closeFilters() }}>
              <div className="flex max-h-full min-h-0 w-full max-w-[560px] flex-col">
                <FiltrosPanel
                  variant="window"
                  allOperations={allDefault}
                  filters={filters}
                  countFor={countFor}
                  onClose={closeFilters}
                  onApply={(next) => {
                    handleDismiss()
                    setSpotItems(null)
                    setFilters(next)
                    setFiltersOpen(false)
                  }}
                />
              </div>
            </div>
          )}
        </aside>
        <section className="relative min-w-0 flex-1" style={{ zIndex: 0 }}>{map}</section>
      </div>
    )
  }

  // m-w-filters, m-w-locask: a dark layer over the whole page (header and tab bar too) and the
  // sheet over it; a tap on the layer closes the sheet. On the page itself it would sit under the
  // tab bar (the page is its own stacking layer), so it is drawn on the document.
  const sheetLayer = (
    <>
      {phoneNew && (
        <div
          data-testid="sheet-scrim"
          aria-hidden="true"
          className="fixed inset-0 z-[55] bg-ink/40"
          onClick={() => (filtersOpen ? closeFilters() : answerAsk(false))}
        />
      )}
      <div
        className={`fixed inset-x-0 flex flex-col ${phoneNew ? 'z-[56]' : 'z-40 max-h-[calc(100%-200px)]'}`}
        style={phoneNew ? { bottom: 0, maxHeight: 'calc(100dvh - 24px)' } : { bottom: 'var(--phone-tabbar, 0px)', maxHeight: 'calc(100dvh - var(--phone-tabbar, 0px) - 200px)' }}
        ref={phonePanelRef}
      >
        {filtersOpen ? (
          <FiltrosPanel
            variant="sheet"
            allOperations={allDefault}
            filters={filters}
            countFor={countFor}
            onClose={closeFilters}
            onApply={(next) => {
              handleDismiss()
              setSpotItems(null)
              setFilters(next)
              setFiltersOpen(false)
            }}
          />
        ) : (
          <LocationAskCard variant="sheet" handle={phoneNew} onYes={() => answerAsk(true)} onNo={() => answerAsk(false)} />
        )}
      </div>
    </>
  )

  // --- phone: the map first (ADR-030) ------------------------------------------------
  return (
    <div className="fixed inset-x-0 top-16 sm:top-[72px]" style={{ bottom: 'var(--phone-tabbar, 0px)' }}>
      {map}

      {/* The search and the chips, over the top of the map. */}
      {!listOpen && (
        <div className="pointer-events-none absolute inset-x-0 top-0" style={{ zIndex: MAP_FILTERS_Z }}>
          <div className="pointer-events-auto flex flex-col gap-2 bg-gradient-to-b from-cream via-cream/90 to-cream/0 px-3 pb-4 pt-3">
            {buscarPage ? (
              <Link to={BUSCAR_PATH} className={`flex h-12 items-center gap-2.5 rounded-full bg-white px-4 shadow-float inset-ring-1 inset-ring-border ${FOCUS_RING}`}>
                <Search aria-hidden="true" className="size-[18px] shrink-0 text-secondary" strokeWidth={2} />
                <span className="truncate font-sans text-base text-ink-secondary">{BUSCAR_WORDS.placeholder}</span>
              </Link>
            ) : (
              <SearchBox recents={[]} search={runSearch} onOpen={openPlace} onOpenAll={openFirstPlace} placeholder={directoryOn ? 'Zona, inmobiliaria o asesor' : PLACE_SEARCH_PLACEHOLDER} keyHint={directoryOn} surface="floating" className="max-w-none" />
            )}
            {chipRow}
          </div>
        </div>
      )}

      {/* The list of what the map shows, over the map (the map stays as it was). */}
      {listOpen && (
        <div ref={panelRef} className={`absolute inset-0 z-30 overflow-y-auto bg-cream oq-page-bg oq-page-bg-fixed pb-28 ${phoneNew ? '' : 'px-4 pt-3'}`}>
          {/* m-w-list-ios: with the switch on, the chips and the count stay put while the cards scroll. */}
          <div className={phoneNew ? 'sticky top-0 z-10 bg-cream oq-page-bg oq-page-bg-fixed px-3 py-2.5' : ''}>
            <div className={phoneNew ? 'mb-2.5' : 'mb-3'}>{chipRow}</div>
            {!emptyPlace && listHeader}
          </div>
          <div className={phoneNew ? 'mt-3.5 px-3' : 'mt-3'}>
            {ceilingNote}
            {listBody}
            <div ref={sentinelRef} className="h-1" />
          </div>
          <ExplorarFooter className={`mt-8 border-t border-border pt-3 ${phoneNew ? 'px-3' : ''}`} />
        </div>
      )}

      {emptyPlace && !listOpen && !phonePanelOpen && (
        <div
          data-consent-avoid
          role="status"
          className="fixed inset-x-3 z-40 flex items-center gap-3 rounded-3xl bg-white px-5 py-4 shadow-float"
          style={{ bottom: 'calc(var(--phone-tabbar, 0px) + env(safe-area-inset-bottom, 0px) + 40px)' }}
        >
          <MapPin aria-hidden="true" className="h-6 w-6 shrink-0 text-secondary" />
          <p className="font-sans text-[16px] leading-[22px] text-ink">{PERU_FENCE_WORDS.emptyPlace}</p>
        </div>
      )}

      {emptyFiltersCard && !listOpen && !phonePanelOpen && (
        <div
          data-consent-avoid
          data-testid="empty-filters-card"
          role="status"
          className="fixed inset-x-[10px] z-40 rounded-3xl bg-white px-[18px] pb-4 pt-5 text-center shadow-float"
          style={{ bottom: 'calc(var(--phone-tabbar, 0px) + env(safe-area-inset-bottom, 0px) + 12px)' }}
        >
          <span aria-hidden="true" className="mx-auto flex size-[60px] items-center justify-center rounded-full bg-green-soft">
            <SearchX className="h-7 w-7 text-secondary" strokeWidth={2} />
          </span>
          <h2 className="mt-2 font-serif text-[22px] font-normal leading-7 text-ink">{PHONE_EXPLORAR_WORDS.emptyTitle}</h2>
          <p className="mt-1 text-[15px] leading-5 text-ink-secondary">{emptyFiltersSummary(filters)}</p>
          <div className="mt-3.5 flex gap-2">
            <Button variant="outline" size="sm" className="min-w-0 flex-1 px-2! tracking-[0.5px]!" onClick={() => { handleDismiss(); setFilters(clearedFilters(chosenFilters)) }}>{PHONE_EXPLORAR_WORDS.clearFilters}</Button>
            <Button variant="main" size="sm" className="min-w-0 flex-1 px-2! tracking-[0.5px]!" onClick={() => { if (mapBounds) cameraRef.current?.fitBounds(expandBounds(mapBounds, 2)) }}>{PHONE_EXPLORAR_WORDS.widenArea}</Button>
          </div>
        </div>
      )}

      {emptyZoneCard && !listOpen && !phonePanelOpen && (
        <div
          data-consent-avoid
          data-testid="empty-zone-card"
          role="status"
          className="fixed inset-x-[10px] z-40 rounded-3xl bg-white px-[18px] pb-4 pt-5 text-center shadow-float"
          style={{ bottom: 'calc(var(--phone-tabbar, 0px) + env(safe-area-inset-bottom, 0px) + 12px)' }}
        >
          <span aria-hidden="true" className="mx-auto flex size-[60px] items-center justify-center rounded-full bg-green-soft">
            <SearchX className="h-7 w-7 text-secondary" strokeWidth={2} />
          </span>
          <h2 className="mt-2 font-serif text-[22px] font-normal leading-7 text-ink">{PHONE_EXPLORAR_WORDS.emptyZone}</h2>
          <p className="mt-1 text-[15px] leading-5 text-ink-secondary">{PHONE_EXPLORAR_WORDS.emptyZoneLine}</p>
          <div className="mt-3.5">
            <Button variant="main" size="sm" className="w-full tracking-[0.5px]!" onClick={() => { if (mapBounds) cameraRef.current?.fitBounds(expandBounds(mapBounds, 2)) }}>{PHONE_EXPLORAR_WORDS.widenArea}</Button>
          </div>
        </div>
      )}

      {!isLoading && !phonePanelOpen && !emptyPlace && !emptyFiltersCard && !emptyZoneCard && (
        <div
          data-consent-avoid
          className="fixed left-1/2 z-40 -translate-x-1/2 transition-[bottom] duration-[250ms] ease-out"
          style={{ bottom: `calc(var(--phone-tabbar, 0px) + env(safe-area-inset-bottom, 0px) + ${phoneButtonBottom(listOpen ? 0 : sheetHeight)}px)` }}
        >
          <button
            type="button"
            onClick={() => {
              handleDismiss()
              setSpotItems(null)
              setListOpen((o) => !o)
            }}
            className={`flex h-12 cursor-pointer items-center gap-2 rounded-full bg-secondary px-5 font-sans text-sm font-bold uppercase tracking-[1px] text-white shadow-float hover:bg-green-d ${FOCUS_RING}`}
          >
            {listOpen ? <MapIcon aria-hidden="true" className="h-[18px] w-[18px]" /> : <List aria-hidden="true" className="h-[18px] w-[18px]" />}
            {listOpen ? 'Ver mapa' : seeListLabel(visible.length)}
          </button>
        </div>
      )}

      {!listOpen && !phonePanelOpen && (
        <MobileListingSheet item={selectedItem} onClose={handleDismiss} onHeightChange={setSheetHeight} drawn={phoneNew} />
      )}

      {phonePanelOpen && (phoneNew ? createPortal(sheetLayer, document.body) : sheetLayer)}
    </div>
  )
}
