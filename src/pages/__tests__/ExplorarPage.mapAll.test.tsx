// @vitest-environment jsdom
// MAP-ALL-w (ADR-100; concept A1 w-home, L1 m-w-home): with
// `webMapAllDefault` on, Explorar opens on every listing — no chip on, both
// kinds of pins, the title counting both («N propiedades en esta zona») — and
// tapping the chosen chip again shows everything. One query for both kinds,
// so the chips never refetch. Off, Explorar is exactly as before.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, within, act } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { useEffect } from 'react'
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
const askedPages: unknown[] = []
let empty = false
vi.mock('@/hooks/useExploreListings', () => ({
  useExploreListings: (op: unknown, opts?: { enabled?: boolean; maxPages?: number }) => {
    if (opts?.enabled !== false) {
      asked.push(op ?? null)
      askedPages.push(opts?.maxPages)
    }
    const all = empty ? data.filter((i) => i.listing.operationType === 'alquiler') : data
    const items = op ? all.filter((i) => i.listing.operationType === op) : all
    return { data: items, isLoading: false, error: null, fetchNextPage: () => {}, hasNextPage: false, isFetchingNextPage: false, hitPageCeiling: false, refetch: () => {} }
  },
}))
vi.mock('@/hooks/useFilterAnalytics', () => ({ useFilterAnalytics: () => {} }))
vi.mock('@/hooks/useMapSearchReport', () => ({ useMapSearchReport: () => {} }))
vi.mock('@/app/features/sharedHouses/useSharedHouses', () => ({ useSharedHouseMap: () => new Map(), useOneHouseOnePin: (i: unknown) => i }))
let pins: string[] = []
vi.mock('@/components/explore/ExploreMap', () => ({
  default: function MockMap(p: { items: ListingWithProperty[]; onBoundsChanged: (b: object) => void; onOpenSpot: (g: ListingWithProperty[]) => void }) {
    pins = p.items.map((i) => i.listing.id)
    const { onBoundsChanged } = p
    // The map settles once, around Piura.
    useEffect(() => onBoundsChanged({ south: -6, north: -4, west: -81, east: -80 }), []) // eslint-disable-line react-hooks/exhaustive-deps
    return <button type="button" data-testid="map" onClick={() => p.onOpenSpot(p.items.slice(0, 1))}>spot</button>
  },
}))
vi.mock('@/hooks/useMediaQuery', () => ({ useIsDesktop: () => desktop, useMediaQuery: () => desktop }))
vi.mock('@/lib/map/exchangeRates', () => ({ penPerUsdForThisVisit: async () => 3.7, penPerUsdRightNow: () => 3.7, DEFAULT_PEN_PER_USD: 3.7 }))
vi.mock('@/hooks/useInfiniteScroll', () => ({ useInfiniteScroll: () => () => {} }))
vi.mock('@/components/layout/Footer', () => ({ ExplorarFooter: () => null }))

const { default: ExplorarPage } = await import('../ExplorarPage')
const show = async (state?: object) => {
  render(<MemoryRouter initialEntries={[{ pathname: '/explorar', state }]}><ExplorarPage /></MemoryRouter>)
  await act(async () => {}) // the lazy map
}
const pressed = (name: string) => screen.getAllByRole('button', { name }).find((b) => b.hasAttribute('aria-pressed'))!.getAttribute('aria-pressed')
const plazo = (name: string) => fireEvent.click(within(screen.getByRole('group', { name: 'Plazo' })).getByRole('button', { name }))
const chipFor = (name: string) => screen.getAllByRole('button', { name }).find((b) => b.hasAttribute('aria-pressed'))!

