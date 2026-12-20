// NEG-07 — the arithmetic of Analítica → Propiedad, Comparar and Mercado.
// Only sums and ratios of the server's measured numbers; 0 stays 0 (ADR-053).
import { describe, it, expect } from 'vitest'
import type { Market, OwnerListing, Series } from '../types'
import {
  compareLines, compareRows, defaultCompareIds, marketRows, matchesQuery, newestFirst, opensPer100, priceChangeRows, priceText, MAX_COMPARE,
} from '../propertyTab'

function listing(id: string, over: Partial<OwnerListing> = {}): OwnerListing {
  return {
    id, name: `Casa ${id}`, sub: 'Venta · 3 hab. · 240 m²', propertyType: 'casa', operationType: 'venta', status: 'active',
    district: 'Piura', publishedDay: '2026-10-02', daysPublished: 65, photoCount: 8, photoKey: null, saves: 9,
    totals: {
      '7': { shown: 100, seen: 8, contacts: 1, saved: 2, whatsapp: 1 },
      '30': { shown: 690, seen: 52, contacts: 4, saved: 9, whatsapp: 4 },
      '90': { shown: 900, seen: 60, contacts: 5, saved: 10, whatsapp: 4 },
    },
    seen: [], note: { kind: 'ok' }, price: { amount: 185000, currency: 'USD' }, pricePerM2: 2891, ...over,
  }
}

describe('opensPer100 — "Se abrió, de cada 100 veces que se mostró"', () => {
  it('one decimal, as the concept (52 of 690 → 7.5)', () => {
    expect(opensPer100(690, 52)).toBe(7.5)
  })
  it('0 opens is 0, not "—" (ADR-053); never shown is null (no rate)', () => {
    expect(opensPer100(18, 0)).toBe(0)
    expect(opensPer100(0, 0)).toBeNull()
  })
})

describe('the list of homes', () => {
  it('newest first; a listing with no publication day last', () => {
    const xs = [listing('A', { publishedDay: '2026-10-02' }), listing('B', { publishedDay: null }), listing('C', { publishedDay: '2026-12-06' })]
    expect(newestFirst(xs).map((l) => l.id)).toEqual(['C', 'A', 'B'])
  })
  it('search ignores accents and case, on the name and the facts line', () => {
    const l = listing('A', { name: 'Casa en Castilla', sub: 'Venta · 3 hab.' })
    expect(matchesQuery(l, 'Casa en Castilla', 'castílla')).toBe(true)
    expect(matchesQuery(l, 'Casa en Castilla', '3 hab')).toBe(true)
    expect(matchesQuery(l, 'Casa en Castilla', 'Piura')).toBe(false)
    expect(matchesQuery(l, 'Casa en Castilla', '  ')).toBe(true)
  })
  it('prices read as people say them', () => {
    expect(priceText({ amount: 185000, currency: 'USD' })).toBe('US$ 185,000')
    expect(priceText({ amount: 1500, currency: 'PEN' })).toBe('S/. 1,500')
    expect(priceText(null)).toBeNull()
  })
})

describe('Comparar', () => {
  const xs = [listing('L1'), listing('L2', { totals: { ...listing('L2').totals, '30': { shown: 820, seen: 61, contacts: 5, saved: 11, whatsapp: 5 } } }), listing('L3'), listing('L4'), listing('L5')]
  it('up to 4, starting with the 3 most opened in the period', () => {
    expect(MAX_COMPARE).toBe(4)
    expect(defaultCompareIds(xs, '30')).toEqual(['L2', 'L1', 'L3'])
  })
  it('each row\'s opens per 100 showings is the same number as its own page (the gate)', () => {
    const rows = compareRows(xs, ['L1', 'L2'], '30')
    expect(rows.map((r) => r.per100)).toEqual([opensPer100(690, 52), opensPer100(820, 61)])
    expect(rows[0]).toMatchObject({ days: 65, shown: 690, seen: 52, saved: 9, whatsapp: 4, pricePerM2: 2891 })
  })
  it('a record from before NEG-07 has no saves or WhatsApp per period: null, never a fake 0', () => {
    const old = listing('L9', { totals: { '7': { shown: 1, seen: 0, contacts: 0 }, '30': { shown: 1, seen: 0, contacts: 0 }, '90': { shown: 1, seen: 0, contacts: 0 } }, pricePerM2: undefined })
    expect(compareRows([old], ['L9'], '30')[0]).toMatchObject({ saved: null, whatsapp: null, pricePerM2: null, seen: 0, per100: 0 })
  })
  it('the lines share the same dates; days before a listing was published are left out, not drawn as 0', () => {
    const series: Series = { start: '2026-11-01', shown: [1, 1, 1, 1], seen: [0, 0, 0, 0], contacts: [0, 0, 0, 0] }
    const a = listing('A', { publishedDay: '2026-10-01', seen: [1, 2, 3, 4] })
    const b = listing('B', { publishedDay: '2026-11-03', seen: [0, 0, 5, 6] })
    const pts = compareLines([a, b], series, { from: '2026-11-02', to: '2026-11-04' })
    expect(pts).toEqual([
      { day: '2026-11-02', A: 2, B: null },
      { day: '2026-11-03', A: 3, B: 5 },
      { day: '2026-11-04', A: 4, B: 6 },
    ])
  })
})

