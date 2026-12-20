import { describe, it, expect } from 'vitest'
import { compactTileLine, phoneInmLine, PHONE_DIRECTORY_SUBTITLE, BUSCAR_PATH } from '../phoneDirectory'

describe('VAR-16 words', () => {
  it('tile line 2 is the drawn «42 propiedades · Piura»', () => {
    expect(phoneInmLine({ propiedades: 42, distritos: ['Piura'] })).toBe('42 propiedades · Piura')
    expect(phoneInmLine({ propiedades: 1, distritos: [] })).toBe('1 propiedad')
    expect(phoneInmLine({ propiedades: 3, distritos: ['Castilla', 'Catacaos'] })).toBe('3 propiedades · Castilla · Catacaos')
  })
  it('the small saved card says the type and the place only', () => {
    expect(compactTileLine('Casa', 'Los Ejidos, Piura')).toBe('Casa · Los Ejidos')
    expect(compactTileLine('Depto.', '')).toBe('Depto.')
  })
  it('the drawn subtitle and path', () => {
    expect(PHONE_DIRECTORY_SUBTITLE).toBe('Todas las que publican en Oqupa.')
    expect(BUSCAR_PATH).toBe('/buscar')
  })
})
