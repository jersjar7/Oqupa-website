// NEG-37 — a group's numbers: only sums of its listings' own records (the
// same records Propiedades' rows show and the Resumen adds up). The weekly
// bars split the period's days with none left out, so they add up to «Las
// abrieron» of the same period (concept W-F20: «las barras semanales suman 96»).
import { describe, it, expect } from 'vitest'
import { groupBlock, groupCards, listingRecordFrom, oneNight, opensByListing, periodWeeks } from '../groupNumbers'
import type { Row } from '../../services/negocioService'

const days = (n: number, f: (i: number) => number) => Array.from({ length: n }, (_, i) => f(i))

/** A record built on 2026-12-14: series 90 days (2026-09-15 → 2026-12-13), periods cut from the series. */
function raw(seen: number[], over: Record<string, unknown> = {}) {
  const start = '2026-09-15'
  const sum = (from: number) => seen.slice(from).reduce((s, v) => s + v, 0)
  const block = (k: number, prevNull = false) => ({
    from: ['2026-12-07', '2026-11-14', '2026-09-15'][[7, 30, 90].indexOf(k)],
    to: '2026-12-13',
    totals: { shown: sum(90 - k) * 10, seen: sum(90 - k), contacts: 1, saved: 1, whatsapp: 2 },
    previous: prevNull ? null : { shown: 5, seen: 3, contacts: 0, saved: 0, whatsapp: 1 },
  })
  return { listingId: 'x', today: '2026-12-14', series: { start, shown: seen.map((v) => v * 10), seen, contacts: seen.map(() => 0) }, periods: { 7: block(7), 30: block(30), 90: block(90, true) }, ...over }
}

describe('listingRecordFrom', () => {
  it('reads the day it was built, the daily opens and the three periods', () => {
    const r = listingRecordFrom('L1', raw(days(90, () => 1)))!
    expect(r.today).toBe('2026-12-14')
    expect(r.series?.seen).toHaveLength(90)
    expect(r.periods['30']?.totals).toEqual({ shown: 300, seen: 30, saved: 1, whatsapp: 2 })
    expect(r.periods['90']?.previous).toBeNull()
  })
  it('no document, or no day built, is no record — never zeros', () => {
    expect(listingRecordFrom('L1', null)).toBeNull()
    expect(listingRecordFrom('L1', { periods: {} })).toBeNull()
  })
})

describe('oneNight — the sums never mix two nights', () => {
  it('keeps the records of the newest build; older ones count as not built', () => {
    const a = listingRecordFrom('A', raw(days(90, () => 1)))!
    const b = listingRecordFrom('B', raw(days(90, () => 1), { today: '2026-12-13' }))!
    const out = oneNight([a, b, null])
    expect(out.records.map((r) => r.id)).toEqual(['A'])
    expect(out.missing).toBe(2)
  })
  it("the inmobiliaria's night, when known, decides for every group", () => {
    const a = listingRecordFrom('A', raw(days(90, () => 1)))!
    const b = listingRecordFrom('B', raw(days(90, () => 1), { today: '2026-12-13' }))!
    expect(oneNight([a, b], '2026-12-13').records.map((r) => r.id)).toEqual(['B'])
  })
})

describe('groupBlock — the cards over the group', () => {
  it('adds the listings of the period; previous only when every listing has one', () => {
    const a = listingRecordFrom('A', raw(days(90, () => 1)))!
    const b = listingRecordFrom('B', raw(days(90, (i) => i % 2)))!
    const g = groupBlock([a, b], '30')!
    expect(g.totals).toEqual({ shown: 450, seen: 45, saved: 2, whatsapp: 4, contacts: 0 })
    expect(g.previous).toEqual({ shown: 10, seen: 6, saved: 0, whatsapp: 2, contacts: 0 })
    expect(g.from).toBe('2026-11-14')
    expect(groupBlock([a, b], '90')!.previous).toBeNull()
  })
  it('an empty group is zeros of the period, and no records at all is nothing to show', () => {
    expect(groupBlock([], '30')).toBeNull()
  })
})

