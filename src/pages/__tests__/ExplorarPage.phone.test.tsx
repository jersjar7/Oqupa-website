// @vitest-environment jsdom
// VAR-02 (concept m-w-map-loading, m-w-list-ios, m-w-pinsel, m-w-filters,
// m-w-locask, m-w-empty): Explorar at phone width, behind `phoneExplorar`.
// Off, the phone map is exactly what DISC-02 built.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, within, act } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { useEffect } from 'react'
import { mapListing } from '@/lib/map/__tests__/mapListingFixture'
import type { ListingWithProperty } from '@/types/explore'

let phoneOn = true
let loading = false
vi.mock('@/lib/capabilitySwitches', () => ({
  useCapabilitySwitch: (name: string) => (name === 'phoneExplorar' ? phoneOn : false),
  useCapabilitySwitchState: () => false,
}))
vi.mock('@/lib/firebase', () => ({ db: {}, functions: {}, auth: { currentUser: null } }))
vi.mock('@/services/firestoreService', () => ({ firestoreService: { recordMapSearch: async () => {} } }))
const data: ListingWithProperty[] = [mapListing({ id: 'v1', operation: 'venta', type: 'casa' })]
vi.mock('@/hooks/useExploreListings', () => ({
  useExploreListings: (op: unknown) => ({
    data: loading ? [] : (op ? data.filter((i) => i.listing.operationType === op) : data),
    isLoading: loading, error: null, fetchNextPage: () => {}, hasNextPage: false, isFetchingNextPage: false, hitPageCeiling: false, refetch: () => {},
  }),
}))
vi.mock('@/hooks/useFilterAnalytics', () => ({ useFilterAnalytics: () => {} }))
vi.mock('@/hooks/useMapSearchReport', () => ({ useMapSearchReport: () => {} }))
vi.mock('@/app/features/sharedHouses/useSharedHouses', () => ({ useSharedHouseMap: () => new Map(), useOneHouseOnePin: (i: unknown) => i }))
vi.mock('@/components/lists/SaveButton', () => ({ default: () => <button type="button" aria-label="Guardar" /> }))
const fitBounds = vi.fn()
const boundsOut = vi.hoisted(() => ({ fn: null as null | ((b: object) => void) }))
vi.mock('@/components/explore/ExploreMap', () => ({
  default: function MockMap(p: { onBoundsChanged: (b: object) => void; onSelect: (id: string) => void; locate: () => Promise<unknown>; cameraRef: { current: unknown } }) {
    const { onBoundsChanged, cameraRef } = p
    boundsOut.fn = onBoundsChanged
    useEffect(() => {
      onBoundsChanged({ south: -6, north: -4, west: -81, east: -80 })
      cameraRef.current = { fitBounds, flyTo: () => {} }
    }, []) // eslint-disable-line react-hooks/exhaustive-deps
    return (
      <>
        <button type="button" data-testid="pin" onClick={() => p.onSelect('v1')}>pin</button>
        <button type="button" data-testid="locate" onClick={() => void p.locate()}>locate</button>
      </>
    )
  },
}))
vi.mock('@/hooks/useMediaQuery', () => ({ useIsDesktop: () => false, useMediaQuery: () => false }))
vi.mock('@/lib/map/exchangeRates', () => ({ penPerUsdForThisVisit: async () => 3.7, penPerUsdRightNow: () => 3.7, DEFAULT_PEN_PER_USD: 3.7 }))
vi.mock('@/hooks/useInfiniteScroll', () => ({ useInfiniteScroll: () => () => {} }))
vi.mock('@/components/layout/Footer', () => ({ ExplorarFooter: ({ className }: { className?: string }) => <div data-testid="xf" className={className} /> }))
vi.mock('@/hooks/useListingCounts', () => ({ useCountShownWhenVisible: () => () => {}, useCountSeenWhileOpen: () => {} }))

const { default: ExplorarPage } = await import('../ExplorarPage')
const show = async () => {
  render(<MemoryRouter initialEntries={['/explorar']}><ExplorarPage /></MemoryRouter>)
  await act(async () => {})
}
const filterToNothing = async () => {
  fireEvent.click(screen.getByRole('button', { name: 'Filtros' }))
  fireEvent.click(screen.getByRole('button', { name: 'Terreno' }))
  fireEvent.click(screen.getByRole('button', { name: 'Ninguna propiedad aquí' }))
}

beforeEach(() => {
  phoneOn = true
  loading = false
  fitBounds.mockClear()
})

