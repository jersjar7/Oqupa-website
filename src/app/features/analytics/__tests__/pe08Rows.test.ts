// PE-08 (ADR-096) — «Desde dónde las abrieron» in three parts and the maps framed on the departamento.
import { describe, it, expect } from 'vitest'
import { departmentMarket, lookedRowsNational, nationalRows, peruShaded, placeNamesFrom } from '../pe08Rows'
import { districtNameOf } from '@/lib/districtCodes'
import type { Market, Places } from '../types'

const names = placeNamesFrom({
  districtName: (c: string) => ({ PE130101: 'Trujillo', PE150122: 'Miraflores' } as Record<string, string>)[c] ?? null,
  departmentName: (c: string) => ({ PE13: 'La Libertad', PE15: 'Lima', PE20: 'Piura', PE14: 'Lambayeque' } as Record<string, string>)[c] ?? null,
})

const places = (national: Record<string, unknown>): Places => ({
  status: 'ok', n: 20, districts: {}, away: {}, since: '2026-11-01', national,
} as unknown as Places)

const piura = places({
  frame: 'PE20', districts: { PE200101: 20, PE200104: 12 }, otherDistricts: 3, departments: { PE15: 4 }, otherDepartments: 3, abroad: 3, away: {},
  opens: { districts: { PE200101: 45, PE200104: 30 }, otherDistricts: 2, departments: { PE15: 9, PE14: 3 }, otherDepartments: 2, abroad: 2, away: {}, none: 327 },
})

describe('names', () => {
  it('Piura names come from the site\'s own list; other places from the national index', () => {
    expect(names.district('PE200104')).toBe('Castilla')
    expect(names.district('PE130101')).toBe('Trujillo')
    expect(names.district('PE999999')).toBeNull()
    expect(districtNameOf('PE200104')).toBe('Castilla')
  })
})

describe('nationalRows', () => {
  it('Piura: the districts of Piura, then the rest of Peru by departamento, then outside Peru; the rows add up to Las abrieron', () => {
    const r = nationalRows(piura, names, 420)
    expect(r.kind).toBe('rows')
    if (r.kind !== 'rows' || !r.national) throw new Error('no national')
    expect(r.national.frame).toBe('PE20')
    expect(r.national.frameName).toBe('Piura')
    expect(r.rows.map((x) => [x.label, x.value])).toEqual([['Piura', 45], ['Castilla', 30]])
    expect(r.other).toBe(2)
    expect(r.national.departments.map((x) => [x.label, x.value])).toEqual([['Lima', 9], ['Lambayeque', 3]])
    expect(r.national.otherDepartments).toBe(2)
    expect(r.national.abroad).toBe(2)
    expect(r.none).toBe(327)
    expect(r.located).toBe(45 + 30 + 2 + 9 + 3 + 2 + 2)
    expect(r.total).toBe(420)
    expect(r.shaded).toEqual({ PE200101: 45, PE200104: 30 })
  })

  it('a Trujillo listing is framed on La Libertad; Lima shows as the Lima departamento', () => {
    const t = places({
      frame: 'PE13', districts: { PE130101: 5 }, otherDistricts: 0, departments: { PE15: 4 }, otherDepartments: 0, abroad: 0, away: {},
      opens: { districts: { PE130101: 11 }, otherDistricts: 0, departments: { PE15: 6 }, otherDepartments: 0, abroad: 0, away: {}, none: 3 },
    })
    const r = nationalRows(t, names, 20)
    if (r.kind !== 'rows' || !r.national) throw new Error('no national')
    expect(r.national.frameName).toBe('La Libertad')
    expect(r.rows.map((x) => x.label)).toEqual(['Trujillo'])
    expect(r.national.departments.map((x) => x.label)).toEqual(['Lima'])
    expect(r.shaded).toEqual({ PE130101: 11 })
  })

  it('a record without the three parts (before PE-08) reads as before: no national', () => {
    const old = { status: 'ok', n: 3, districts: { PE200104: 3 }, away: {}, since: 'x', opens: { districts: { PE200104: 3 }, away: {}, other: 0, none: 1 } } as unknown as Places
    const r = nationalRows(old, names, 4)
    expect(r.kind).toBe('none')
  })

  it('the old apps\' «Fuera de Piura» keeps its true name, never «Fuera del Perú»', () => {
    const legacy = places({ frame: 'PE20', districts: {}, otherDistricts: 0, departments: {}, otherDepartments: 0, abroad: 0, away: { 'Fuera de Piura': 3 },
      opens: { districts: {}, otherDistricts: 0, departments: {}, otherDepartments: 0, abroad: 0, away: { 'Fuera de Piura': 3 }, none: 1 } })
    const r = nationalRows(legacy, names, 4)
    if (r.kind !== 'rows' || !r.national) throw new Error('no national')
    expect(r.national.away).toEqual([{ key: 'away:Fuera de Piura', label: 'Fuera de Piura', value: 3, pct: 100 }])
  })
})

describe('peruShaded — the «Perú» map', () => {
  it('the framed departamento carries its districts\' opens; the others their line; the merged row stays uncoloured', () => {
    const r = nationalRows(piura, names, 420)
    if (r.kind !== 'rows') throw new Error()
    expect(peruShaded(r)).toEqual({ PE20: 77, PE15: 9, PE14: 3 })
  })
})

describe('lookedRowsNational — Calor framed on the departamento', () => {
  it('only the districts of the framed departamento', () => {
    const rows = lookedRowsNational({ status: 'ok', n: 100, districts: { PE200101: 50, PE150122: 40, PE200104: 10 } }, names, 'PE20')
    if (rows.kind !== 'rows') throw new Error()
    expect(Object.keys(rows.shaded).sort()).toEqual(['PE200101', 'PE200104'])
  })
})

describe('departmentMarket — Mercado by departamento', () => {
  const side = (homes: number) => ({ status: 'ok' as const, homes, newListings: 1, pricePerM2: { status: 'ok' as const, median: 500 }, daysToClose: { status: 'too-few' as const } })
  const market = {
    status: 'ok', day: '2026-12-18', newListingsWindow: null, closesWindow: null, thresholds: { homes: 5, accounts: 3 },
    districts: {
      PE200101: { name: 'Piura', venta: side(168), alquiler: { status: 'too-few' } },
      PE130101: { name: 'Trujillo', venta: { status: 'too-few' }, alquiler: { status: 'too-few' } },
    },
  } as unknown as Market

  it('Piura shows its districts; La Libertad, with no district over the floor, says «Necesitamos más datos»', () => {
    const p = departmentMarket(market, 'PE20', 'venta')
    expect(p.kind).toBe('rows')
    const l = departmentMarket(market, 'PE13', 'venta')
    expect(l.kind).toBe('thin')
    expect(departmentMarket(market, 'PE15', 'venta').kind).toBe('thin')
  })
})
