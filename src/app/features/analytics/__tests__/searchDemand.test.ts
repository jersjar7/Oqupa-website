// NEG-38 — «Qué buscan» (board w-an-demand): the sums and words behind the
// view, read exactly as PUB-38's nightly record gives them
// (ownerListingAnalytics/{id}.periods[p].mapSearches and .searchSeries).
import { describe, it, expect } from 'vitest'
import { almostRows, filteredGroups, guardLongerPeriod, priceDropLine, weeklySearches } from '../searchDemand'
import type { MapSearchesOk, SearchSeries } from '../types'

const series = (start: string, included: number[]): SearchSeries => ({ start, included, almost: included.map(() => 0) })

describe('weeklySearches — searches that showed it, by week, from the day it was published', () => {
  it('whole weeks ending on the last counted day; a short first week is left out', () => {
    // 20 days: two whole weeks (the last 14 days) and 6 days before them.
    const s = series('2026-11-17', Array.from({ length: 20 }, (_, k) => k + 1))
    const w = weeklySearches(s, null)
    expect(w.map((x) => x.from)).toEqual(['2026-11-23', '2026-11-30'])
    expect(w.map((x) => x.searches)).toEqual([7 + 8 + 9 + 10 + 11 + 12 + 13, 14 + 15 + 16 + 17 + 18 + 19 + 20])
  })

  it('starts at the day it was published, never before', () => {
    const s = series('2026-11-01', Array(28).fill(1))
    expect(weeklySearches(s, '2026-11-15').map((x) => x.from)).toEqual(['2026-11-15', '2026-11-22'])
  })

  it('never before searches were first compared: not counted is not «nobody searched» (privacy review #2)', () => {
    const s = series('2026-11-01', Array(28).fill(1))
    expect(weeklySearches(s, '2026-11-01', '2026-11-15').map((x) => x.from)).toEqual(['2026-11-15', '2026-11-22'])
  })

  it('nothing to draw without a series (a record from before PUB-38)', () => {
    expect(weeklySearches(undefined, null)).toEqual([])
  })
})

describe('priceDropLine — «El 17 nov bajó de precio: esa semana salió en 11 búsquedas más.»', () => {
  const s = series('2026-11-03', [...Array(14).fill(1), ...Array(14).fill(3)]) // the drop on 17 nov
  const marks = [{ day: '2026-11-17', kind: 'price-down' as const, listingId: 'L1' }]

  it('the week from the drop against the week before it', () => {
    expect(priceDropLine(s, marks)).toBe('El 17 nov bajó de precio: esa semana salió en 14 búsquedas más.')
  })
  it('fewer, the same, or one more, said as they are', () => {
    expect(priceDropLine(series('2026-11-03', [...Array(14).fill(2), ...Array(14).fill(1)]), marks)).toBe('El 17 nov bajó de precio: esa semana salió en 7 búsquedas menos.')
    expect(priceDropLine(series('2026-11-03', Array(28).fill(1)), marks)).toBe('El 17 nov bajó de precio: esa semana salió en tantas búsquedas como la anterior.')
    expect(priceDropLine(series('2026-11-03', [...Array(7).fill(0), ...Array(7).fill(1), 2, ...Array(6).fill(1), ...Array(7).fill(0)]), marks)).toBe('El 17 nov bajó de precio: esa semana salió en 1 búsqueda más.')
  })
  it('no line when either week has under 3 searches (privacy review #3)', () => {
    expect(priceDropLine(series('2026-11-03', [...Array(14).fill(0), 1, ...Array(13).fill(0)]), marks)).toBeNull()
    expect(priceDropLine(series('2026-11-03', [...Array(14).fill(0), ...Array(14).fill(1)]), marks)).toBeNull()
  })
  it('no line without a whole week on each side, or without a drop', () => {
    expect(priceDropLine(series('2026-11-12', Array(20).fill(1)), marks)).toBeNull()
    expect(priceDropLine(series('2026-11-03', Array(17).fill(1)), marks)).toBeNull()
    expect(priceDropLine(s, [{ day: '2026-11-17', kind: 'price-up', listingId: 'L1' }])).toBeNull()
    expect(priceDropLine(s, [])).toBeNull()
  })
})

const OK: MapSearchesOk = {
  status: 'ok', since: '2026-10-01', included: 29, almost: 6,
  almostBy: { status: 'ok', price: 5, priceMin: null, type: null, bedrooms: 3, rental: null, publishedBy: null, priceGaps: { g5: 4, g10: null, g20: null, gMore: null } },
  lacks: [{ filter: 'bedrooms', min: 4, searches: 3 }],
  used: {
    status: 'ok',
    price: { none: 9, near: 12, far: 8, floor: null },
    bedrooms: { any: 4, '3': 18, '4': 7 },
    types: { any: null, some: 20 },
    publishedBy: null,
    rental: null,
  },
  similar: { status: 'too-few', min: 3 },
}

