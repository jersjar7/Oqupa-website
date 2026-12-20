// @vitest-environment jsdom
// NEG-07 — Analítica → Propiedad, Comparar and Mercado (boards w-an-props,
// w-an-listing, w-an-similar, w-an-price, w-an-new, w-an-compare, w-an-market).
// The gate: Comparar shows the same opens per 100 showings as each property's
// page; Mercado leaves districts under 5 homes uncoloured with "—"; Informe
// para el dueño is reachable from the listing's analytics; one listing's
// numbers are PUB-10's.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import type { Block, ListingAnalytics, Market, OwnerAnalytics, OwnerListing } from '../types'

vi.mock('recharts', async (orig) => {
  const actual = await orig<typeof import('recharts')>()
  return { ...actual, ResponsiveContainer: ({ children }: { children: React.ReactNode }) => <div style={{ width: 400, height: 200 }}>{children}</div> }
})
vi.mock('@/stores/authStore', () => ({ useAuthStore: () => ({ user: { id: 'owner-1' } }) }))
vi.mock('@/app/components/shell/pageMetaContext', () => ({ useSetPageMeta: () => undefined }))
const caps = vi.hoisted(() => ({ ownerReports: true }))
vi.mock('@/lib/capabilitySwitches', () => ({ useCapabilitySwitch: (name: string) => name === 'ownerReports' && caps.ownerReports }))
vi.mock('../components/DistrictMap', () => ({
  RAMPS: { green: ['map-1', 'map-2', 'map-3', 'map-4', 'map-5'], heat: ['accent', 'boost', 'primary', 'primary-hover'] },
  default: ({ shaded }: { shaded: Record<string, number> }) => <div data-testid="big-map" data-shaded={JSON.stringify(shaded)} />,
}))

const hooks = vi.hoisted(() => ({ owner: { status: 'loading' } as unknown, records: {} as Record<string, unknown> }))
vi.mock('../useOwnerAnalytics', () => ({
  useOwnerAnalytics: () => hooks.owner,
  useListingAnalytics: (id: string | null) => {
    const data = id ? hooks.records[id] ?? null : null
    return { data, loading: false, missing: !data }
  },
}))

import AnalyticsPage from '../pages/AnalyticsPage'

const block = (over: Partial<Block> = {}): Block => ({
  from: '2026-11-07', to: '2026-12-06',
  totals: { shown: 690, seen: 52, contacts: 4, saved: 9, whatsapp: 4 },
  previous: null,
  heat: { status: 'ok', n: 52, cells: Array.from({ length: 84 }, (_, k) => k % 3), best: { day: 1, slot: 9 } },
  sources: { status: 'ok', kind: 'via', n: 52, parts: { direct: 52 } },
  places: { status: 'too-few', n: 2, min: 3 },
  marks: { status: 'ok', list: [{ day: '2026-11-17', kind: 'price-down', listingId: 'L1' }], pricesSince: '2026-10-01', photosSince: '2026-10-01' },
  ...over,
})

const totals = (shown: number, seen: number, saved?: number, whatsapp?: number | null) => ({ shown, seen, contacts: 0, ...(saved === undefined ? {} : { saved, whatsapp }) })
function listing(id: string, over: Partial<OwnerListing> = {}): OwnerListing {
  return {
    id, name: `Casa ${id}`, sub: 'Venta · 4 hab. · 240 m²', propertyType: 'casa', operationType: 'venta', status: 'active',
    district: 'Piura', publishedDay: '2026-10-02', daysPublished: 65, photoCount: 8, photoKey: null, saves: 9,
    totals: { '7': totals(160, 12, 2, 1), '30': totals(690, 52, 9, 4), '90': totals(900, 60, 10, 4) },
    seen: Array(90).fill(2), note: { kind: 'ok' }, price: { amount: 185000, currency: 'USD' }, pricePerM2: 2891, pricePen: 693750, ...over,
  }
}

const market: Market = {
  status: 'ok', day: '2026-12-07', newListingsWindow: null, closesWindow: null, thresholds: { homes: 5, accounts: 3 },
  districts: {
    PE200101: { name: 'Piura', venta: { status: 'ok', homes: 168, newListings: 41, pricePerM2: { status: 'ok', median: 2780 }, daysToClose: { status: 'ok', median: 54 } }, alquiler: { status: 'too-few' } },
    PE200104: { name: 'Castilla', venta: { status: 'ok', homes: 121, newListings: 0, pricePerM2: { status: 'ok', median: 2310 }, daysToClose: { status: 'too-few' } }, alquiler: { status: 'too-few' } },
    PE200105: { name: 'Catacaos', venta: { status: 'too-few' }, alquiler: { status: 'too-few' } },
  },
}

