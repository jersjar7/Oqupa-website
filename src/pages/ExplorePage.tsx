import { useState, useEffect, useMemo, useCallback, lazy, Suspense } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { useExploreListings } from '@/hooks/useExploreListings'
import { useMapFilters } from '@/hooks/useMapFilters'
import { useMapSearchReport } from '@/hooks/useMapSearchReport'
import { firestoreService } from '@/services/firestoreService'
import { useInfiniteScroll } from '@/hooks/useInfiniteScroll'
import { useDocumentMeta } from '@/hooks/useDocumentMeta'
import { useExploreInteraction } from '@/hooks/useExploreInteraction'
import { useIsDesktop } from '@/hooks/useMediaQuery'
import { useFilterAnalytics } from '@/hooks/useFilterAnalytics'
// Mapbox is large: loaded only when the explore page is opened.
const ExploreMap = lazy(() => import('@/components/explore/ExploreMap'))
import ExploreFilters from '@/components/explore/ExploreFilters'
import MapListView from '@/components/explore/list/MapListView'
import PhoneMapBar from '@/components/explore/PhoneMapBar'
import MapFilterBar from '@/components/explore/MapFilterBar'
import { activeFilterCount, clearedFilters, filtersDoneLabel } from '@/lib/map/filterCount'
import { MAP_FILTERS_Z } from '@/lib/map/mapView'
import { listingsInsideBounds } from '@/lib/map/listLogic'
import { penPerUsdForThisVisit, penPerUsdRightNow } from '@/lib/map/exchangeRates'
import type { Bounds } from '@/lib/map/mapPoint'
import MobileListingSheet from '@/components/explore/MobileListingSheet'
import { thumbnail } from '@/lib/imageUrl'
import { getExploreEmptyMessage, exploreLoadErrorMessage } from '@/lib/exploreEmptyState'
import { X, MapPin } from 'lucide-react'
import type { MapFilters } from '@/types/explore'
import type { ListingWithProperty } from '@/types/explore'
import { useCapabilitySwitch, useCapabilitySwitchState } from '@/lib/capabilitySwitches'
import { PERU_WIDE_SWITCH } from '@/lib/map/peruFence'
import { EXPLORAR_SWITCH } from '@/lib/map/explorar'
import ExplorarPage from '@/pages/ExplorarPage'

function PropertyCardSkeleton() {
  return (
    <div className="animate-pulse overflow-hidden rounded-xl border border-border bg-white">
      <div className="aspect-[4/3] w-full bg-background-secondary" />
      <div className="space-y-2 p-3">
        <div className="h-4 w-2/3 rounded bg-background-secondary" />
        <div className="h-3 w-1/2 rounded bg-background-secondary" />
        <div className="h-3 w-1/3 rounded bg-background-secondary" />
      </div>
    </div>
  )
}

/**
 * /explorar. DISC-02's redesign while the server's `newExplorar` switch is on;
 * otherwise the classic map below, unchanged. Nothing is drawn until the
 * switch has been read, so the map is never built twice.
 */
export default function ExplorePage() {
  const redesign = useCapabilitySwitchState(EXPLORAR_SWITCH)
  if (redesign === 'loading') return <div className="fixed inset-0 top-16 bg-cream sm:top-[72px]" />
  return redesign ? <ExplorarPage /> : <ClassicExplorePage />
}

