// NEG-11 — the districts an inmobiliaria works in: the official 65 of the
// departamento de Piura, stored as their codes (the same codes the server and
// the Analítica maps use).
import { describe, it, expect } from 'vitest'
import {
  DISTRICT_GROUPS, OFFICIAL_DISTRICTS, countLabel, districtLabel, matchDistricts, namesOf,
} from '../officialDistricts'

describe('the official list', () => {
  it('has the 65 districts, each code once', () => {
    expect(OFFICIAL_DISTRICTS).toHaveLength(65)
    expect(new Set(OFFICIAL_DISTRICTS.map((d) => d.code)).size).toBe(65)
    for (const d of OFFICIAL_DISTRICTS) expect(d.code).toMatch(/^PE20\d{4}$/)
  })

  it('groups them by the 8 provinces, Piura first, Piura city then Castilla and Veintiséis de Octubre first', () => {
    expect(DISTRICT_GROUPS.map((g) => g.province)).toEqual([
      'Piura', 'Sullana', 'Paita', 'Talara', 'Sechura', 'Morropón', 'Ayabaca', 'Huancabamba',
    ])
    expect(DISTRICT_GROUPS[0]!.districts.slice(0, 3).map((d) => d.name)).toEqual(['Piura', 'Castilla', 'Veintiséis de Octubre'])
    expect(DISTRICT_GROUPS.reduce((n, g) => n + g.districts.length, 0)).toBe(65)
  })

  it('each province starts with its capital, then the rest in alphabetical order', () => {
    const sullana = DISTRICT_GROUPS.find((g) => g.province === 'Sullana')!
    expect(sullana.districts[0]!.name).toBe('Sullana')
    const rest = sullana.districts.slice(1).map((d) => d.name)
    expect(rest).toEqual([...rest].sort((a, b) => a.localeCompare(b, 'es')))
  })

  it('Salitral is two districts, one in Morropón and one in Sullana', () => {
    const salitral = OFFICIAL_DISTRICTS.filter((d) => d.name === 'Salitral')
    expect(salitral.map((d) => d.province).sort()).toEqual(['Morropón', 'Sullana'])
  })
})

describe('matchDistricts — the search box', () => {
  it('ignores accents and capitals', () => {
    expect(matchDistricts('veintiseis').map((d) => d.name)).toEqual(['Veintiséis de Octubre'])
    expect(matchDistricts('COLAN').map((d) => d.name)).toEqual(['Colán'])
  })

  it('finds by the start of any word', () => {
    expect(matchDistricts('octubre').map((d) => d.name)).toEqual(['Veintiséis de Octubre'])
  })

  it('a province name finds its districts', () => {
    expect(matchDistricts('talara').length).toBe(6)
  })

  it('empty: nothing (the list shows the groups instead)', () => {
    expect(matchDistricts('  ')).toEqual([])
  })
})

describe('labels', () => {
  it('names in the order chosen; Salitral says its province', () => {
    expect(namesOf(['PE200104', 'PE200101'])).toEqual(['Castilla', 'Piura'])
    const salitralSullana = OFFICIAL_DISTRICTS.find((d) => d.name === 'Salitral' && d.province === 'Sullana')!
    expect(districtLabel(salitralSullana.code)).toBe('Salitral (Sullana)')
  })

  it('an unknown code is left out', () => {
    expect(namesOf(['PE999999', 'PE200101'])).toEqual(['Piura'])
  })

  it('counts', () => {
    expect(countLabel(1)).toBe('1 distrito')
    expect(countLabel(3)).toBe('3 distritos')
  })
})
