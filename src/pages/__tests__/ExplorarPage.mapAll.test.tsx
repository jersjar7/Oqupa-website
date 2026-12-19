// @vitest-environment jsdom
// MAP-ALL-w (ADR-100; concept A1 w-home, L1 m-w-home): with
// `webMapAllDefault` on, Explorar opens on every listing — no chip on, both
// kinds of pins, the title counting both («N propiedades en esta zona») — and
// tapping the chosen chip again shows everything. One query for both kinds,
// so the chips never refetch. Off, Explorar is exactly as before.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, within, act } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { mapListing } from '@/lib/map/__tests__/mapListingFixture'
import type { ListingWithProperty } from '@/types/explore'

let mapAllOn = true
let desktop = true
vi.mock('@/lib/capabilitySwitches', () => ({
  useCapabilitySwitch: (name: string) => (name === 'webMapAllDefault' ? mapAllOn : false),
  useCapabilitySwitchState: () => false,
}))
vi.mock('@/lib/firebase', () => ({ db: {}, functions: {}, auth: { currentUser: null } }))
vi.mock('@/services/firestoreService', () => ({ firestoreService: { recordMapSearch: async () => {} } }))
const data: ListingWithProperty[] = [
  mapListing({ id: 'v1', operation: 'venta', type: 'casa' }),
  mapListing({ id: 'v2', operation: 'venta', type: 'departamento' }),
  mapListing({ id: 'a1', operation: 'alquiler', rental: 'longTerm', currency: 'PEN', amount: 1800 }),
]
const asked: unknown[] = []
vi.mock('@/hooks/useExploreListings', () => ({
  useExploreListings: (op: unknown, opts?: { enabled?: boolean }) => {
    if (opts?.enabled !== false) asked.push(op ?? null)
    const items = op ? data.filter((i) => i.listing.operationType === op) : data
    return { data: items, isLoading: false, error: null, fetchNextPage: () => {}, hasNextPage: false, isFetchingNextPage: false, hitPageCeiling: false, refetch: () => {} }
  },
}))
vi.mock('@/hooks/useFilterAnalytics', () => ({ useFilterAnalytics: () => {} }))
vi.mock('@/hooks/useMapSearchReport', () => ({ useMapSearchReport: () => {} }))
vi.mock('@/app/features/sharedHouses/useSharedHouses', () => ({ useSharedHouseMap: () => new Map(), useOneHouseOnePin: (i: unknown) => i }))
let pins: string[] = []
vi.mock('@/components/explore/ExploreMap', () => ({
  default: (p: { items: ListingWithProperty[] }) => {
    pins = p.items.map((i) => i.listing.id)
    return <div data-testid="map" />
  },
}))
vi.mock('@/hooks/useMediaQuery', () => ({ useIsDesktop: () => desktop, useMediaQuery: () => desktop }))
vi.mock('@/lib/map/exchangeRates', () => ({ penPerUsdForThisVisit: async () => 3.7, penPerUsdRightNow: () => 3.7, DEFAULT_PEN_PER_USD: 3.7 }))
vi.mock('@/hooks/useInfiniteScroll', () => ({ useInfiniteScroll: () => () => {} }))
vi.mock('@/components/layout/Footer', () => ({ ExplorarFooter: () => null }))

const { default: ExplorarPage } = await import('../ExplorarPage')
const show = async () => {
  render(<MemoryRouter><ExplorarPage /></MemoryRouter>)
  await act(async () => {}) // the lazy map
}
const pressed = (name: string) => screen.getAllByRole('button', { name }).find((b) => b.hasAttribute('aria-pressed'))!.getAttribute('aria-pressed')
const chipFor = (name: string) => screen.getAllByRole('button', { name }).find((b) => b.hasAttribute('aria-pressed'))!

beforeEach(() => {
  mapAllOn = true
  desktop = true
  asked.length = 0
  pins = []
})

describe('Explorar opens on every listing (webMapAllDefault)', () => {
  it('no chip on, both kinds of pins, one query for both, the title counts both', async () => {
    await show()
    expect(pressed('Comprar')).toBe('false')
    expect(pressed('Alquilar')).toBe('false')
    expect(asked.every((op) => op === null)).toBe(true)
    expect(pins.sort()).toEqual(['a1', 'v1', 'v2'])
    const header = within(screen.getByTestId('map-list-header'))
    expect(header.getByText('3 propiedades')).toBeTruthy()
    expect(header.getByText('en esta zona')).toBeTruthy()
  })
  it('Comprar shows only sales; tapping it again shows everything; never a second query', async () => {
    await show()
    fireEvent.click(chipFor('Comprar'))
    expect(pressed('Comprar')).toBe('true')
    expect(pins.sort()).toEqual(['v1', 'v2'])
    expect(within(screen.getByTestId('map-list-header')).getByText('2 propiedades')).toBeTruthy()
    fireEvent.click(chipFor('Alquilar'))
    expect(pressed('Alquilar')).toBe('true')
    expect(pressed('Comprar')).toBe('false')
    expect(pins).toEqual(['a1'])
    fireEvent.click(chipFor('Alquilar'))
    expect(pressed('Alquilar')).toBe('false')
    expect(pins.sort()).toEqual(['a1', 'v1', 'v2'])
    expect(asked.every((op) => op === null)).toBe(true)
  })
  it('the chips and the Filtros window agree both ways', async () => {
    await show()
    fireEvent.click(chipFor('Comprar'))
    fireEvent.click(screen.getByRole('button', { name: 'Filtros' }))
    const op = within(screen.getByRole('group', { name: 'Operación' }))
    expect(op.getByRole('button', { name: 'Comprar' }).getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(op.getByRole('button', { name: 'Todas' }))
    fireEvent.click(screen.getByRole('button', { name: 'Ver 3 propiedades' }))
    expect(pressed('Comprar')).toBe('false')
    expect(pressed('Alquilar')).toBe('false')
    expect(pins.sort()).toEqual(['a1', 'v1', 'v2'])
  })
  it('the phone: VER LISTA counts both', async () => {
    desktop = false
    await show()
    expect(screen.getByRole('button', { name: /Ver lista · 3/ })).toBeTruthy()
  })
  it('off: opens on Comprar, the old title, and the chip stays on when tapped again', async () => {
    mapAllOn = false
    await show()
    expect(pressed('Comprar')).toBe('true')
    expect(asked).toContain('venta')
    expect(within(screen.getByTestId('map-list-header')).getByText('en esta zona del mapa')).toBeTruthy()
    fireEvent.click(chipFor('Comprar'))
    expect(pressed('Comprar')).toBe('true')
    fireEvent.click(screen.getByRole('button', { name: 'Filtros' }))
    expect(screen.queryByRole('group', { name: 'Operación' })).toBeNull()
  })
})
