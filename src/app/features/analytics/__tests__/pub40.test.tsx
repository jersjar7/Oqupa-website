// @vitest-environment jsdom
// PUB-40 — one listing's numbers (board w-numbers, E6), the row under the
// chart: «Salieron N veces en búsquedas» (homes like it in map searches,
// PUB-38's `mapSearches.similar`) and «Lo que tienen las parecidas que más se
// abren» (NEG-08's `features`). Behind the server switch `listingSearchDemand`
// (off). No «Avísame» count, no alerts (ADR-085).
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import type { Block, ListingAnalytics, MapSearches, OwnerAnalytics, OwnerListing } from '../types'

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
import { guardLongerPeriod } from '../searchDemand'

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


const SIM = (searches: number | null): MapSearches => ({
  status: 'ok', since: '2026-10-01', included: 3, almost: 1,
  almostBy: { status: 'too-few', min: 3 }, lacks: [], used: { status: 'too-few', min: 3 },
  similar: searches === null ? { status: 'too-few', min: 3 } : { status: 'ok', searches },
})
const FEATURES: Block['features'] = {
  status: 'ok',
  photos: { mine: 3, typical: 12 }, words: { mine: 18, typical: 100 }, amenities: { mine: 6, typical: 4 },
  has: { price: true, area: false, rooms: true },
}

function record(id: string, by: Partial<Record<'7' | '30' | '90', Partial<Block>>>): ListingAnalytics {
  return {
    listingId: id, ownerId: 'owner-1', today: '2026-12-07',
    series: { start: '2026-09-08', shown: Array(90).fill(23), seen: Array(90).fill(2), contacts: Array(90).fill(0) },
    periods: { '7': block(by['7']), '30': block(by['30']), '90': block(by['90']) },
  }
}

const text = (el: HTMLElement) => (el.textContent ?? '').replace(/\s+/g, ' ').trim()
function open(rec: ListingAnalytics, type = 'casa') {
  hooks.owner = { status: 'ready', data: page([listing('L1', { propertyType: type }), listing('L2')]), refreshing: false }
  hooks.records = { [rec.listingId]: rec }
  render(<MemoryRouter><AnalyticsPage /></MemoryRouter>)
  fireEvent.change(screen.getByLabelText('Propiedad'), { target: { value: rec.listingId } })
}

