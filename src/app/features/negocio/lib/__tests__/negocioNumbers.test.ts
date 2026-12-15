// NEG-20 — the Resumen's and Propiedades' arithmetic: sums and slices of the
// server's numbers only; 0 stays 0; nothing made up for days not counted.
import { describe, it, expect } from 'vitest'
import {
  chipStatus, greeting, listingPeriod30, statusCounts, sumCounts, teamNumbersFrom, weeklyOpens,
} from '../negocioNumbers'

const period = (shown: number, seen: number, saved: number, whatsapp: number | null) => ({
  from: '2026-11-14', to: '2026-12-13', totals: { shown, seen, saved, whatsapp }, previous: null,
})

describe('teamNumbersFrom', () => {
  it('reads the 30 days, the series and when counting began', () => {
    const t = teamNumbersFrom('inmA', {
      today: '2026-12-14', dataTo: '2026-12-13', activeListings: 3,
      countingSince: { counts: '2026-11-05', whatsapp: '2026-12-01' },
      periods: { 30: period(120, 40, 3, 2) },
      series: { start: '2026-11-05', shown: [1, 2], seen: [0, 1] },
    })
    expect(t?.period30.totals).toEqual({ shown: 120, seen: 40, saved: 3, whatsapp: 2 })
    expect(t?.countingSince.whatsapp).toBe('2026-12-01')
    expect(t?.series?.seen).toEqual([0, 1])
  })
  it('a document without its 30 days is no page, never zeros', () => {
    expect(teamNumbersFrom('inmA', { periods: {} })).toBeNull()
    expect(teamNumbersFrom('inmA', null)).toBeNull()
  })
  it('WhatsApp not recorded stays null; 0 stays 0', () => {
    const t = teamNumbersFrom('inmA', { periods: { 30: period(0, 0, 0, null) } })
    expect(t?.period30.totals).toEqual({ shown: 0, seen: 0, saved: 0, whatsapp: null })
  })
})

describe('sumCounts — the rows add up to the Resumen', () => {
  it('adds the rows; a row with no record adds nothing', () => {
    const rows = [listingPeriod30({ periods: { 30: period(100, 30, 2, 1) } }), listingPeriod30({ periods: { 30: period(20, 10, 1, 1) } }), null]
    expect(sumCounts(rows.map((r) => r?.totals ?? null))).toEqual({ shown: 120, seen: 40, saved: 3, whatsapp: 2 })
  })
  it('WhatsApp stays null only when no row recorded it', () => {
    expect(sumCounts([{ shown: 1, seen: 0, saved: 0, whatsapp: null }]).whatsapp).toBeNull()
    expect(sumCounts([{ shown: 1, seen: 0, saved: 0, whatsapp: null }, { shown: 0, seen: 0, saved: 0, whatsapp: 0 }]).whatsapp).toBe(0)
  })
})

describe('weeklyOpens', () => {
  const series = (start: string, seen: number[]) => ({ start, shown: seen.map(() => 0), seen })
  it('seven-day weeks ending on the last counted day, newest last', () => {
    // 14 days, 1..14 opens: last week 8..14 = 77, the one before 1..7 = 28.
    const s = series('2026-11-30', Array.from({ length: 14 }, (_, i) => i + 1))
    const w = weeklyOpens(s, '2026-12-13')
    expect(w.map((x) => x.value)).toEqual([28, 77])
    expect(w.map((x) => [x.from, x.to])).toEqual([['2026-11-30', '2026-12-06'], ['2026-12-07', '2026-12-13']])
    expect(w[1]!.label).toBe('7 dic')
  })
  it('a week the series does not cover whole is left out (no false drop)', () => {
    const s = series('2026-12-03', Array.from({ length: 11 }, () => 2))
    expect(weeklyOpens(s, '2026-12-13').map((x) => x.from)).toEqual(['2026-12-07'])
  })
  it('a week with nothing opened is 0, and at most 8 weeks', () => {
    const s = series('2026-09-01', Array.from({ length: 104 }, () => 0))
    const w = weeklyOpens(s, '2026-12-13')
    expect(w).toHaveLength(8)
    expect(w.every((x) => x.value === 0)).toBe(true)
  })
  it('no series, no weeks', () => {
    expect(weeklyOpens(null, '2026-12-13')).toEqual([])
  })
})

describe('statuses', () => {
  it('Disponible, Pausada (an old «expired» too), Vendida, Alquilada', () => {
    expect(['active', 'deactivated', 'expired', 'sold', 'rented'].map((s) => chipStatus(s as never)))
      .toEqual(['available', 'paused', 'paused', 'sold', 'rented'])
  })
  it('counts per filter', () => {
    expect(statusCounts(['active', 'active', 'deactivated', 'sold'])).toEqual({ all: 4, available: 2, paused: 1, sold: 1, rented: 0 })
  })
})

describe('greeting', () => {
  it('in Lima time', () => {
    expect(greeting(new Date('2026-12-14T14:00:00Z'))).toBe('Buenos días') // 09:00 Lima
    expect(greeting(new Date('2026-12-14T20:00:00Z'))).toBe('Buenas tardes') // 15:00
    expect(greeting(new Date('2026-12-15T02:00:00Z'))).toBe('Buenas noches') // 21:00
  })
})
