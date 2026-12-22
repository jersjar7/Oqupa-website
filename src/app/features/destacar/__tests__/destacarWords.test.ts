import { describe, it, expect } from 'vitest'
import { reviewTitle, doneTitle, untilLine, subtitleOf } from '../destacarWords'

describe('Destacar words (E13 / E15)', () => {
  it('names the property by its type', () => {
    expect(reviewTitle('casa')).toBe('Destacar tu casa')
    expect(reviewTitle('departamento')).toBe('Destacar tu departamento')
    expect(reviewTitle('local')).toBe('Destacar tu local comercial')
    expect(reviewTitle(undefined)).toBe('Destacar tu propiedad')
  })
  it('says destacada or destacado to agree with the noun', () => {
    expect(doneTitle('casa')).toBe('Tu casa está destacada')
    expect(doneTitle('oficina')).toBe('Tu oficina está destacada')
    expect(doneTitle('departamento')).toBe('Tu departamento está destacado')
    expect(doneTitle('terreno')).toBe('Tu terreno está destacado')
    expect(doneTitle(undefined)).toBe('Tu propiedad está destacada')
  })
  it('writes the end day as «Hasta el 7 de enero.», in Lima time, with the year only when it is another year', () => {
    const now = new Date('2026-12-22T12:00:00Z')
    expect(untilLine(new Date('2027-01-07T15:00:00Z'), new Date('2026-12-22T12:00:00Z'))).toBe('Hasta el 7 de enero de 2027.')
    expect(untilLine(new Date('2026-12-30T15:00:00Z'), now)).toBe('Hasta el 30 de diciembre.')
    // 2027-01-08 03:00 UTC is still 7 January in Lima (UTC-5)
    expect(untilLine(new Date('2027-01-08T03:00:00Z'), new Date('2027-01-02T00:00:00Z'))).toBe('Hasta el 7 de enero.')
  })
  it('writes «Casa en Castilla · US$ 96,000»', () => {
    expect(subtitleOf({ propertyType: 'casa', distrito: 'Castilla', price: 96000, currency: 'USD', operationType: 'venta' })).toBe('Casa en Castilla · US$ 96,000')
    expect(subtitleOf({ propertyType: 'departamento', distrito: 'Piura', price: 950, currency: 'PEN', operationType: 'alquiler' })).toBe('Departamento en Piura · S/. 950 /mes')
    expect(subtitleOf({ propertyType: 'casa', distrito: '', price: 96000, currency: 'USD', operationType: 'venta' })).toBe('Casa · US$ 96,000')
  })
})
