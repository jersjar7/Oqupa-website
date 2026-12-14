// NEG-06 — Analítica General and Mapa: the rows the district, region and heat
// maps show. Only sums over what the server sent; a place gets its own row only
// when the server named it (3 people, AN-00); never finer than the screen.
import { describe, it, expect } from 'vitest'
import { districtRows, fillExpression, homesIn, lookedRows, provinceOf, provinceRows, rampIndex, trendCompare } from '../mapRows'
import type { Places } from '../types'
import { boxesByCode, focusBox, REGION_BOX } from '../mapView'

const okPlaces = (opens: { districts: Record<string, number>; away?: Record<string, number>; other: number; none: number }): Places => ({
  status: 'ok', n: 9, districts: Object.fromEntries(Object.keys(opens.districts).map((k) => [k, 3])), away: {}, since: '2026-11-01',
  opens: { away: {}, ...opens },
})

describe('districtRows — the four rows of the district map', () => {
  it('the concept\'s Sol del Norte: Piura 21, Castilla 12, Otros distritos 5, Sin ubicación 382 add up to 420', () => {
    const r = districtRows(okPlaces({ districts: { PE200104: 12, PE200101: 21 }, other: 5, none: 382 }))
    if (r.kind !== 'rows') throw new Error(r.kind)
    expect(r.rows.map((x) => [x.label, x.value, x.pct])).toEqual([['Piura', 21, 55], ['Castilla', 12, 32]])
    expect(r.other).toBe(5)
    expect(r.none).toBe(382)
    expect(r.located).toBe(38)
    expect(r.total).toBe(420)
    expect(r.shaded).toEqual({ PE200101: 21, PE200104: 12 })
  })

  it('no district with 3 people: no named row, the merged row and Sin ubicación still add up', () => {
    const r = districtRows({ status: 'too-few', n: 2, min: 3, opens: { districts: {}, away: {}, other: 2, none: 7 } })
    if (r.kind !== 'rows') throw new Error(r.kind)
    expect(r.rows).toEqual([])
    expect(r.total).toBe(9)
    expect(r.named).toBe(false)
  })

  it('outside Piura with 3 people is its own row, never shaded on the map', () => {
    const r = districtRows(okPlaces({ districts: {}, away: { 'Fuera de Piura': 4 }, other: 0, none: 1 }))
    if (r.kind !== 'rows') throw new Error(r.kind)
    expect(r.rows.map((x) => [x.key, x.label, x.value])).toEqual([['away:Fuera de Piura', 'Fuera de Piura', 4]])
    expect(r.shaded).toEqual({})
  })

  it('not recorded, or a record from before the rows existed: nothing to show (never people counted as opens)', () => {
    expect(districtRows({ status: 'not-recorded' }).kind).toBe('none')
    expect(districtRows(undefined).kind).toBe('none')
    expect(districtRows({ status: 'ok', n: 3, districts: { PE200104: 3 }, away: {}, since: '2026-11-01' }).kind).toBe('none')
  })

  it('0 stays 0: a district row is never dropped for being small, percentages of 0 located are 0', () => {
    const r = districtRows(okPlaces({ districts: {}, other: 0, none: 0 }))
    if (r.kind !== 'rows') throw new Error(r.kind)
    expect(r.total).toBe(0)
    expect(r.other).toBe(0)
  })
})

describe('provinceRows — Mapa · región, the same figures one level up', () => {
  it('Piura 21 + Castilla 12 = Provincia de Piura 33; Sullana its own province', () => {
    const r = districtRows(okPlaces({ districts: { PE200104: 12, PE200101: 21, PE200601: 4 }, other: 5, none: 382 }))
    if (r.kind !== 'rows') throw new Error(r.kind)
    const p = provinceRows(r)
    expect(p.rows.map((x) => [x.label, x.value, x.detail])).toEqual([
      ['Provincia de Piura', 33, 'Piura y Castilla'],
      ['Provincia de Sullana', 4, 'Sullana'],
    ])
    expect(p.other).toBe(5)
    expect(p.none).toBe(382)
    expect(p.total).toBe(r.total)
    expect(p.shaded).toEqual({ PE2001: 33, PE2006: 4 })
  })

  it('provinceOf reads the province from the district code (two districts are called Salitral)', () => {
    expect(provinceOf('PE200406')).toEqual({ code: 'PE2004', name: 'Morropón' })
    expect(provinceOf('PE200608')).toEqual({ code: 'PE2006', name: 'Sullana' })
    expect(provinceOf('XX')).toBeNull()
  })
})