describe('Explorar at phone width (phoneExplorar)', () => {
  it('loading: the grid and «Cargando el mapa…», with the real search and chips already there', async () => {
    loading = true
    await show()
    expect(screen.getByTestId('phone-map-loading').textContent).toContain('Cargando el mapa…')
    expect(screen.getByRole('button', { name: 'Comprar' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Ver lista/ })).toBeNull()
  })
  it('switch off: the old spinner, not the drawn loading', async () => {
    phoneOn = false
    loading = true
    await show()
    expect(screen.queryByTestId('phone-map-loading')).toBeNull()
  })
  it('filters that leave nothing: the card with the filters in one line', async () => {
    await show()
    await filterToNothing()
    const card = screen.getByTestId('empty-filters-card')
    expect(within(card).getByRole('heading', { name: 'No hay propiedades con estos filtros aquí' })).toBeTruthy()
    expect(within(card).getByText('Terreno')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Ver lista/ })).toBeNull()
  })
  it('QUITAR FILTROS brings the map back', async () => {
    await show()
    await filterToNothing()
    fireEvent.click(screen.getByRole('button', { name: 'Quitar filtros' }))
    expect(screen.queryByTestId('empty-filters-card')).toBeNull()
    expect(screen.getByRole('button', { name: /Ver lista · 1/ })).toBeTruthy()
  })
  it('AMPLIAR LA ZONA zooms the map out around where it is', async () => {
    await show()
    await filterToNothing()
    fireEvent.click(screen.getByRole('button', { name: 'Ampliar la zona' }))
    expect(fitBounds).toHaveBeenCalledWith({ south: -7, north: -3, west: -81.5, east: -79.5 })
  })
  it('the open list with filters that leave nothing: the same drawn card, not «Aquí no hay propiedades»', async () => {
    await show()
    fireEvent.click(screen.getByRole('button', { name: /Ver lista · 1/ }))
    await filterToNothing()
    expect(screen.queryByText(/Aquí no hay propiedades/)).toBeNull()
    const card = screen.getByTestId('empty-filters-list')
    expect(within(card).getByRole('heading', { name: 'No hay propiedades con estos filtros aquí' })).toBeTruthy()
    expect(within(card).getByRole('button', { name: 'Quitar filtros' })).toBeTruthy()
    fireEvent.click(within(card).getByRole('button', { name: 'Ampliar la zona' }))
    expect(fitBounds).toHaveBeenCalled()
  })
  it('the open list with no filters and nothing here: «Sin resultados aquí»', async () => {
    await show()
    fireEvent.click(screen.getByRole('button', { name: /Ver lista · 1/ }))
    // Drag the map to a place with no listings: the mock reports new bounds.
    await act(async () => { boundsOut.fn?.({ south: 10, north: 11, west: 10, east: 11 }) })
    expect(screen.queryByText(/Aquí no hay propiedades/)).toBeNull()
    expect(screen.getByRole('heading', { name: 'Sin resultados aquí' })).toBeTruthy()
    expect(screen.queryByTestId('empty-filters-list')).toBeNull()
  })
  it('the list header cannot run under the sort button: the count wraps instead', async () => {
    await show()
    fireEvent.click(screen.getByRole('button', { name: /Ver lista · 1/ }))
    const header = screen.getByTestId('map-list-header')
    expect(header.querySelector('p')!.className).toContain('flex-wrap')
    expect(within(header).getByRole('button').className).toContain('shrink-0')
  })
  it('the list footer has the page side padding, not flush at the screen edge', async () => {
    await show()
    fireEvent.click(screen.getByRole('button', { name: /Ver lista · 1/ }))
    expect(screen.getByTestId('xf').className).toContain('px-3')
  })
  it('a zone with no properties and no filters: «No hay propiedades aquí», one button (W-L135)', async () => {
    await show()
    await act(async () => { boundsOut.fn?.({ south: 10, north: 11, west: 10, east: 11 }) })
    const card = screen.getByTestId('empty-zone-card')
    expect(within(card).getByRole('heading', { name: 'No hay propiedades aquí' })).toBeTruthy()
    expect(within(card).getByText('Prueba en una zona más grande.')).toBeTruthy()
    expect(within(card).queryByRole('button', { name: 'Quitar filtros' })).toBeNull()
    fireEvent.click(within(card).getByRole('button', { name: 'Ampliar la zona' }))
    expect(fitBounds).toHaveBeenCalledWith({ south: 9.5, north: 11.5, west: 9.5, east: 11.5 })
    expect(screen.queryByTestId('empty-filters-card')).toBeNull()
  })
  it('off: no empty card on the map', async () => {
    phoneOn = false
    await show()
    await filterToNothing()
    expect(screen.queryByTestId('empty-filters-card')).toBeNull()
  })
  it('the location sheet: our words first over a dark layer; «Ahora no» never asks', async () => {
    await show()
    fireEvent.click(screen.getByTestId('locate'))
    expect(await screen.findByText('Tu ubicación exacta te pertenece')).toBeTruthy()
    expect(screen.getByTestId('sheet-scrim')).toBeTruthy()
    expect(screen.getByTestId('sheet-handle')).toBeTruthy()
    const asked = vi.fn()
    Object.defineProperty(navigator, 'geolocation', { value: { getCurrentPosition: asked }, configurable: true })
    fireEvent.click(screen.getByRole('button', { name: 'Ahora no' }))
    expect(asked).not.toHaveBeenCalled()
    expect(screen.queryByText('Tu ubicación exacta te pertenece')).toBeNull()
  })
  it('Filtros is a sheet over a dark layer', async () => {
    await show()
    fireEvent.click(screen.getByRole('button', { name: 'Filtros' }))
    expect(screen.getByTestId('sheet-scrim')).toBeTruthy()
  })
  it('the list: «Recientes» and one card', async () => {
    await show()
    fireEvent.click(screen.getByRole('button', { name: /Ver lista/ }))
    expect(screen.getByRole('button', { name: /Ordenar: Más recientes/ }).textContent).toContain('Recientes')
    expect(screen.getByRole('button', { name: /Ver mapa/ })).toBeTruthy()
  })
  it('a chosen pin: the drawn card with the X above it', async () => {
    await show()
    fireEvent.click(screen.getByTestId('pin'))
    expect(screen.getByTestId('phone-pin-card')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar' }))
    await act(async () => { await new Promise((r) => setTimeout(r, 400)) })
    expect(screen.queryByTestId('phone-pin-card')).toBeNull()
  })
})
