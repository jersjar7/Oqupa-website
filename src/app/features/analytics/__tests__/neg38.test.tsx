// @vitest-environment jsdom
// NEG-38 — «Qué buscan» (board w-an-demand): map searches that included this
// home, the ones one filter alone left it out of («Casi la incluyen»), and what
// people filtered for. Read exactly as PUB-38's nightly record gives them; no
// saved searches or alerts (ADR-085). Behind the server switch
// `listingSearchDemand` (off). The gate: 3 searches that showed it and 1 that
// almost did, and «Necesitamos más datos» when there are too few people.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import type { Block, ListingAnalytics, MapSearches, OwnerAnalytics, OwnerListing, SearchSeries } from '../types'

vi.mock('recharts', async (orig) => {
  const actual = await orig<typeof import('recharts')>()
  return { ...actual, ResponsiveContainer: ({ children }: { children: React.ReactNode }) => <div style={{ width: 400, height: 200 }}>{children}</div> }
})
vi.mock('@/stores/authStore', () => ({ useAuthStore: () => ({ user: { id: 'owner-1' } }) }))
vi.mock('@/app/components/shell/pageMetaContext', () => ({ useSetPageMeta: () => undefined }))
const caps = vi.hoisted(() => ({ demand: true }))
vi.mock('@/lib/capabilitySwitches', () => ({ useCapabilitySwitch: (name: string) => name === 'listingSearchDemand' && caps.demand }))
vi.mock('../components/DistrictMap', () => ({
  RAMPS: { green: ['map-1', 'map-2', 'map-3', 'map-4', 'map-5'], heat: ['accent', 'boost', 'primary', 'primary-hover'] },
  default: () => <div data-testid="big-map" />,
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
  totals: { shown: 690, seen: 41, contacts: 4, saved: 9, whatsapp: 4 },
  previous: null,
  heat: { status: 'too-few', n: 2, min: 20 },
  sources: { status: 'ok', kind: 'via', n: 41, parts: { direct: 41 } },
  places: { status: 'too-few', n: 2, min: 3 },
  marks: { status: 'ok', list: [{ day: '2026-11-17', kind: 'price-down', listingId: 'L1' }], pricesSince: '2026-10-01', photosSince: '2026-10-01' },
  ...over,
})
const totals = (shown: number, seen: number, saved?: number, whatsapp?: number | null) => ({ shown, seen, contacts: 0, ...(saved === undefined ? {} : { saved, whatsapp }) })
function listing(id: string, over: Partial<OwnerListing> = {}): OwnerListing {
  return {
    id, name: `Casa ${id}`, sub: 'Venta · 4 hab. · 240 m²', propertyType: 'casa', operationType: 'venta', status: 'active',
    district: 'Piura', publishedDay: '2026-10-02', daysPublished: 65, photoCount: 8, photoKey: null, saves: 9,
    totals: { '7': totals(160, 12, 2, 1), '30': totals(690, 41, 9, 4), '90': totals(900, 60, 10, 4) },
    seen: Array(90).fill(2), note: { kind: 'ok' }, price: { amount: 185000, currency: 'USD' }, pricePerM2: 2891, pricePen: 693750, ...over,
  }
}
function page(listings: OwnerListing[]): OwnerAnalytics {
  return {
    ownerId: 'owner-1', today: '2026-12-07', dataTo: '2026-12-06',
    countingSince: { counts: '2026-09-01', via: '2026-09-01', place: '2026-11-01', whatsapp: '2026-09-01', searches: '2026-09-01' },
    thresholds: {}, featuredListingId: 'L1',
    series: { start: '2026-09-08', shown: Array(90).fill(20), seen: Array(90).fill(4), contacts: Array(90).fill(0) },
    listings,
    periods: { '7': block(), '30': block(), '90': block() },
  }
}

// The gate as PUB-38's emulator run leaves it: three searches showed it, one
// left it out by price alone, all from people without an account (never
// "people"), so what they asked for stays hidden.
const GATE: MapSearches = {
  status: 'ok', since: '2026-12-05', included: 3, almost: 1,
  almostBy: { status: 'too-few', min: 3 }, lacks: [], used: { status: 'too-few', min: 3 }, similar: { status: 'too-few', min: 3 },
}
const FULL: MapSearches = {
  status: 'ok', since: '2026-10-01', included: 29, almost: 6,
  almostBy: { status: 'ok', price: 6, priceMin: null, type: null, bedrooms: null, rental: null, publishedBy: null, priceGaps: { g5: 6, g10: null, g20: null, gMore: null } },
  lacks: [],
  used: { status: 'ok', price: { none: 9, near: 12, far: 8, floor: null }, bedrooms: { any: null, '3': 18, '4': 7 }, types: { any: null, some: null }, publishedBy: null, rental: null },
  similar: { status: 'ok', searches: 40 },
}
const SERIES: SearchSeries = { start: '2026-10-02', included: Array.from({ length: 66 }, (_, k) => (k >= 46 ? 2 : 1)), almost: Array(66).fill(0) }
const SEVEN: MapSearches = { ...GATE, almostBy: { status: 'longer-period', min: 30 }, used: { status: 'longer-period', min: 30 } }

function record(id: string, by: Partial<Record<'7' | '30' | '90', MapSearches | undefined>>, searchSeries: SearchSeries | undefined = SERIES): ListingAnalytics {
  const b = (p: '7' | '30' | '90') => block(by[p] ? { mapSearches: by[p] } : {})
  return {
    listingId: id, ownerId: 'owner-1', today: '2026-12-07',
    series: { start: '2026-09-08', shown: Array(90).fill(23), seen: Array(90).fill(2), contacts: Array(90).fill(0) },
    ...(searchSeries ? { searchSeries } : {}),
    periods: { '7': b('7'), '30': b('30'), '90': b('90') },
  }
}

const tab = (name: string) => screen.getByRole('tab', { name })
const text = (el: HTMLElement) => (el.textContent ?? '').replace(/\s+/g, ' ')
function open(rec: ListingAnalytics, listings: OwnerListing[] = [listing('L1'), listing('L2')]) {
  hooks.owner = { status: 'ready', data: page(listings), refreshing: false }
  hooks.records = { [rec.listingId]: rec }
  render(<MemoryRouter><AnalyticsPage /></MemoryRouter>)
  fireEvent.change(screen.getByLabelText('Propiedad'), { target: { value: rec.listingId } })
  fireEvent.click(tab('Qué buscan'))
  return screen.getByTestId('listing-demand')
}

describe('NEG-38 Qué buscan (w-an-demand)', () => {
  beforeEach(() => { caps.demand = true; hooks.records = {} })

  it('the switch off: no «Qué buscan», the four views as before', () => {
    caps.demand = false
    hooks.owner = { status: 'ready', data: page([listing('L1'), listing('L2')]), refreshing: false }
    hooks.records = { L1: record('L1', { '30': FULL }) }
    render(<MemoryRouter><AnalyticsPage /></MemoryRouter>)
    fireEvent.change(screen.getByLabelText('Propiedad'), { target: { value: 'L1' } })
    expect(screen.getAllByRole('tab').map((t) => t.textContent).slice(-4)).toEqual(['Resumen', 'Frente a parecidas', 'Precio y búsquedas', 'Lo que tiene'])
    expect(screen.queryByRole('tab', { name: 'Qué buscan' })).toBeNull()
  })

  it('the switch on: between «Precio y búsquedas» and «Lo que tiene», as drawn', () => {
    open(record('L1', { '30': FULL }))
    expect(screen.getAllByRole('tab').map((t) => t.textContent).slice(-5)).toEqual(['Resumen', 'Frente a parecidas', 'Precio y búsquedas', 'Qué buscan', 'Lo que tiene'])
    expect(tab('Qué buscan').getAttribute('aria-selected')).toBe('true')
  })

  it('the gate: 3 map searches showed it and 1 left it out for one thing only', () => {
    const view = open(record('L1', { '30': GATE }))
    const cards = within(view).getByTestId('demand-totals')
    expect(within(cards).getAllByRole('listitem').map(text)).toEqual([
      '3 veces en búsquedas del mapa',
      '1 búsqueda casi la incluye',
      '41 la abrieron',
      '9 la guardaron',
    ])
    const almost = within(view).getByTestId('demand-almost')
    expect(text(almost)).toContain('Casi la incluyen')
    expect(text(almost)).toContain('Búsquedas que la dejaron fuera por una sola cosa.')
    expect(text(almost)).toContain('1 búsqueda en estos días.')
  })

  it('under 3 people: «Necesitamos más datos», and no breakdown at all', () => {
    const view = open(record('L1', { '30': GATE }))
    const filtered = within(view).getByTestId('demand-filtered')
    const almost = within(view).getByTestId('demand-almost')
    for (const card of [filtered, almost]) {
      expect(text(card)).toContain('Necesitamos más datos')
      expect(within(card).queryAllByTestId('demand-row')).toHaveLength(0)
    }
    expect(text(filtered)).toContain('al menos 3 personas con cuenta')
  })

  it('with enough people: what they filtered for, and what alone left it out', () => {
    const view = open(record('L1', { '30': FULL }))
    expect(within(within(view).getByTestId('demand-totals')).getAllByRole('listitem').map(text).slice(0, 2)).toEqual(['29 veces en búsquedas del mapa', '6 búsquedas casi la incluyen'])
    const filtered = within(view).getByTestId('demand-filtered')
    expect(text(filtered)).toContain('Qué filtraron')
    expect(within(filtered).getAllByTestId('demand-row').map(text)).toEqual([
      '3 o más18', '4 o más7', 'Sin tope9', 'Hasta 10% sobre tu precio12', 'Más de 10% sobre tu precio8',
    ])
    expect(within(within(view).getByTestId('demand-almost')).getAllByTestId('demand-row').map(text)).toEqual(['Tope hasta 5% bajo tu precio6'])
  })

  it('the week of a price drop, under «Casi la incluyen», as drawn', () => {
    const view = open(record('L1', { '30': FULL }))
    expect(text(within(view).getByTestId('demand-almost'))).toMatch(/El 17 nov bajó de precio: esa semana salió en \d+ búsquedas? (más|menos)\.|tantas búsquedas como la anterior/)
  })

  it('searches by week from the day it was published, the drop marked on the line', () => {
    const view = open(record('L1', { '30': FULL }))
    const chart = within(view).getByTestId('demand-weekly')
    expect(text(chart)).toContain('Búsquedas del mapa que la incluyeron')
    expect(text(chart)).toContain('por semana, desde que se publicó')
    expect(within(chart).getByRole('img').getAttribute('aria-label')).toMatch(/^Búsquedas del mapa que la incluyeron, por semana: /)
  })

  it('7 days: the totals, and what people asked for only over 30 and 90 days', () => {
    hooks.owner = { status: 'ready', data: page([listing('L1'), listing('L2')]), refreshing: false }
    hooks.records = { L1: record('L1', { '7': SEVEN, '30': FULL }) }
    render(<MemoryRouter><AnalyticsPage /></MemoryRouter>)
    fireEvent.change(screen.getByLabelText('Propiedad'), { target: { value: 'L1' } })
    fireEvent.click(screen.getByRole('radio', { name: '7 días' }))
    fireEvent.click(tab('Qué buscan'))
    const view = screen.getByTestId('listing-demand')
    expect(text(within(view).getByTestId('demand-filtered'))).toContain('se ve en 30 y 90 días')
    expect(within(view).queryAllByTestId('demand-row')).toHaveLength(0)
    expect(text(within(view).getByTestId('demand-totals'))).toContain('3 veces en búsquedas del mapa')
  })

  it('not recorded yet (a record from before PUB-38): no made-up 0, «Necesitamos más datos»', () => {
    const view = open(record('L1', {}, undefined))
    const cards = within(within(view).getByTestId('demand-totals')).getAllByRole('listitem').map(text)
    expect(cards.slice(0, 2)).toEqual(['— veces en búsquedas del mapa', '— búsquedas casi la incluyen'])
    expect(text(within(view).getByTestId('demand-weekly'))).toContain('Necesitamos más datos')
  })

  it('a counted 0 stays 0', () => {
    const view = open(record('L1', { '30': { ...GATE, included: 0, almost: 0 } }))
    expect(within(within(view).getByTestId('demand-totals')).getAllByRole('listitem').map(text).slice(0, 2)).toEqual(['0 veces en búsquedas del mapa', '0 búsquedas casi la incluyen'])
    expect(text(within(view).getByTestId('demand-almost'))).toContain('Ninguna en estos días.')
  })

  it('a departamento is «lo»', () => {
    const view = open(record('L1', { '30': GATE }), [listing('L1', { propertyType: 'departamento' }), listing('L2')])
    expect(text(view)).toContain('1 búsqueda casi lo incluye')
    expect(text(view)).toContain('Casi lo incluyen')
    expect(text(view)).toContain('lo abrieron')
    expect(text(view)).not.toMatch(/\bla (incluye|abrieron|guardaron|dejó)/)
  })

  it('nothing about saved searches or alerts (ADR-085)', () => {
    for (const m of [GATE, FULL, SEVEN]) {
      cleanup()
      const view = open(record('L1', { '30': m }))
      expect(text(view)).not.toMatch(/alerta|av[ií]same|b[uú]squedas? guardadas?|aviso/i)
    }
  })

  it('90 days: a line that the 30 days would shrink to 1 or 2 people is hidden (privacy review #1)', () => {
    const NINETY: MapSearches = { ...FULL, used: { ...(FULL.used as object), status: 'ok', price: { none: 11, near: 12, far: 8, floor: null } } as never }
    hooks.owner = { status: 'ready', data: page([listing('L1'), listing('L2')]), refreshing: false }
    hooks.records = { L1: record('L1', { '30': FULL, '90': NINETY }) }
    render(<MemoryRouter><AnalyticsPage /></MemoryRouter>)
    fireEvent.change(screen.getByLabelText('Propiedad'), { target: { value: 'L1' } })
    fireEvent.click(screen.getByRole('radio', { name: '90 días' }))
    fireEvent.click(tab('Qué buscan'))
    const rows = within(screen.getByTestId('demand-filtered')).getAllByTestId('demand-row').map(text)
    expect(rows).not.toContain('Sin tope11') // 11 − 9 = 2 people
    expect(rows).toContain('Hasta 10% sobre tu precio12')
  })

  it('says what «included» means: searches in its district whose filters it matched', () => {
    const view = open(record('L1', { '30': GATE }))
    expect(text(view)).toContain('Búsquedas del mapa en Piura cuyos filtros la incluyen')
  })
})