function page(listings: OwnerListing[]): OwnerAnalytics {
  return {
    ownerId: 'owner-1', today: '2026-12-07', dataTo: '2026-12-06',
    countingSince: { counts: '2026-09-01', via: '2026-09-01', place: '2026-11-01', whatsapp: '2026-09-01', searches: '2026-09-01' },
    thresholds: {}, featuredListingId: 'L1',
    series: { start: '2026-09-08', shown: Array(90).fill(20), seen: Array(90).fill(4), contacts: Array(90).fill(0) },
    listings,
    periods: { '7': block(), '30': block(), '90': block() },
    market,
  }
}
function record(id: string, b: Block): ListingAnalytics {
  return { listingId: id, ownerId: 'owner-1', today: '2026-12-07', series: { start: '2026-09-08', shown: Array(90).fill(23), seen: Array(90).fill(2), contacts: Array(90).fill(0) }, periods: { '7': b, '30': b, '90': b } }
}

const renderPage = () => render(<MemoryRouter><AnalyticsPage /></MemoryRouter>)
const tab = (name: string) => screen.getByRole('tab', { name })

const L1 = listing('L1')
const L2 = listing('L2', { name: 'Casa en El Chipe', publishedDay: '2026-10-26', daysPublished: 41, totals: { '7': totals(200, 15, 3, 1), '30': totals(820, 61, 11, 5), '90': totals(820, 61, 11, 5) }, pricePerM2: 2925 })
const NEW = listing('N1', {
  name: 'Departamento en Miraflores', propertyType: 'departamento', publishedDay: '2026-12-06', daysPublished: 1,
  totals: { '7': totals(18, 3, 1, 0), '30': totals(18, 3, 1, 0), '90': totals(18, 3, 1, 0) },
})
const OLD = listing('O1', { name: 'Casa vieja', publishedDay: '2026-09-10', totals: { '7': totals(5, 0), '30': totals(5, 0), '90': totals(5, 0) } })

describe('NEG-07 Propiedad — the list of homes (w-an-props)', () => {
  beforeEach(() => {
    hooks.owner = { status: 'ready', data: page([L1, L2, NEW, OLD]), refreshing: false }
    hooks.records = {
      L1: record('L1', block({ openRate: { status: 'ok', n: 15, mine: 7.5, low: 5, high: 7 } })),
      L2: record('L2', block({ totals: { shown: 820, seen: 61, contacts: 5, saved: 11, whatsapp: 5 } })),
      N1: record('N1', block({ from: '2026-11-07', totals: { shown: 18, seen: 3, contacts: 0, saved: 1, whatsapp: 0 }, heat: { status: 'too-few', n: 3, min: 20 }, places: { status: 'too-few', n: 1, min: 3 }, marks: { status: 'ok', list: [], pricesSince: '2026-10-01', photosSince: null } })),
    }
  })

  it('newest first, each with its four numbers; 0 stays 0, a number not counted yet is "—"', () => {
    renderPage()
    fireEvent.click(tab('Propiedad'))
    const list = screen.getByTestId('analytics-props')
    const table = within(list).getByRole('table')
    const rows = within(table).getAllByRole('row').slice(1)
    expect(rows.map((r) => within(r).getAllByRole('cell').slice(0, 5).map((c) => c.textContent)))
      .toEqual([
        [expect.stringContaining('Departamento en Miraflores'), '18', '3', '1', '0'],
        [expect.stringContaining('Casa en El Chipe'), '820', '61', '11', '5'],
        [expect.stringContaining('Casa L1'), '690', '52', '9', '4'],
        [expect.stringContaining('Casa vieja'), '5', '0', '—', '—'],
      ])
    expect(within(list).getByText('Más recientes primero · 4 propiedades')).toBeTruthy()
  })

  it('search narrows the list, ignoring accents', () => {
    renderPage()
    fireEvent.click(tab('Propiedad'))
    fireEvent.change(screen.getByLabelText('Buscar una propiedad'), { target: { value: 'chípe' } })
    const rows = within(within(screen.getByTestId('analytics-props')).getByRole('table')).getAllByRole('row').slice(1)
    expect(rows).toHaveLength(1)
  })

  it('a row opens that home\'s numbers — PUB-10\'s page — and "Propiedad" goes back to the list', () => {
    renderPage()
    fireEvent.click(tab('Propiedad'))
    fireEvent.click(screen.getAllByRole('button', { name: /Casa L1/ })[0]!)
    expect(screen.getByTestId('numbers-totals')).toBeTruthy()
    expect(screen.getByTestId('numbers-by-day')).toBeTruthy()
    expect(tab('Resumen').getAttribute('aria-selected')).toBe('true')
    fireEvent.click(screen.getByRole('button', { name: 'Propiedad' }))
    expect(screen.getByTestId('analytics-props')).toBeTruthy()
  })

  it('one home over time: the price change is noted under its line', () => {
    renderPage()
    fireEvent.change(screen.getByLabelText('Propiedad'), { target: { value: 'L1' } })
    expect(within(screen.getByTestId('listing-change-notes')).getByText(/Bajaste el precio/)).toBeTruthy()
  })

  it('Informe para el dueño is reachable from the home\'s analytics, starting on that home', () => {
    renderPage()
    fireEvent.change(screen.getByLabelText('Propiedad'), { target: { value: 'L1' } })
    expect(screen.getByRole('link', { name: 'Informe para el dueño' }).getAttribute('href')).toBe('/app/analitica/informes?propiedad=L1')
  })

  it('a new listing on day one: its real small numbers, and dashed cards where there is too little (w-an-new)', () => {
    renderPage()
    fireEvent.change(screen.getByLabelText('Propiedad'), { target: { value: 'N1' } })
    const values = within(screen.getByTestId('numbers-totals')).getAllByText((_, el) => el?.hasAttribute('data-value') ?? false).map((e) => e.textContent)
    expect(values).toEqual(['18', '3', '0', '1'])
    expect(screen.getByTestId('analytics-heat').hasAttribute('data-dashed')).toBe(true)
    expect(screen.getByTestId('analytics-places').hasAttribute('data-dashed')).toBe(true)
    expect(within(screen.getByTestId('analytics-places')).getByText('Necesitamos más datos.', { exact: false })).toBeTruthy()
  })
})