describe('periodWeeks — «Las abrieron, por semana»', () => {
  it('the bars add up to «Las abrieron» of the period (the plan gate), with no day left out', () => {
    const a = listingRecordFrom('A', raw(days(90, (i) => (i * 7) % 5)))!
    const b = listingRecordFrom('B', raw(days(90, (i) => (i % 3 === 0 ? 2 : 0))))!
    for (const p of ['7', '30', '90'] as const) {
      const block = groupBlock([a, b], p)!
      const weeks = periodWeeks([a, b], block.from, block.to)
      expect(weeks.reduce((s, w) => s + w.value, 0)).toBe(block.totals.seen)
      expect(weeks[weeks.length - 1]!.to).toBe(block.to)
      expect(weeks[0]!.from).toBe(block.from)
    }
  })
  it('30 days are four full weeks ending yesterday and the first two days on their own', () => {
    const a = listingRecordFrom('A', raw(days(90, () => 1)))!
    const weeks = periodWeeks([a], '2026-11-14', '2026-12-13')
    expect(weeks.map((w) => [w.from, w.to, w.value])).toEqual([
      ['2026-11-14', '2026-11-15', 2],
      ['2026-11-16', '2026-11-22', 7],
      ['2026-11-23', '2026-11-29', 7],
      ['2026-11-30', '2026-12-06', 7],
      ['2026-12-07', '2026-12-13', 7],
    ])
    expect(weeks.map((w) => w.label)).toEqual(['14–15 nov', '16 nov', '23 nov', '30 nov', '7 dic'])
  })
  it('0 stays 0; no records is no bars', () => {
    const a = listingRecordFrom('A', raw(days(90, () => 0)))!
    expect(periodWeeks([a], '2026-12-07', '2026-12-13')).toEqual([{ from: '2026-12-07', to: '2026-12-13', label: '7 dic', value: 0 }])
    expect(periodWeeks([], '2026-12-07', '2026-12-13')).toEqual([])
  })
})

describe('opensByListing — «Las que más abrieron»', () => {
  it('each listing of the group with its opens of the period, most first; one with no record shows none', () => {
    const a = listingRecordFrom('A', raw(days(90, () => 1)))!
    const b = listingRecordFrom('B', raw(days(90, () => 2)))!
    expect(opensByListing(['A', 'B', 'C'], new Map([['A', a], ['B', b]]), '7')).toEqual([
      { id: 'B', seen: 14 }, { id: 'A', seen: 7 }, { id: 'C', seen: null },
    ])
  })
})

const row = (id: string, groupId: string | null, seen: number | null, photoKey: string | null = null): Row => ({
  id, status: 'active', asesorUid: null, price: null, operationType: null, propertyType: null, rentalDurationType: null,
  district: null, urbanizacion: null, photoKey, boosted: false, aTuCargo: false, groupId, version: 1,
  numbers: seen === null ? null : { from: '2026-11-14', to: '2026-12-13', totals: { shown: seen * 10, seen, saved: 0, whatsapp: 0 }, previous: null },
})

describe('groupCards — Grupos, inside the inmobiliaria’s 30 days', () => {
  it('each group: its listings, three photos, and its 30 days; groups + Sin grupo = the whole', () => {
    const rows = [row('A', 'g1', 3, 'pa'), row('B', 'g1', 5), row('C', 'g2', 1, 'pc'), row('D', null, 4), row('E', 'g1', null, 'pe'), row('F', 'g1', 0, 'pf'), row('G', 'g1', 0, 'pg')]
    const cards = groupCards([{ id: 'g1', name: 'Proyecto Los Ejidos', count: 9 }, { id: 'g2', name: 'Alquileres', count: 1 }, { id: 'g3', name: 'Vacío', count: 0 }], rows)
    expect(cards.map((c) => [c.id, c.count, c.shown, c.seen])).toEqual([['g1', 5, 80, 8], ['g2', 1, 10, 1], ['g3', 0, 0, 0]])
    expect(cards[0]!.photoKeys).toEqual(['pa', 'pe', 'pf'])
    const whole = rows.reduce((s, r) => s + (r.numbers?.totals.seen ?? 0), 0)
    const ungrouped = rows.filter((r) => !r.groupId).reduce((s, r) => s + (r.numbers?.totals.seen ?? 0), 0)
    expect(cards.reduce((s, c) => s + c.seen, 0) + ungrouped).toBe(whole)
  })
})
