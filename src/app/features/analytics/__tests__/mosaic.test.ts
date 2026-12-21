import { describe, expect, it } from 'vitest'
import type { OwnerListing } from '../types'
import {
  chartGeometry, savedShort, dayName, noCompareLine, oneInLine, openedOfHundred, perDayLine, specsLine, topListings, weekTop,
} from '../mosaic'

const listing = (id: string, seen7: number, seen30: number, extra: Partial<OwnerListing> = {}): OwnerListing => ({
  id, name: `Casa ${id}`, sub: 'Venta · 3 hab. · 240 m²', propertyType: 'casa', operationType: 'venta', status: 'active',
  district: null, publishedDay: null, daysPublished: null, photoCount: 1, photoKey: `k-${id}`, saves: 0,
  totals: { '7': { shown: 10, seen: seen7, contacts: 0 }, '30': { shown: 40, seen: seen30, contacts: 0 }, '90': { shown: 40, seen: seen30, contacts: 0 } },
  seen: [], note: { kind: 'ok' }, ...extra,
})

describe('dayName', () => {
  it('says the weekday in Spanish with the short date', () => {
    expect(dayName('2026-11-27')).toBe('viernes 27 nov')
    expect(dayName('2026-12-06')).toBe('domingo 6 dic')
  })
})

describe('perDayLine', () => {
  const pts = (xs: number[]) => xs.map((seen, i) => ({ day: `2026-11-${String(10 + i).padStart(2, '0')}`, seen }))
  it('names the average and the busiest day', () => {
    expect(perDayLine(pts([10, 20, 12, 14]), 56)).toBe('Unas 14 al día; el día con más fue el miércoles 11 nov, con 20.')
  })
  it('says nobody opened it when every day is zero', () => {
    expect(perDayLine(pts([0, 0, 0]), 0)).toBe('Ningún día las abrieron en estos días.')
  })
  it('says less than one a day, never a rounded zero', () => {
    expect(perDayLine(pts([1, 0, 0, 0, 0, 0, 0, 0, 0, 0]), 1)).toMatch(/^Menos de 1 al día; el día con más fue .*, con 1\.$/)
  })
  it('is null without days', () => {
    expect(perDayLine([], 0)).toBeNull()
  })
})

describe('oneInLine', () => {
  it('says one in every N, rounded', () => {
    expect(oneInLine(420, 31, 'whatsapp')).toBe('1 de cada 14 veces que las abrieron, alguien tocó WhatsApp para escribirte.')
    expect(oneInLine(420, 58, 'saved')).toBe('De cada 7 veces que las abrieron, 1 terminó en Guardados.')
  })
  it('says nobody when the count is a real zero', () => {
    expect(oneInLine(420, 0, 'whatsapp')).toBe('Nadie tocó WhatsApp en estos días.')
    expect(oneInLine(420, 0, 'saved')).toBe('Nadie las guardó en estos días.')
  })
  it('says more than half when it rounds to one', () => {
    expect(oneInLine(10, 8, 'saved')).toBe('Más de la mitad de las veces que las abrieron, terminó en Guardados.')
  })
})

describe('savedShort', () => {
  it('is the phone card line', () => {
    expect(savedShort(420, 58)).toBe('1 de cada 7 veces que las abrieron.')
    expect(savedShort(420, 0)).toBeNull()
  })
})

describe('openedOfHundred', () => {
  it('rounds to a whole number per 100 shown', () => {
    expect(openedOfHundred(6200, 420)).toBe(7)
  })
  it('is null when nothing was shown, and never over 100', () => {
    expect(openedOfHundred(0, 0)).toBeNull()
    expect(openedOfHundred(2, 10)).toBeNull()
  })
})

describe('noCompareLine', () => {
  it('says counting began, once', () => {
    expect(noCompareLine('30', '2026-11-05')).toBe('Contamos desde el 5 nov, así que aún no hay un mes anterior con qué comparar.')
    expect(noCompareLine('7', '2026-11-05')).toBe('Contamos desde el 5 nov, así que aún no hay una semana anterior con qué comparar.')
  })
  it('is null without a counting day', () => {
    expect(noCompareLine('30', null)).toBeNull()
  })
})

describe('weekTop and topListings', () => {
  const list = [listing('a', 5, 50), listing('b', 21, 64), listing('c', 21, 30)]
  it('picks the most opened this week, the first on a tie', () => {
    expect(weekTop(list)?.id).toBe('b')
  })
  it('is null when nobody opened any this week', () => {
    expect(weekTop([listing('a', 0, 5)])).toBeNull()
  })
  it('ranks by the period, most opened first, leaving out the ones with no opens', () => {
    expect(topListings([...list, listing('z', 0, 0)], '30', 5).map((l) => l.id)).toEqual(['b', 'a', 'c'])
    expect(topListings(list, '30', 2).map((l) => l.id)).toEqual(['b', 'a'])
  })
})

describe('specsLine', () => {
  it('drops the operation and keeps the real facts', () => {
    expect(specsLine('Venta · 3 hab. · 240 m²')).toBe('3 hab. · 240 m²')
    expect(specsLine('Alquiler')).toBe('')
  })
})

describe('chartGeometry', () => {
  it('puts the highest day near the top and zero at the bottom, no scale drawn', () => {
    const g = chartGeometry([0, 10, 20])
    expect(g.points.map((p) => Math.round(p.x))).toEqual([0, 50, 100])
    expect(g.points[2]!.y).toBeLessThan(g.points[1]!.y)
    expect(g.points[0]!.y).toBeGreaterThan(g.points[1]!.y)
    expect(g.peak).toBe(2)
  })
  it('does not divide by zero when every day is zero', () => {
    const g = chartGeometry([0, 0, 0])
    expect(g.points.every((p) => Number.isFinite(p.y))).toBe(true)
  })
  it('builds a line path and a closed area path', () => {
    const g = chartGeometry([3, 5, 4, 8])
    expect(g.line.startsWith('M')).toBe(true)
    expect(g.area.endsWith('Z')).toBe(true)
  })
})