describe('NEG-07 Frente a parecidas and Precio y búsquedas (w-an-similar, w-an-price)', () => {
  beforeEach(() => {
    hooks.owner = { status: 'ready', data: page([L1, L2]), refreshing: false }
    hooks.records = {
      L1: record('L1', block({
        openRate: { status: 'ok', n: 15, mine: 7.5, low: 5, high: 7 },
        demand: {
          status: 'ok', n: 50, side: 'venta', topRange: [200000, 350000], districts: [],
          ranges: [{ from: 0, to: 100000, count: null }, { from: 100000, to: 200000, count: 6 }, { from: 200000, to: 350000, count: 9 }, { from: 350000, to: 500000, count: 6 }, { from: 500000, to: 1000000, count: 9 }, { from: 1000000, to: null, count: 0 }],
          noPrice: 17,
        },
      })),
    }
  })

  it('opens per 100 showings: hers and the middle half of the similar homes', () => {
    renderPage()
    fireEvent.change(screen.getByLabelText('Propiedad'), { target: { value: 'L1' } })
    fireEvent.click(tab('Frente a parecidas'))
    const card = screen.getByTestId('listing-per100')
    expect(card.querySelector('[data-per100]')?.textContent).toBe('7.5')
    expect(within(card).getByText('La tuya: 7.5. La mitad de las 15 parecidas, entre 5 y 7.')).toBeTruthy()
  })

  it('the price ranges searched add up with no-price searches, and hers is marked; the price change and what followed', () => {
    renderPage()
    fireEvent.change(screen.getByLabelText('Propiedad'), { target: { value: 'L1' } })
    fireEvent.click(tab('Precio y búsquedas'))
    const ranges = screen.getByTestId('listing-price-ranges')
    expect(within(ranges).getByText('S/. 500,000 a 1,000,000 · la tuya')).toBeTruthy()
    expect(within(ranges).getByText('Sin filtro de precio')).toBeTruthy()
    expect(within(ranges).getByText('menos de 5')).toBeTruthy() // never one person's search (hostile review #1)
    expect(within(ranges).getByText(/50 búsquedas en Piura; un rango con menos de 5 no muestra su número/)).toBeTruthy()
    const changes = screen.getByTestId('listing-price-changes')
    expect(within(changes).getByText('Bajaste el precio')).toBeTruthy()
    expect(within(changes).getAllByText(/La abrieron 2 veces al día/).length).toBe(2)
  })
})