describe('filteredGroups — «Qué filtraron»: only lines the server let through (3 people a line)', () => {
  it('Dormitorios and Tope de precio, as drawn; a hidden line is left out, never shown as 0', () => {
    const g = filteredGroups(OK.used as never)
    expect(g).toEqual([
      { label: 'Dormitorios', rows: [{ label: 'Sin filtro', n: 4 }, { label: '3 o más', n: 18 }, { label: '4 o más', n: 7 }] },
      { label: 'Tope de precio', rows: [{ label: 'Sin tope', n: 9 }, { label: 'Hasta 10% sobre tu precio', n: 12 }, { label: 'Más de 10% sobre tu precio', n: 8 }] },
      { label: 'Tipo', rows: [{ label: 'Eligieron un tipo', n: 20 }] },
    ])
  })
  it('a minimum price and the other filters, when 3 or more people used them', () => {
    const g = filteredGroups({ ...OK.used, status: 'ok', price: { none: null, near: null, far: null, floor: 3 }, publishedBy: 4, rental: 3, types: { any: 5, some: null } } as never)
    // No cap line reached 3: the group is left out.
    expect(g.map((x) => x.label)).toEqual(['Dormitorios', 'Tipo', 'Otros filtros'])
    expect(g[1]!.rows).toEqual([{ label: 'Cualquier tipo', n: 5 }])
    expect(g[2]!.rows).toEqual([{ label: 'Precio mínimo', n: 3 }, { label: 'Publicado por', n: 4 }, { label: 'Plazo', n: 3 }])
  })
  it('bedrooms in order of the number asked', () => {
    const g = filteredGroups({ ...OK.used, bedrooms: { '4': 3, any: null, '2': 5 } } as never)
    expect(g[0]!.rows.map((r) => r.label)).toEqual(['2 o más', '4 o más'])
  })
})

describe('almostRows — «Casi la incluyen»: what alone left it out', () => {
  it('a price cap by how far under its price, the bedrooms asked for; hidden lines left out', () => {
    expect(almostRows(OK.almostBy as never, OK.lacks)).toEqual([
      { label: 'Tope hasta 5% bajo tu precio', n: 4 },
      { label: '4 dormitorios o más', n: 3 },
    ])
  })
  it('the price line alone when no gap reaches 3; bedrooms alone when no number does', () => {
    const by = { ...OK.almostBy, priceGaps: { g5: null, g10: null, g20: null, gMore: null } }
    expect(almostRows(by as never, [])).toEqual([
      { label: 'Tope de precio más bajo que el tuyo', n: 5 },
      { label: 'Más dormitorios', n: 3 },
    ])
  })
  it('the other filters in words', () => {
    const by = { status: 'ok', price: null, priceMin: 3, type: 4, bedrooms: null, rental: 3, publishedBy: 5, priceGaps: { g5: null, g10: null, g20: null, gMore: null } }
    expect(almostRows(by as never, [])).toEqual([
      { label: 'Precio mínimo más alto que el tuyo', n: 3 },
      { label: 'Otro tipo de propiedad', n: 4 },
      { label: 'Otro plazo', n: 3 },
      { label: 'Publicado por: otro', n: 5 },
    ])
  })
})

describe('guardLongerPeriod — 90 days minus 30 never names fewer than 3 people (privacy review #1)', () => {
  const by = (v: Record<string, number | null>) => ({ status: 'ok', price: null, priceMin: null, type: null, bedrooms: null, rental: null, publishedBy: null, priceGaps: { g5: null, g10: null, g20: null, gMore: null }, ...v })
  const used = (none: number | null, bed3: number | null) => ({ status: 'ok', price: { none, near: null, far: null, floor: null }, bedrooms: bed3 === null ? {} : { '3': bed3 }, types: { any: null, some: null }, publishedBy: null, rental: null })
  const m = (u: unknown, a: unknown, lacks: Array<{ filter: 'bedrooms'; min: number; searches: number }> = []) => ({ ...OK, used: u, almostBy: a, lacks }) as MapSearchesOk

  it('a 90-day line 1 or 2 over its 30-day line is hidden; equal, or 3 or more over, stays', () => {
    const out = guardLongerPeriod(m(used(5, 9), by({ type: 7, rental: 3 })), m(used(3, 9), by({ type: 3, rental: 3 })))
    expect(out.used).toMatchObject({ price: { none: null }, bedrooms: { '3': 9 } })
    expect(out.almostBy).toMatchObject({ type: 7, rental: 3 })
  })
  it('a 30-day line hidden (0 to 2): the 90-day line shows only from 5', () => {
    const out = guardLongerPeriod(m(used(4, 5), by({ price: 3 })), m(used(null, null), by({ price: null })))
    expect(out.used).toMatchObject({ price: { none: null }, bedrooms: { '3': 5 } })
    expect(out.almostBy).toMatchObject({ price: null })
  })
  it('30 days with no details at all (too few people): every 90-day line under 5 is hidden', () => {
    const out = guardLongerPeriod(m(used(4, 6), by({ g5: 4 } as never)), m({ status: 'too-few', min: 3 }, { status: 'too-few', min: 3 }))
    expect(out.used).toMatchObject({ price: { none: null }, bedrooms: { '3': 6 } })
  })
  it('the bedrooms it lacks, the same way', () => {
    const out = guardLongerPeriod(m(used(null, null), by({}), [{ filter: 'bedrooms', min: 4, searches: 4 }, { filter: 'bedrooms', min: 5, searches: 6 }]), m(used(null, null), by({}), [{ filter: 'bedrooms', min: 4, searches: 3 }]))
    expect(out.lacks).toEqual([{ filter: 'bedrooms', min: 5, searches: 6 }])
  })
})
