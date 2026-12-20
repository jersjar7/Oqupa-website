// PE-06 (ADR-096, concept batch K: F4, F92–F94, B5, F53/F54, D22/D23) — the
// website's twin of the app's test/features/districts/national_district_choice_test.dart:
// the districts an asesor or an inmobiliaria works in, from every official
// district of Peru, kept by code; the limit of 65 stays across departamentos.
import { describe, it, expect, beforeAll } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { PeruPlaces, type PlacesJson } from '../peruPlaces'
import { NationalDistrictChoice, MAX_DISTRICTS, TOO_MANY, searchUrbanizaciones } from '../nationalDistricts'
import { isPeruDistrictCode, PERU_DISTRICT_CODE_COUNT } from '../peruDistrictCodes'

const PLACES = resolve(__dirname, '../../../../public/boundaries/lugares.json')
const json = JSON.parse(readFileSync(PLACES, 'utf8')) as PlacesJson
let n: NationalDistrictChoice
beforeAll(() => { n = new NationalDistrictChoice(PeruPlaces.fromJson(json)) })

const PIURA = 'PE200101'; const CASTILLA = 'PE200104'
const CAYMA = 'PE040103'; const YANAHUARA = 'PE040126'

describe('the levels (F4, F92, F94)', () => {
  it('opens on the province of the first district chosen, else Piura › Piura', () => {
    expect(n.startProvince([])).toBe('PE2001')
    expect(n.startProvince([CAYMA, PIURA])).toBe('PE0401')
  })
  it('the breadcrumb', () => {
    expect(n.crumbs(null)).toEqual(['Perú'])
    expect(n.crumbs('PE04')).toEqual(['Perú', 'Arequipa'])
    expect(n.crumbs('PE0401')).toEqual(['Perú', 'Arequipa', 'Arequipa'])
  })
  it('the 25 departamentos, alphabetical; those with districts chosen first', () => {
    expect(n.departments().slice(0, 4).map((d) => n.departmentName(d))).toEqual(['Amazonas', 'Áncash', 'Apurímac', 'Arequipa'])
    expect(n.departmentsChosen([CAYMA, PIURA, CASTILLA])).toEqual(['PE04', 'PE20'])
    expect(n.chosenIn('PE20', [CAYMA, PIURA, CASTILLA])).toBe('2 elegidos: Piura, Castilla')
  })
  it('a province\'s districts: Piura\'s city first; elsewhere alphabetical', () => {
    expect(n.districts('PE2001').slice(0, 3)).toEqual([PIURA, CASTILLA, 'PE200115'])
    expect(n.districts('PE0401').slice(0, 5).map((c) => n.name(c)))
      .toEqual(['Alto Selva Alegre', 'Arequipa', 'Cayma', 'Cerro Colorado', 'Characato'])
    expect(n.provinceHeader('PE0401', [CAYMA, YANAHUARA])).toBe('Provincia de Arequipa · 2 elegidos')
  })
})

describe('names, never confused', () => {
  it('provincia and departamento under every district', () => {
    expect(n.line(CASTILLA)).toBe('Piura, Piura')
    expect(n.line(CAYMA)).toBe('Arequipa, Arequipa')
  })
  it('the two Salitral by provincia', () => {
    expect(n.shortName('PE200406')).toBe('Salitral (Morropón)')
    expect(n.shortName('PE200608')).toBe('Salitral (Sullana)')
  })
  it('for the team, as the server\'s email', () => {
    expect(n.teamLabel(CAYMA)).toBe('Cayma (Arequipa)')
    expect(n.teamLabel('PE200608')).toBe('Salitral (Sullana, Piura)')
  })
  it('the field: names over the place', () => {
    expect(n.fieldLines([PIURA, CASTILLA])).toEqual({ names: 'Piura, Castilla', region: 'Piura, Piura' })
    expect(n.fieldLines([PIURA, CAYMA])).toEqual({ names: 'Piura, Cayma', region: 'Piura · Arequipa' })
    expect(n.fieldLines([])).toBeNull()
  })
  it('Elegidos across departamentos', () => {
    expect(n.acrossLine([PIURA, CASTILLA])).toBeNull()
    expect(n.acrossLine([PIURA, CASTILLA, CAYMA, YANAHUARA]))
      .toBe('Elegidos: Piura y Castilla (Piura) · Cayma y Yanahuara (Arequipa)')
  })
})

describe('the search', () => {
  it('«miraflores»: the four official districts, each with its place', () => {
    const found = n.search('miraflores').filter((c) => n.name(c) === 'Miraflores')
    expect(new Set(found.map((c) => n.line(c)))).toEqual(new Set(['Lima, Lima', 'Arequipa, Arequipa', 'Yauyos, Lima', 'Huamalíes, Huánuco']))
  })
  it('FIX-Q-w-dist (F93): the districts named exactly «Miraflores» come first, then the longer names', () => {
    const names = n.search('miraflores').map((c) => n.name(c))
    expect(names.slice(0, 4)).toEqual(['Miraflores', 'Miraflores', 'Miraflores', 'Miraflores'])
    expect(names.slice(4)).toContain('San Juan de Miraflores')
    expect(names.slice(4)).not.toContain('Miraflores')
  })
  it('an urbanización answers with its district: Urb. Miraflores is Castilla', () => {
    expect(searchUrbanizaciones('miraflores')[0]).toEqual({ district: CASTILLA, urbanizacion: 'Miraflores' })
    expect(searchUrbanizaciones('urb. el chipe')[0]).toEqual({ district: PIURA, urbanizacion: 'El Chipe' })
    expect(searchUrbanizaciones('los ejidps')).toEqual([])
  })
  it('nearest a point first (Publicar\'s fallback)', () => {
    const near = n.nearest(-12.1255, -77.0294)
    expect(near.length).toBe(20)
    expect(near.slice(0, 5)).toContain('PE150122')
  })
})

describe('the limit and the codes', () => {
  it('65 across departamentos; a 66th refused', () => {
    const piura = n.provinces('PE20').flatMap((p) => n.districts(p))
    expect(piura.length).toBe(65)
    expect(n.toggle(piura, CAYMA)).toBeNull()
    expect(n.toggle([PIURA], CAYMA)).toEqual([PIURA, CAYMA])
    expect(MAX_DISTRICTS).toBe(65)
    expect(TOO_MANY).toBe('Elige hasta 65 distritos.')
  })
  it('the official codes without the file, the same as the index', () => {
    expect(PERU_DISTRICT_CODE_COUNT).toBe(Object.keys(json.distritos).length)
    expect(Object.keys(json.distritos).every(isPeruDistrictCode)).toBe(true)
    expect(isPeruDistrictCode('PE209999')).toBe(false)
    expect(isPeruDistrictCode('Castilla')).toBe(false)
  })
})
