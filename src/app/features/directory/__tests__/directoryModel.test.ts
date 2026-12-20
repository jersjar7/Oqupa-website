import { describe, it, expect } from 'vitest'
import { parseListAnswer, operacionesLabel, inmLine, asesorWhere, listRequest, followKey, pageTitle } from '../directoryModel'

const inm = { kind: 'inmobiliaria', id: 'abc1', nombre: 'Casa Piura', path: '/casa-piura', logoKey: null, verificada: true,
  distritos: ['Piura'], propiedades: 18, asesores: 3, operaciones: ['alquiler'], portadas: ['a.webp', 'b.webp', 'c.webp', 'd.webp'] }
const ase = { kind: 'asesor', id: 'u1', nombre: 'Miguel Castro', path: '/a/miguel', photoKey: null, inmobiliaria: null, independiente: true, propiedades: 7 }

describe('parseListAnswer', () => {
  it('reads the server shape and caps the pictures at three', () => {
    const a = parseListAnswer({ items: [inm, ase], total: 24, restantes: 19, siguiente: 'x', totales: { inmobiliarias: 24, asesores: 61 } })!
    expect(a.items).toHaveLength(2)
    expect((a.items[0] as { portadas: string[] }).portadas).toHaveLength(3)
    expect(a.restantes).toBe(19)
    expect(a.totales).toEqual({ inmobiliarias: 24, asesores: 61 })
  })
  it('drops a card with an outside or odd page address', () => {
    const a = parseListAnswer({ items: [{ ...inm, path: 'https://evil.example' }, { ...ase, path: '//evil.example' }, ase], total: 1, restantes: 0, siguiente: null, totales: {} })!
    expect(a.items).toHaveLength(1)
  })
  it('is null when it is not a list', () => {
    expect(parseListAnswer({ results: [] })).toBeNull()
    expect(parseListAnswer(null)).toBeNull()
  })
})

describe('words', () => {
  it('says the operations as drawn', () => {
    expect(operacionesLabel(['venta', 'alquiler'])).toBe('Venta y alquiler')
    expect(operacionesLabel(['venta'])).toBe('Venta')
    expect(operacionesLabel(['alquiler'])).toBe('Alquiler')
    expect(operacionesLabel([])).toBe('')
  })
  it('counts as drawn, one in the singular', () => {
    const c = parseListAnswer({ items: [inm], total: 1, restantes: 0, siguiente: null, totales: {} })!.items[0] as never
    expect(inmLine(c)).toBe('18 propiedades · 3 asesores')
    expect(inmLine({ ...(c as object), propiedades: 1, asesores: 1 } as never)).toBe('1 propiedad · 1 asesor')
  })
  it('names an asesor without a company Independiente', () => {
    expect(asesorWhere(ase as never)).toBe('Independiente')
    expect(asesorWhere({ ...ase, independiente: false, inmobiliaria: 'Sol del Norte' } as never)).toBe('Sol del Norte')
  })
  it('titles', () => { expect(pageTitle('asesores', 'Piura')).toBe('Asesores en Piura') })
})

describe('listRequest', () => {
  it('sends only the filters of the tab', () => {
    expect(listRequest({ tab: 'inmobiliarias', departamento: 'PE20', operacion: 'venta', verificada: true, independientes: true })).toEqual(
      { mode: 'list', tab: 'inmobiliarias', limit: 12, departamento: 'PE20', operacion: 'venta', verificada: true })
    expect(listRequest({ tab: 'asesores', departamento: 'PE20', independientes: true, operacion: 'venta' }, 'cur')).toEqual(
      { mode: 'list', tab: 'asesores', limit: 12, departamento: 'PE20', independientes: true, after: 'cur' })
  })
})

describe('follow key', () => {
  it('inm_ for an inmobiliaria, the uid for an asesor', () => {
    expect(followKey(inm as never)).toBe('inm_abc1')
    expect(followKey(ase as never)).toBe('u1')
  })
})
