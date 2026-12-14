// @vitest-environment jsdom
// NEG-08 — «Lo que tiene» (board w-an-health): what the most-opened similar
// homes have, as facts and counts. The gate: a listing short of something
// shows that fact and its button opens Editar; no line uses "mejor", "peor" or
// a score; too few similar homes shows "Necesitamos más datos…".
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import type { Block, Features, ListingAnalytics, Market, OwnerAnalytics, OwnerListing } from '../types'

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
const FULL: Features = {
  status: 'ok',
  photos: { mine: 8, typical: 15 },
  words: { mine: 42, typical: 120 },
  amenities: { mine: 0, typical: 3 },
  has: { price: true, area: false, rooms: true },
}
const open = (features: Block['features']) => {
  hooks.owner = { status: 'ready', data: page([L1, listing('L2')]), refreshing: false }
  hooks.records = { L1: record('L1', block({ features })) }
  renderPage()
  fireEvent.change(screen.getByLabelText('Propiedad'), { target: { value: 'L1' } })
  fireEvent.click(tab('Lo que tiene'))
  return screen.getByTestId('listing-has')
}
const text = (el: HTMLElement) => (el.textContent ?? '').replace(/\s+/g, ' ')

describe('NEG-08 Lo que tiene (w-an-health)', () => {
  beforeEach(() => { hooks.records = {} })

  it('is the fourth view of one home', () => {
    open(FULL)
    expect(screen.getAllByRole('tab').map((t) => t.textContent).slice(-4)).toEqual(['Resumen', 'Frente a parecidas', 'Precio y búsquedas', 'Lo que tiene'])
    expect(tab('Lo que tiene').getAttribute('aria-selected')).toBe('true')
  })

  it('what it is short of, as facts beside what half of the most-opened similar homes have; each button opens Editar', () => {
    const card = open(FULL)
    const rows = within(card).getAllByTestId('has-missing')
    expect(rows.map(text)).toEqual([
      expect.stringContaining('Fotos: tiene 8'),
      expect.stringContaining('Descripción: 42 palabras'),
      expect.stringContaining('Características: 0 marcadas'),
      expect.stringContaining('Metros: no los indica'),
    ])
    expect(text(rows[0]!)).toContain('La mitad de las parecidas que más se abren tiene 15 o más.')
    expect(text(rows[1]!)).toContain('La mitad tiene 120 palabras o más.')
    const buttons = rows.map((r) => within(r).getByRole('link'))
    expect(buttons.map((b) => b.textContent)).toEqual(['Agregar fotos', 'Editar', 'Editar', 'Editar'])
    for (const b of buttons) expect(b.getAttribute('href')).toBe('/app/listings/L1/edit')
  })

  it('what it already has, as facts (0 stays 0 where it is stated)', () => {
    const card = open({ ...FULL, photos: { mine: 18, typical: 15 }, words: { mine: 0, typical: 0 }, amenities: { mine: 0, typical: 0 }, has: { price: true, area: true, rooms: null } })
    const has = within(card).getByTestId('has-already')
    expect(within(has).getAllByRole('listitem').map(text)).toEqual(['18 fotos', 'Precio visible', 'Metros indicados'])
    expect(within(card).queryAllByTestId('has-missing')).toHaveLength(0)
    expect(text(within(card).getByTestId('has-nothing-missing'))).toBe('Tiene al menos lo que tiene la mitad de las parecidas que más se abren.')
  })

  it('"¿Algo no es así? Avísanos." writes to Oqupa about this home', () => {
    const card = open(FULL)
    expect(text(card)).toContain('¿Algo no es así? Avísanos.')
    const link = within(card).getByRole('link', { name: 'Avísanos' })
    expect(link.getAttribute('href')).toMatch(/^mailto:admin@oqupa\.com\?subject=/)
    expect(decodeURIComponent(link.getAttribute('href')!)).toContain('L1')
  })

  it('never "mejor", "peor" or a score — the words are pinned', () => {
    for (const f of [FULL, { ...FULL, photos: { mine: 30, typical: 15 } }, { status: 'too-few', min: 10 } as Features, { status: 'too-few-owners', min: 3 } as Features, undefined]) {
      cleanup()
      const card = open(f)
      expect(text(card)).not.toMatch(/mejor|peor|puntaje|puntuaci[oó]n|score|calificaci[oó]n|nota\b|\/\s*10\b|%/i)
    }
  })

  it('too few similar homes: "Necesitamos más datos…" and no rows', () => {
    const card = open({ status: 'too-few', min: 10 })
    expect(text(card)).toContain('Necesitamos más datos: aún hay pocas propiedades parecidas abiertas del 7 nov al 6 dic.')
    expect(within(card).queryAllByTestId('has-missing')).toHaveLength(0)
  })

  it('too few owners, or a record from before NEG-08: "Necesitamos más datos…"', () => {
    expect(text(open({ status: 'too-few-owners', min: 3 }))).toContain('Necesitamos más datos')
    cleanup()
    expect(text(open(undefined))).toContain('Necesitamos más datos')
  })

  it('a figure the server could not hide (null) is no comparison: the fact alone, among what it has', () => {
    const card = open({ ...FULL, photos: { mine: 8, typical: null }, words: { mine: 42, typical: null }, amenities: { mine: 0, typical: null } })
    expect(within(card).getAllByTestId('has-missing').map(text)).toEqual([expect.stringContaining('Metros: no los indica')])
    expect(within(within(card).getByTestId('has-already')).getAllByRole('listitem').map(text)).toEqual(['8 fotos', 'Descripción de 42 palabras', 'Precio visible', 'Dormitorios y baños'])
  })

  it('says which homes it looks at, in words', () => {
    const card = open(FULL)
    expect(text(card)).toContain('Parecidas: del mismo tipo, en venta, en Piura, de otros dueños, abiertas del 7 nov al 6 dic (al menos 10).')
    expect(text(card)).not.toMatch(/\b(8|15) parecidas/) // no count of homes (hostile review #3)
  })
})