beforeEach(() => {
  mapAllOn = true
  desktop = true
  asked.length = 0
  askedPages.length = 0
  empty = false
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
  it('both kinds get the room each had alone: 20 pages', async () => {
    await show()
    expect(askedPages.every((p) => p === 20)).toBe(true)
  })
  it('after publishing a rental, it opens on Alquilar (PUB-08)', async () => {
    await show({ focusLat: -5.19, focusLng: -80.63, focusOperation: 'alquiler' })
    expect(pressed('Alquilar')).toBe('true')
    expect(pins).toEqual(['a1'])
  })
  it('nothing for sale here: Comprar offers the rentals in view, counted from the one load', async () => {
    empty = true
    await show()
    fireEvent.click(chipFor('Comprar'))
    expect(screen.getByText('O mira la 1 en alquiler que sí hay aquí.')).toBeTruthy()
    fireEvent.click(screen.getByText('O mira la 1 en alquiler que sí hay aquí.'))
    expect(pressed('Alquilar')).toBe('true')
    expect(asked.every((op) => op === null)).toBe(true)
  })
  it('the filters leave nothing while both kinds show: «Aquí no hay propiedades», no offer', async () => {
    await show()
    fireEvent.click(screen.getByRole('button', { name: 'Filtros' }))
    fireEvent.click(screen.getByRole('button', { name: 'Terreno' }))
    fireEvent.click(screen.getByRole('button', { name: 'Ninguna propiedad aquí' }))
    expect(screen.getByRole('heading', { name: 'Aquí no hay propiedades' })).toBeTruthy()
    expect(screen.queryByText(/O mira/)).toBeNull()
  })
  it('a spot list does not outlive an operation chosen in Filtros', async () => {
    await show()
    fireEvent.click(screen.getByTestId('map'))
    expect(within(screen.getByTestId('map-list-header')).getByText('en este punto')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Filtros' }))
    fireEvent.click(within(screen.getByRole('group', { name: 'Operación' })).getByRole('button', { name: 'Alquilar' }))
    fireEvent.click(screen.getByRole('button', { name: 'Ver 1 propiedad' }))
    expect(within(screen.getByTestId('map-list-header')).getByText('en esta zona')).toBeTruthy()
  })
  it('the phone: VER LISTA counts both', async () => {
    desktop = false
    await show()
    expect(screen.getByRole('button', { name: /Ver lista · 3/ })).toBeTruthy()
  })
  // FIX-O-w (batch O): Precio follows the kind; the chips and the window agree.
  it('«Todas»: the Precio chip opens the window on the hint, nothing filtered by price', async () => {
    await show()
    fireEvent.click(screen.getByRole('button', { name: 'Precio' }))
    expect(screen.getByText('Elige Comprar o Alquilar para filtrar por precio.')).toBeTruthy()
    expect(screen.queryByLabelText('Desde')).toBeNull()
  })
  it('Alquilar in soles filters rentals; the Comprar chip then clears that price', async () => {
    await show()
    fireEvent.click(chipFor('Alquilar'))
    fireEvent.click(screen.getByRole('button', { name: 'Filtros' }))
    plazo('Largo plazo')
    expect(screen.getByRole('heading', { name: 'Precio al mes' })).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Hasta'), { target: { value: '1500' } })
    fireEvent.click(screen.getByRole('button', { name: 'Ninguna propiedad aquí' }))
    expect(pins).toEqual([])
    expect(screen.getByRole('button', { name: 'Hasta S/ 1,500' })).toBeTruthy()
    fireEvent.click(chipFor('Comprar'))
    expect(pins.sort()).toEqual(['v1', 'v2'])
    expect(screen.getByRole('button', { name: 'Precio' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Filtros' }))
    expect(screen.getAllByText('US$')).toHaveLength(2)
    expect((screen.getByLabelText('Hasta') as HTMLInputElement).value).toBe('')
  })
  it('a dollar price, then the chosen chip tapped again: «Todas», price gone, every pin', async () => {
    await show()
    fireEvent.click(chipFor('Comprar'))
    fireEvent.click(screen.getByRole('button', { name: 'Filtros' }))
    fireEvent.change(screen.getByLabelText('Desde'), { target: { value: '1000000' } })
    fireEvent.click(screen.getByRole('button', { name: 'Ninguna propiedad aquí' }))
    expect(pins).toEqual([])
    fireEvent.click(chipFor('Comprar'))
    expect(pins.sort()).toEqual(['a1', 'v1', 'v2'])
    expect(screen.getByRole('button', { name: 'Precio' })).toBeTruthy()
  })
  it('a soles price, then Alquilar tapped again: every pin, «Precio» with no value, empty boxes later', async () => {
    await show()
    fireEvent.click(chipFor('Alquilar'))
    fireEvent.click(screen.getByRole('button', { name: 'Filtros' }))
    plazo('Largo plazo')
    fireEvent.change(screen.getByLabelText('Hasta'), { target: { value: '1500' } })
    fireEvent.click(screen.getByRole('button', { name: 'Ninguna propiedad aquí' }))
    fireEvent.click(chipFor('Alquilar'))
    expect(pins.sort()).toEqual(['a1', 'v1', 'v2'])
    expect(screen.getByRole('button', { name: 'Precio' })).toBeTruthy()
    fireEvent.click(chipFor('Alquilar'))
    fireEvent.click(screen.getByRole('button', { name: 'Filtros' }))
    plazo('Largo plazo')
    expect((screen.getByLabelText('Hasta') as HTMLInputElement).value).toBe('')
  })
  it('arriving on Alquilar (PUB-08): Plazo «Todos» asks for a plazo; Largo plazo is soles a month', async () => {
    await show({ focusLat: -5.19, focusLng: -80.63, focusOperation: 'alquiler' })
    fireEvent.click(screen.getByRole('button', { name: 'Filtros' }))
    expect(screen.getByText('Elige un plazo para filtrar por precio.')).toBeTruthy()
    expect(screen.queryByLabelText('Desde')).toBeNull()
    plazo('Largo plazo')
    expect(screen.getByRole('heading', { name: 'Precio al mes' })).toBeTruthy()
    expect(screen.getAllByText('S/.')).toHaveLength(2)
  })
  // FIX-P-w (batch P: A3–A5, L10–L12): the price follows the Plazo; the chips and the window agree.
  it('Corto plazo: a nightly range keeps the short stays it fits, the chip says it, and Largo plazo clears it', async () => {
    data.push(
      mapListing({ id: 'n1', operation: 'alquiler', rental: 'shortTerm', type: 'hospedaje', currency: 'PEN', amount: 150 }),
      mapListing({ id: 'n2', operation: 'alquiler', rental: 'shortTerm', type: 'casa', currency: 'PEN', amount: 450 }),
    )
    try {
      await show()
      fireEvent.click(chipFor('Alquilar'))
      expect(pins.sort()).toEqual(['a1', 'n1', 'n2'])
      fireEvent.click(screen.getByRole('button', { name: 'Filtros' }))
      plazo('Corto plazo')
      expect(screen.getByRole('heading', { name: 'Precio por noche' })).toBeTruthy()
      fireEvent.change(screen.getByLabelText('Desde'), { target: { value: '80' } })
      fireEvent.change(screen.getByLabelText('Hasta'), { target: { value: '300' } })
      fireEvent.click(screen.getByRole('button', { name: 'Ver 1 propiedad' }))
      expect(pins).toEqual(['n1'])
      expect(screen.getByRole('button', { name: 'S/ 80 – 300' })).toBeTruthy()
      // The window opens again on what the chips say.
      fireEvent.click(screen.getByRole('button', { name: 'S/ 80 – 300' }))
      expect(screen.getByRole('heading', { name: 'Precio por noche' })).toBeTruthy()
      expect((screen.getByLabelText('Hasta') as HTMLInputElement).value).toBe('300')
      plazo('Largo plazo')
      expect((screen.getByLabelText('Hasta') as HTMLInputElement).value).toBe('')
      fireEvent.click(screen.getByRole('button', { name: 'Ver 1 propiedad' }))
      expect(pins).toEqual(['a1'])
      expect(screen.getByRole('button', { name: 'Precio' })).toBeTruthy()
    } finally {
      data.splice(3)
    }
  })
  it('Largo plazo with a price, then Plazo «Todos»: the hint, no price applied, the chip says «Precio»', async () => {
    await show()
    fireEvent.click(chipFor('Alquilar'))
    fireEvent.click(screen.getByRole('button', { name: 'Filtros' }))
    plazo('Largo plazo')
    fireEvent.change(screen.getByLabelText('Hasta'), { target: { value: '1500' } })
    plazo('Todos')
    expect(screen.getByText('Elige un plazo para filtrar por precio.')).toBeTruthy()
    expect(screen.queryByLabelText('Hasta')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Ver 1 propiedad' }))
    expect(pins).toEqual(['a1'])
    expect(screen.getByRole('button', { name: 'Precio' })).toBeTruthy()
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
