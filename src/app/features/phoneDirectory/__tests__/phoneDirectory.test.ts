import { describe, it, expect } from 'vitest'
import { compactPrice, compactTileLine, phoneInmLine, PHONE_DIRECTORY_SUBTITLE, BUSCAR_PATH } from '../phoneDirectory'

describe('VAR-16 words', () => {
  it('tile line 2 is the drawn «42 propiedades · Piura»', () => {
    expect(phoneInmLine({ propiedades: 42, distritos: ['Piura'] })).toBe('42 propiedades · Piura')
    expect(phoneInmLine({ propiedades: 1, distritos: [] })).toBe('1 propiedad')
    expect(phoneInmLine({ propiedades: 3, distritos: ['Castilla', 'Catacaos'] })).toBe('3 propiedades · Castilla · Catacaos')
  })
  it('the small saved card says the type and the place only', () => {
    expect(compactTileLine('Casa', 'Los Ejidos, Piura')).toBe('Casa · Los Ejidos')
    expect(compactTileLine('Departamento', 'Santa Isabel, Piura')).toBe('Depto. · Santa Isabel')
    expect(compactTileLine('Terreno', '')).toBe('Terreno')
  })
  it('the price of the small card is short: US$ 182k, S/ 2,200/mes', () => {
    expect(compactPrice('Desde US$ 182,000')).toBe('Desde US$ 182k')
    expect(compactPrice('US$ 320,000')).toBe('US$ 320k')
    expect(compactPrice('S/ 2,200 al mes')).toBe('S/ 2,200/mes')
    expect(compactPrice('US$ 96,500')).toBe('US$ 96,500')
  })
  it('the drawn subtitle and path', () => {
    expect(PHONE_DIRECTORY_SUBTITLE).toBe('Todas las que publican en Oqupa.')
    expect(BUSCAR_PATH).toBe('/buscar')
  })
})
