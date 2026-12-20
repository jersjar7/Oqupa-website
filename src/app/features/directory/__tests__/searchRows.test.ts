import { describe, it, expect } from 'vitest'
import { peopleRows, withGroups, PEOPLE_GROUP } from '../searchRows'

describe('searchRows', () => {
  it('turns people into rows that open their page, with no property count', () => {
    const { rows, paths } = peopleRows([
      { kind: 'inmobiliaria', nombre: 'Sol del Norte', path: '/sol-del-norte' },
      { kind: 'asesor', nombre: 'Lucía Paredes', path: '/a/lucia', inmobiliaria: 'Sol del Norte' },
      { kind: 'asesor', nombre: 'Miguel Castro', path: '/a/miguel' },
    ])
    expect(rows.map((r) => r.subtitle)).toEqual(['Inmobiliaria', 'Asesor · Sol del Norte', 'Asesor'])
    expect(rows.every((r) => r.group === PEOPLE_GROUP && !/propiedad/.test(r.subtitle ?? ''))).toBe(true)
    expect(paths.get(rows[1]!.id)).toBe('/a/lucia')
  })
  it('headings only appear when people are there', () => {
    const z = [{ id: 'z', kind: 'zone' as const, title: 'Castilla' }]
    expect(withGroups(z, [])).toEqual(z)
    const { rows } = peopleRows([{ kind: 'inmobiliaria', nombre: 'A', path: '/a-b' }])
    expect(withGroups(z, rows)[0]!.group).toBe('Zonas')
  })
})