function ClassicExplorePage() {
  const peruWide = useCapabilitySwitch(PERU_WIDE_SWITCH)
  const location = useLocation()
  const navigate = useNavigate()
  const isDesktop = useIsDesktop()

  useDocumentMeta({
    title: 'Explorar Propiedades - Oqupa',
    description:
      'Explora propiedades en venta y alquiler. Encuentra casas, departamentos, terrenos y más en el mapa interactivo de Oqupa.',
    url: `${window.location.origin}/explorar`,
  })

  // Read post-publish focus coordinates from navigation state (once)
  const initialCenter = useMemo(() => {
    const state = location.state as { focusLat?: number; focusLng?: number } | null
    if (state?.focusLat != null && state?.focusLng != null) {
      // Clear state so refreshing/returning doesn't re-focus
      navigate(location.pathname, { replace: true, state: {} })
      return { lat: state.focusLat, lng: state.focusLng }
    }
    return undefined
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  // Venta or Alquiler, never both — no "Todos" on the map (map plan step 4).
  // PUB-08: a just-published rental opens on Alquiler, where its pin is.
  const [filters, setFilters] = useState<MapFilters>(() => ({
    operationType: (location.state as { focusOperation?: string } | null)?.focusOperation === 'alquiler' ? 'alquiler' : 'venta',
    rentalDurationType: null,
    propertyTypes: [],
    priceMin: null,
    priceMax: null,
    priceCurrency: 'USD',
  }))
  // The visit's soles-per-dollar rate, for comparing a typed price with
  // listings priced in the other currency (audit 2026-11-02, top item 11).
  const [penPerUsd, setPenPerUsd] = useState(penPerUsdRightNow)
  const [mapBounds, setMapBounds] = useState<Bounds | null>(null)
  const {
    data: items,
    isLoading,
    error,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    hitPageCeiling,
    refetch,
  } = useExploreListings(filters.operationType)
  const { filtered, visible, total } = useMapFilters(items, filters, mapBounds, penPerUsd)
  // ADR-058: what people look for, by district, for owners' "Qué buscan en tu zona".
  useMapSearchReport(filters, mapBounds, penPerUsd, (s) => firestoreService.recordMapSearch(s))
  // filter_applied / search_no_results (metrics plan A12a). Counts every
  // matching listing, not just those in view, as the app does — so it waits
  // until the whole catalogue for this operation has loaded.
  useFilterAnalytics(
    filters,
    filtered.length,
    !isLoading && !error && !isFetchingNextPage && (!hasNextPage || hitPageCeiling),
  )
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [toastDismissed, setToastDismissed] = useState(false)
  const isVenta = filters.operationType !== 'alquiler'

  // The list (map plan steps 3–4): exactly what the map is showing. One seed
  // per visit — a stable order within the visit, fair turns at the top for
  // equally boosted listings across visits.
  const [listOpen, setListOpen] = useState(false)
  // Opened from a shared "N aquí" pin (listings at the identical point,
  // ADR-032): the list shows exactly those until the map moves or VER MAPA.
  const [spotItems, setSpotItems] = useState<ListingWithProperty[] | null>(null)
  // The card pointed at in the list beside the map (computer), shown on the map.
  const [listHoverId, setListHoverId] = useState<string | null>(null)
  const openSpot = useCallback((items: ListingWithProperty[]) => {
    setSpotItems(items)
    setListOpen(true)
  }, [])
  const [sessionSeed] = useState(() => Math.floor(Math.random() * 2 ** 31))
  const [sheetHeight, setSheetHeight] = useState(0)

  // How many of the OTHER operation are in view — only asked when the list is
  // empty, for its "O mira las 4 en alquiler…" offer.
  const otherOperation = isVenta ? 'alquiler' : 'venta'
  const listEmpty = !isLoading && visible.length === 0
  const { data: otherItems } = useExploreListings(otherOperation, { enabled: listEmpty })
  const otherOperationCount = useMemo(
    () => (mapBounds && listEmpty ? listingsInsideBounds(otherItems, mapBounds).length : 0),
    [otherItems, mapBounds, listEmpty],
  )
  const switchOperation = useCallback(() => {
    setFilters((prev) => ({
      ...prev,
      operationType: prev.operationType === 'alquiler' ? 'venta' : 'alquiler',
      rentalDurationType: null,
      propertyTypes: [],
    }))
  }, [])

  const {
    hoveredId,
    selectedId,
    panelRef,
    handleMarkerHover,
    handleMarkerClick,
    handleDismiss,
  } = useExploreInteraction()

  // Find the selected item for mobile sheet
  const selectedItem = useMemo(() => {
    if (!selectedId) return null
    return filtered.find((i) => i.listing.id === selectedId) ?? null
  }, [filtered, selectedId])

  // Reset toast dismissal when results appear, so it shows again on next empty view
  // The visit's exchange rate, fetched once in the background as the page opens
  // so the list's price sorts already have it (ADR-031 item 19).
  useEffect(() => {
    let alive = true
    void penPerUsdForThisVisit().then((rate) => alive && setPenPerUsd(rate))
    return () => {
      alive = false
    }
  }, [])

  useEffect(() => {
    if (visible.length > 0) setToastDismissed(false)
  }, [visible.length])

  const handleBoundsChanged = (bounds: Bounds) => {
    setMapBounds(bounds)
    // On a computer the list sits beside the map: moving the map goes back
    // to "what the map shows". (On a phone the list covers the map.)
    if (isDesktop) setSpotItems(null)
  }

  // Prefetch thumbnail images when listing data arrives
  useEffect(() => {
    if (!items?.length) return
    for (const item of items) {
      const ref = item.property.media.photoKeys?.[0] ?? item.property.media.propertyPhotoUrls[0]
      if (ref) {
        const img = new Image()
        img.src = thumbnail(ref)
      }
    }
  }, [items])

  const sentinelRef = useInfiniteScroll(
    fetchNextPage,
    hasNextPage && !isFetchingNextPage,
  )

  return (
    // VAR-01: ends above the phone tab bar when the phone shell is on (0 otherwise).
    <div className="fixed inset-0 top-16 sm:top-[72px] flex flex-col" style={{ bottom: 'var(--phone-tabbar, 0px)' }}>
      {/* Main content */}
      <div className="relative flex flex-1 overflow-hidden">
        {/* Map */}
        <div className="relative flex-1 md:flex-[3]">
          {/* Computer: the filters float on the map rather than taking a row
              above it (UX review 2026-10-25). */}
          <div className="absolute left-4 top-4 hidden md:block" style={{ zIndex: MAP_FILTERS_Z }}>
            <MapFilterBar filters={filters} setFilters={setFilters} count={visible.length} />
          </div>
          <AnimatePresence>
            {isLoading && (
              <motion.div
                key="loading-overlay"
                className="absolute inset-0 z-10 flex items-center justify-center bg-cream/80"
                initial={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
              >
                <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
              </motion.div>
            )}
          </AnimatePresence>
          {error && (
            <motion.div
              key="error-overlay"
              className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-cream/80"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.3 }}
            >
              <p className="px-6 text-center text-sm text-error-strong">
                {exploreLoadErrorMessage(typeof navigator === 'undefined' || navigator.onLine !== false)}
              </p>
              <button
                onClick={() => refetch()}
                className="min-h-11 rounded-full bg-primary px-5 font-sans text-sm font-bold uppercase tracking-[1px] text-white transition-colors hover:bg-primary-hover"
              >
                Reintentar
              </button>
            </motion.div>
          )}
          <Suspense fallback={<div className="h-full w-full bg-cream" />}>
          <ExploreMap
            items={filtered}
            selectedId={selectedId}
            hoveredId={hoveredId}
            onSelect={handleMarkerClick}
            onHover={handleMarkerHover}
            onBoundsChanged={handleBoundsChanged}
            initialCenter={initialCenter}
            showPreviewCard={isDesktop}
            isVenta={isVenta}
            onOpenSpot={openSpot}
            emphasizedId={isDesktop ? listHoverId : null}
            coveredBottom={!isDesktop && !listOpen && sheetHeight > 0 ? sheetHeight + 72 : 0}
          />
          </Suspense>

          {/* Mobile empty area toast */}
          {/* Not while loading failed: the error says why; "we're just
              starting" would be untrue (audit 2026-11-02). */}
          {!isLoading && !error && visible.length === 0 && !toastDismissed && (
            <div className="absolute bottom-36 left-4 right-4 z-10 flex items-center gap-3 rounded-xl bg-white/95 px-4 py-3 shadow-medium backdrop-blur-sm md:hidden">
              <MapPin className="h-4 w-4 shrink-0 text-text-tertiary" />
              <p className="flex-1 text-xs text-text-secondary">
                {getExploreEmptyMessage(total, filtered.length, peruWide)}
              </p>
              <button
                onClick={() => setToastDismissed(true)}
                aria-label="Cerrar aviso"
                className="-my-2 -mr-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-text-tertiary transition-colors hover:bg-black/5"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

        </div>

        {/* Desktop property cards panel */}
        <div
          ref={panelRef}
          className="hidden w-0 flex-[2] overflow-y-auto border-l border-border bg-cream p-4 md:block"
        >
          {/* The catalogue has outgrown load-everything, so the map is now
              genuinely showing a subset. Say so. A cap that stays quiet is the
              same bug this page just had — a partial map presented as the whole
              one. Cannot trigger at Piura's current size; the honest fix when
              it does is querying by map viewport. */}
          {hitPageCeiling && (
            <p className="mb-3 rounded-lg bg-accent/40 px-3 py-2 text-xs text-ink">
              Mostrando las propiedades más recientes. Usa los filtros o acerca
              el mapa para ver el resto.
            </p>
          )}
          {isLoading ? (
            <div className="grid grid-cols-2 gap-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <PropertyCardSkeleton key={i} />
              ))}
            </div>
          ) : error ? null : (
            <MapListView
              items={spotItems ?? visible}
              isVenta={isVenta}
              sessionSeed={sessionSeed}
              otherOperationCount={otherOperationCount}
              onSwitchOperation={switchOperation}
              highlightedId={hoveredId ?? selectedId}
              onCardHover={setListHoverId}
              layout="grid"
            />
          )}

          {/* Infinite scroll sentinel */}
          <div ref={sentinelRef} className="h-1" />

          {/* Loading indicator for next page */}
          {isFetchingNextPage && (
            <div className="flex justify-center py-6">
              <div className="h-6 w-6 animate-spin rounded-full border-4 border-primary border-t-transparent" />
            </div>
          )}

          {/* End of results */}
          {!hasNextPage && visible.length > 0 && !isLoading && (
            <p className="py-4 text-center text-xs text-text-tertiary">
              Has visto todas las propiedades
            </p>
          )}
        </div>
      </div>

      {/* Phone: the list of what the map shows, over the map (the map stays
          mounted, so VER MAPA returns to exactly the same view). */}
      {!isDesktop && listOpen && (
        <div className="fixed inset-x-0 bottom-0 top-16 sm:top-[72px] z-20 overflow-y-auto bg-cream px-4 pb-40 pt-4" style={{ bottom: 'var(--phone-tabbar, 0px)' }}>
          <MapListView
            items={spotItems ?? visible}
            isVenta={isVenta}
            sessionSeed={sessionSeed}
            otherOperationCount={otherOperationCount}
            onSwitchOperation={switchOperation}
          />
        </div>
      )}

      {/* Phone: one button, "VER LISTA · 9 en venta" / "VER MAPA", just above
          the Filtros button; it slides up above a listing's card when one
          opens (ADR-031 item 5). */}
      {!isDesktop && !isLoading && (
        <div
          data-consent-avoid
          className="fixed left-1/2 z-40 -translate-x-1/2 transition-[bottom] duration-[250ms] ease-out md:hidden"
          // Above the card when one is open (its height includes the safe
          // area); otherwise above the browser's bar and the home line.
          // VAR-01: and above the phone tab bar when there is one (--phone-tabbar is 0 otherwise).
          style={{ bottom: !listOpen && sheetHeight > 0 ? `calc(${sheetHeight + 12}px + var(--phone-tabbar, 0px))` : 'max(calc(24px + env(safe-area-inset-bottom, 0px)), calc(var(--phone-tabbar, 0px) + 28px))' }}
        >
          {/* One bar: the list and the filters side by side (UX review
              2026-10-25; they were two stacked buttons). */}
          <PhoneMapBar
            mode={listOpen ? 'list' : 'map'}
            count={visible.length}
            isVenta={isVenta}
            activeFilters={activeFilterCount(filters)}
            onToggleList={() => {
              handleDismiss()
              setSpotItems(null)
              setListOpen((open) => !open)
            }}
            onOpenFilters={() => setDrawerOpen(true)}
          />
        </div>
      )}

      {/* Mobile bottom sheet */}
      {!isDesktop && (
        <MobileListingSheet item={selectedItem} onClose={handleDismiss} onHeightChange={setSheetHeight} />
      )}

      {/* Mobile drawer */}
      {drawerOpen && (
        <>
          <div
            className="fixed inset-0 z-40 bg-black/50 md:hidden"
            onClick={() => setDrawerOpen(false)}
          />
          <div className="fixed inset-x-0 bottom-0 z-50 max-h-[70vh] overflow-y-auto rounded-t-2xl bg-cream p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] shadow-large md:hidden">
            <div className="mb-4 flex items-center justify-between gap-2">
              <h2 className="font-serif text-[22px] font-normal text-text-primary">Filtros</h2>
              {activeFilterCount(filters) > 0 && (
                <button
                  type="button"
                  onClick={() => setFilters(clearedFilters)}
                  className="ml-auto min-h-11 px-2 text-sm font-medium text-secondary underline-offset-2 hover:underline"
                >
                  Limpiar
                </button>
              )}
              <button
                onClick={() => setDrawerOpen(false)}
                aria-label="Cerrar filtros"
                className="flex h-11 w-11 items-center justify-center rounded-full bg-background-secondary"
              >
                <X className="h-4 w-4 text-text-secondary" />
              </button>
            </div>
            <ExploreFilters
              filters={filters}
              setFilters={setFilters}
              resultCount={visible.length}
              total={total}
              layout="vertical"
              showCount={false}
            />
            {/* One button to finish, with what the filters leave (it was a
                line of text with nothing to tap). */}
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              className="mt-6 w-full rounded-full bg-primary py-3 font-sans text-sm font-bold uppercase tracking-[1px] text-white hover:bg-primary-hover"
            >
              {filtersDoneLabel(visible.length, isVenta)}
            </button>
          </div>
        </>
      )}
    </div>
  )
}