describe('lookedRows — Mapa · calor', () => {
  it('districts most looked at first, at most five; the map shades every one the server sent', () => {
    const r = lookedRows({ status: 'ok', n: 200, districts: { PE200101: 88, PE200104: 49, PE200105: 20, PE200601: 10, PE200501: 9, PE200701: 3 } })
    if (r.kind !== 'rows') throw new Error(r.kind)
    expect(r.rows.map((x) => [x.label, x.value])).toEqual([['Piura', 88], ['Castilla', 49], ['Catacaos', 20], ['Sullana', 10], ['Paita', 9]])
    expect(Object.keys(r.shaded)).toHaveLength(6)
    expect(r.n).toBe(200)
  })
  it('too few or not recorded: nothing', () => {
    expect(lookedRows({ status: 'too-few', n: 4, min: 20 }).kind).toBe('thin')
    expect(lookedRows(undefined).kind).toBe('thin')
  })
})

describe('homesIn — "Tus propiedades ahí"', () => {
  it('counts the owner\'s listings whose district is the one named', () => {
    const ls = [{ district: 'Castilla' }, { district: 'castilla' }, { district: 'Piura' }, { district: null }]
    expect(homesIn(ls, 'PE200104')).toBe(2)
    expect(homesIn(ls, 'PE200105')).toBe(0)
  })
})

describe('rampIndex and fillExpression — shading', () => {
  it('five steps relative to the largest; the largest is the darkest, anything above 0 at least the lightest', () => {
    expect(rampIndex(21, 21)).toBe(4)
    expect(rampIndex(1, 21)).toBe(0)
    expect(rampIndex(12, 21)).toBe(2)
  })
  it('a Mapbox match expression on the district code, empty colour otherwise', () => {
    expect(fillExpression({ PE200101: 21, PE200104: 12 }, ['a', 'b', 'c', 'd', 'e'], 'x', 'district'))
      .toEqual(['match', ['get', 'ubigeo'], 'PE200101', 'e', 'PE200104', 'c', 'x'])
    expect(fillExpression({ PE2001: 3 }, ['a', 'b', 'c', 'd', 'e'], 'x', 'province'))
      .toEqual(['match', ['slice', ['get', 'ubigeo'], 0, 6], 'PE2001', 'e', 'x'])
    expect(fillExpression({}, ['a'], 'x', 'district')).toBe('x')
  })
})

describe('trendCompare — Las abrieron, por día, against the days before', () => {
  const series = { start: '2026-10-01', shown: Array(50).fill(2), seen: Array.from({ length: 50 }, (_, k) => k), contacts: Array(50).fill(0) }
  it('the previous days line up day by day when the series holds them', () => {
    const block = { from: '2026-11-04', to: '2026-11-19', previous: { shown: 0, seen: 0, contacts: 0, saved: 0, whatsapp: null } }
    const c = trendCompare(series, block)
    expect(c.points).toHaveLength(16)
    expect(c.points[0]).toEqual({ day: '2026-11-04', seen: 34, before: 18 })
    expect(c.compare).toBe(true)
  })
  it('no comparison when counting began inside the days before', () => {
    const block = { from: '2026-10-20', to: '2026-11-19', previous: null }
    const c = trendCompare(series, block)
    expect(c.compare).toBe(false)
    expect(c.points[0]).toEqual({ day: '2026-10-20', seen: 19, before: null })
  })
})

describe('focusBox — where the maps look', () => {
  const geo = {
    features: [
      { properties: { ubigeo: 'PE200101' }, geometry: { type: 'Polygon', coordinates: [[[-80.7, -5.2], [-80.6, -5.1], [-80.65, -5.25]]] } },
      { properties: { ubigeo: 'PE200104' }, geometry: { type: 'MultiPolygon', coordinates: [[[[-80.6, -5.2], [-80.4, -5.0], [-80.5, -5.3]]]] } },
      { properties: { ubigeo: 'PE200601' }, geometry: { type: 'Polygon', coordinates: [[[-80.8, -4.9], [-80.6, -4.8], [-80.7, -4.95]]] } },
    ],
  }
  const boxes = boxesByCode(geo)
  it('around the districts with a number', () => {
    expect(focusBox(boxes, ['PE200101', 'PE200104'])).toEqual([[-80.7, -5.3], [-80.4, -5.0]])
  })
  it('a province code covers its districts', () => {
    expect(focusBox(boxes, ['PE2001'])).toEqual([[-80.7, -5.3], [-80.4, -5.0]])
  })
  it('nothing shaded: the whole departamento', () => {
    expect(focusBox(boxes, [])).toEqual(REGION_BOX)
  })
})
