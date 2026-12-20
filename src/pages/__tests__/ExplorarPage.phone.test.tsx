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
vi.mock('@/components/explore/ExploreMap', () => ({
  default: function MockMap(p: { onBoundsChanged: (b: object) => void; onSelect: (id: string) => void; locate: () => Promise<unknown>; cameraRef: { current: unknown } }) {
    const { onBoundsChanged, cameraRef } = p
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
vi.mock('@/components/layout/Footer', () => ({ ExplorarFooter: () => null }))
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
