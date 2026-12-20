// @vitest-environment jsdom
// VAR-16 (concept m-w-home, m-w-search): on a phone, with `phoneDirectory` on, Explorar's
// search box opens the Buscar page; arriving from a chosen zone moves the map there.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, act } from '@testing-library/react'
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom'
import { useEffect } from 'react'
import { mapListing } from '@/lib/map/__tests__/mapListingFixture'
import type { ListingWithProperty } from '@/types/explore'

let phoneOn = true
let buscarOn = true
let loading = false
vi.mock('@/app/features/phoneDirectory/phoneDirectory', async (orig) => ({ ...(await orig<object>()), usePhoneDirectory: () => buscarOn }))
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
function Probe() { return <div data-testid="at">{useLocation().pathname}</div> }
const show = async (state?: object) => {
  render(
    <MemoryRouter initialEntries={[{ pathname: '/explorar', state }]}>
      <Routes><Route path="/explorar" element={<ExplorarPage />} /><Route path="/buscar" element={<Probe />} /></Routes>
    </MemoryRouter>,
  )
  await act(async () => {})
}

beforeEach(() => { phoneOn = true; buscarOn = true; loading = false; fitBounds.mockClear() })

describe('Explorar at phone width, with Buscar its own page (phoneDirectory)', () => {
  it('the search box is a link to Buscar, not a box on the map', async () => {
    await show()
    fireEvent.click(screen.getByRole('link', { name: /Zona, inmobiliaria o asesor/ }))
    expect(screen.getByTestId('at').textContent).toBe('/buscar')
  })
  it('switch off: the search box stays on the map', async () => {
    buscarOn = false
    await show()
    expect(screen.queryByRole('link', { name: /Zona, inmobiliaria o asesor/ })).toBeNull()
    expect(screen.getByRole('combobox')).toBeTruthy()
  })
  it('arriving from a chosen zone fits the map to its box, once the map is ready', async () => {
    await show({ focusBox: { south: 1, west: 2, north: 3, east: 4 } })
    expect(fitBounds).toHaveBeenCalledTimes(1)
    expect(fitBounds).toHaveBeenCalledWith({ south: 1, west: 2, north: 3, east: 4 })
  })
  it('arriving with no zone leaves the map alone', async () => {
    await show()
    expect(fitBounds).not.toHaveBeenCalled()
  })
})