describe('NEG-07 Comparar (w-an-compare) — the gate', () => {
  beforeEach(() => {
    hooks.owner = { status: 'ready', data: page([L1, L2, NEW, OLD, listing('L5')]), refreshing: false }
    hooks.records = { L1: record('L1', block()), L2: record('L2', block({ totals: { shown: 820, seen: 61, contacts: 5, saved: 11, whatsapp: 5 } })) }
  })

  it('shows the same opens per 100 showings as each property\'s page', () => {
    renderPage()
    fireEvent.click(tab('Comparar'))
    const table = screen.getByTestId('compare-table')
    const compared = (id: string) => within(table).getByTestId(`compare-row-${id}`).querySelector('[data-per100]')?.textContent
    expect(compared('L1')).toBe('7.5')
    expect(compared('L2')).toBe('7.4')
    for (const id of ['L1', 'L2']) {
      const expected = compared(id)
      fireEvent.change(screen.getByLabelText('Propiedad'), { target: { value: id } })
      fireEvent.click(tab('Frente a parecidas'))
      expect(screen.getByTestId('listing-per100').querySelector('[data-per100]')?.textContent).toBe(expected)
      fireEvent.click(screen.getByRole('button', { name: 'Propiedad' }))
      fireEvent.click(tab('Comparar'))
    }
  })

  it('starts with the 3 most opened, takes at most 4, and a removed one can come back', () => {
    renderPage()
    fireEvent.click(tab('Comparar'))
    expect(screen.getAllByRole('button', { name: /^Quitar / })).toHaveLength(3)
    fireEvent.change(screen.getByLabelText('Agregar una propiedad (máximo 4)'), { target: { value: 'O1' } })
    expect(screen.getAllByRole('button', { name: /^Quitar / })).toHaveLength(4)
    expect(screen.queryByLabelText('Agregar una propiedad (máximo 4)')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Quitar Casa vieja' }))
    expect(screen.getAllByRole('button', { name: /^Quitar / })).toHaveLength(3)
  })

  it('days listed, saves, WhatsApp and price per m²; "—" where the record has none', () => {
    renderPage()
    fireEvent.click(tab('Comparar'))
    fireEvent.change(screen.getByLabelText('Agregar una propiedad (máximo 4)'), { target: { value: 'O1' } })
    const row = within(screen.getByTestId('compare-table')).getByTestId('compare-row-O1')
    expect(within(row).getAllByRole('cell').map((c) => c.textContent)).toEqual(['65', '5', '0', '0', '—', '—', 'S/. 2,891'])
  })
})

describe('NEG-07 Mercado (w-an-market) — the gate', () => {
  beforeEach(() => { hooks.owner = { status: 'ready', data: page([L1, L2]), refreshing: false } })

  it('a district under 5 homes stays uncoloured, with "—" in every column', async () => {
    renderPage()
    fireEvent.click(tab('Mercado'))
    const shaded = JSON.parse((await screen.findByTestId('big-map')).getAttribute('data-shaded')!)
    expect(Object.keys(shaded).sort()).toEqual(['PE200101', 'PE200104'])
    expect(within(screen.getByTestId('market-row-PE200105')).getAllByRole('cell').map((c) => c.textContent)).toEqual(['—', '—', '—', '—'])
    expect(within(screen.getByTestId('market-row-PE200101')).getAllByRole('cell').map((c) => c.textContent)).toEqual(['2,780', '168', '41', '54'])
    expect(within(screen.getByTestId('market-row-PE200104')).getAllByRole('cell').map((c) => c.textContent)).toEqual(['2,310', '121', '0', '—'])
    expect(screen.getByText(/Precios pedidos en Oqupa/)).toBeTruthy()
  })

  it('Alquiler: every district below the floor here, so nothing is coloured', async () => {
    renderPage()
    fireEvent.click(tab('Mercado'))
    fireEvent.click(screen.getByRole('button', { name: 'Alquiler' }))
    expect((await screen.findByTestId('big-map')).getAttribute('data-shaded')).toBe('{}')
    expect(screen.getByText('Ningún distrito tiene todavía 5 casas con precio.')).toBeTruthy()
  })

  it('a page built before Mercado: the dashed card, never a made-up number', () => {
    const data = page([L1, L2])
    delete data.market
    hooks.owner = { status: 'ready', data, refreshing: false }
    renderPage()
    fireEvent.click(tab('Mercado'))
    expect(screen.getByTestId('analytics-market').hasAttribute('data-dashed')).toBe(true)
  })
})