describe('Mercado por distrito', () => {
  const market: Market = {
    status: 'ok', day: '2026-12-07', newListingsWindow: { from: '2026-11-07', to: '2026-12-06' }, closesWindow: null,
    thresholds: { homes: 5, accounts: 3 },
    districts: {
      PE200101: { name: 'Piura', venta: { status: 'ok', homes: 168, newListings: 41, pricePerM2: { status: 'ok', median: 2780 }, daysToClose: { status: 'ok', median: 54 } }, alquiler: { status: 'too-few' } },
      PE200104: { name: 'Castilla', venta: { status: 'ok', homes: 121, newListings: 0, pricePerM2: { status: 'ok', median: 2310 }, daysToClose: { status: 'too-few' } }, alquiler: { status: 'too-few' } },
      PE200105: { name: 'Catacaos', venta: { status: 'too-few' }, alquiler: { status: 'too-few' } },
      PE200115: { name: 'Veintiséis de Octubre', venta: { status: 'ok', homes: 7, newListings: 2, pricePerM2: { status: 'too-few' }, daysToClose: { status: 'too-few' } }, alquiler: { status: 'too-few' } },
    },
  }
  it('districts with figures first (most homes first), then those under 5 homes, all with "—" where no figure', () => {
    const m = marketRows(market, 'venta')
    expect(m.rows.map((r) => [r.name, r.price, r.homes, r.newListings, r.days])).toEqual([
      ['Piura', 2780, 168, 41, 54],
      ['Castilla', 2310, 121, 0, null],
      ['Veintiséis de Octubre', null, 7, 2, null],
      ['Catacaos', null, null, null, null],
    ])
  })
  it('only districts with a price are coloured; a district under 5 homes is never coloured', () => {
    const m = marketRows(market, 'venta')
    expect(Object.keys(m.shaded).sort()).toEqual(['PE200101', 'PE200104'])
    expect(m.shaded.PE200101).toBeGreaterThan(m.shaded.PE200104!)
    expect(m.shaded.PE200105).toBeUndefined()
  })
  it('not built yet: no rows', () => {
    expect(marketRows({ status: 'not-recorded' }, 'venta').rows).toEqual([])
    expect(marketRows(undefined, 'venta').rows).toEqual([])
  })
})

describe('Precio y búsquedas — opens per day between price changes', () => {
  const series: Series = { start: '2026-11-01', shown: Array(10).fill(10), seen: [1, 1, 1, 1, 2, 2, 2, 2, 2, 2], contacts: Array(10).fill(0) }
  it('from publication (or the first day shown) to each change, then to the end', () => {
    const rows = priceChangeRows(
      [{ day: '2026-11-05', kind: 'price-down', listingId: 'L1' }, { day: '2026-11-08', kind: 'photos', listingId: 'L1' }],
      series, { from: '2026-11-01', to: '2026-11-10' }, '2026-10-20',
    )
    expect(rows).toEqual([
      { day: '2026-11-01', kind: 'start', perDay: 1, days: 4, until: '2026-11-04' },
      { day: '2026-11-05', kind: 'price-down', perDay: 2, days: 6, until: '2026-11-10' },
    ])
  })
  it('no price change: no rows (the card says so)', () => {
    expect(priceChangeRows([], series, { from: '2026-11-01', to: '2026-11-10' }, null)).toEqual([])
  })
})