describe('PUB-40 — map searches and what the most-opened similar homes have, in Resumen (w-numbers)', () => {
  beforeEach(() => { cleanup(); caps.demand = true; hooks.records = {} })

  it('the switch off: Resumen as before, neither card', () => {
    caps.demand = false
    open(record('L1', { '30': { mapSearches: SIM(210), features: FEATURES } }))
    expect(screen.queryByTestId('numbers-searches')).toBeNull()
    expect(screen.queryByTestId('numbers-has')).toBeNull()
  })

  it('homes like it came up in map searches, as drawn: «Salieron 210 veces en búsquedas», this month', () => {
    open(record('L1', { '30': { mapSearches: SIM(210), features: FEATURES } }))
    const card = screen.getByTestId('numbers-searches')
    expect(within(card).getByRole('heading').textContent).toBe('Salieron 210 veces en búsquedas')
    expect(text(card)).toContain('Casas como la tuya, en búsquedas del mapa este mes.')
  })

  it('a departamento is «el tuyo»; the period follows the picker', () => {
    open(record('L1', { '7': { mapSearches: SIM(12) }, '30': { mapSearches: SIM(210) } }), 'departamento')
    fireEvent.click(screen.getByRole('radio', { name: '7 días' }))
    const card = screen.getByTestId('numbers-searches')
    expect(within(card).getByRole('heading').textContent).toBe('Salieron 12 veces en búsquedas')
    expect(text(card)).toContain('Departamentos como el tuyo, en búsquedas del mapa esta semana.')
  })

  it('too few searches: «Necesitamos más datos», never a small number', () => {
    open(record('L1', { '30': { mapSearches: SIM(null) } }))
    const card = screen.getByTestId('numbers-searches')
    expect(text(card)).toContain('Necesitamos más datos')
    expect(text(card)).not.toMatch(/\d/)
  })

  it('nothing recorded yet (no record, or not-recorded): «Necesitamos más datos», no made-up 0', () => {
    open(record('L1', { '30': { mapSearches: { status: 'not-recorded' } } }))
    expect(text(screen.getByTestId('numbers-searches'))).toContain('Necesitamos más datos')
    cleanup()
    open(record('L1', {}))
    expect(text(screen.getByTestId('numbers-searches'))).toContain('Necesitamos más datos')
    expect(text(screen.getByTestId('numbers-searches'))).not.toMatch(/\b0\b/)
  })

  it('what the most-opened similar homes have: the rows it lacks, each with its action, «Corrígelo»', () => {
    open(record('L1', { '30': { mapSearches: SIM(210), features: FEATURES } }))
    const card = screen.getByTestId('numbers-has')
    expect(within(card).getByRole('heading').textContent).toBe('Lo que tienen las parecidas que más se abren')
    const rows = within(card).getAllByTestId('numbers-has-row')
    expect(rows.map((r) => text(r))).toEqual([
      'Fotos: tiene 3La mitad tiene 12 o más.Agregar',
      'Descripción: 18 palabrasLa mitad tiene 100 palabras o más.Editar',
      'Metros: no los indicaEditar',
    ])
    for (const r of rows) expect(within(r).getByRole('link').getAttribute('href')).toBe('/app/listings/L1/edit')
    const fix = within(card).getByRole('link', { name: 'Corrígelo' })
    expect(fix.getAttribute('href')).toBe('/app/listings/L1/edit')
    expect(text(card)).toContain('¿Algo no es así?')
  })

  it('nothing it lacks: said in one line', () => {
    const full: Block['features'] = { ...FEATURES, photos: { mine: 14, typical: 12 }, words: { mine: 120, typical: 100 }, has: { price: true, area: true, rooms: true } } as Block['features']
    open(record('L1', { '30': { mapSearches: SIM(210), features: full } }))
    const card = screen.getByTestId('numbers-has')
    expect(within(card).queryAllByTestId('numbers-has-row')).toHaveLength(0)
    expect(text(card)).toContain('Tiene al menos lo que tiene la mitad de las parecidas que más se abren.')
  })

  it('too few similar homes: «Necesitamos más datos», no rows', () => {
    open(record('L1', { '30': { mapSearches: SIM(210), features: { status: 'too-few', min: 10 } } }))
    const card = screen.getByTestId('numbers-has')
    expect(within(card).queryAllByTestId('numbers-has-row')).toHaveLength(0)
    expect(text(card)).toContain('Necesitamos más datos')
  })

  it('no «Avísame» count, no alerts, no saved searches (ADR-085)', () => {
    open(record('L1', { '30': { mapSearches: SIM(210), features: FEATURES } }))
    const both = text(screen.getByTestId('numbers-searches')) + text(screen.getByTestId('numbers-has'))
    expect(both).not.toMatch(/avísame|avisame|alerta|guardad[ao]s? búsqueda|búsquedas? guardad/i)
  })
})

describe('PUB-40 — the server now guards the 90 days; the page guard stays as a backstop', () => {
  it('changes nothing on a record the server already guarded (equal, 3+ over, or 5+ beside a hidden line)', () => {
    const base = { status: 'ok' as const, since: '2026-10-01', included: 9, almost: 0, lacks: [], similar: { status: 'too-few' as const, min: 3 } }
    const used = (none: number | null, near: number | null, any: number | null) => ({ status: 'ok' as const, price: { none, near, far: null, floor: null }, bedrooms: { any }, types: { any: null, some: null }, publishedBy: null, rental: null })
    const by = { status: 'too-few' as const, min: 3 }
    const m30 = { ...base, used: used(4, null, 3), almostBy: by }
    const m90 = { ...base, used: used(4, 5, 6), almostBy: by } // equal; 5 beside a hidden line; 3 over
    expect(guardLongerPeriod(m90, m30)).toEqual(m90)
  })
})
