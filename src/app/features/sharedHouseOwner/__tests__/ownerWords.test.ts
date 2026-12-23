import { describe, expect, it } from 'vitest'
import {
  askAgainLine, deadlineLine, limaDayWords, offeredBySubtitle, reservedWholeToast,
  stillReservedBody, stillReservedSummary, wholeHouseReservedLine, wholeHouse,
} from '../ownerWords'

describe('PUB-41 owner words', () => {
  it('names a day in Lima, not in UTC', () => {
    // 2026-12-24 02:00 UTC is still 23 December in Lima.
    expect(limaDayWords(new Date('2026-12-24T02:00:00Z'))).toBe('23 de diciembre')
  })
  it('says the deadline, or nothing when it is unknown', () => {
    expect(deadlineLine(new Date('2026-12-23T15:00:00Z'))).toBe('Si no confirmas antes del 23 de diciembre, se desactiva.')
    expect(deadlineLine(null)).toBeNull()
    expect(deadlineLine(new Date('nope'))).toBeNull()
    expect(askAgainLine(new Date('2026-12-30T15:00:00Z'))).toBe('Te preguntamos de nuevo el 30 de diciembre')
  })
  it('agrees the number of asesores', () => {
    expect(offeredBySubtitle(2)).toBe('Ya la ofrecen 2 asesores en Oqupa.')
    expect(offeredBySubtitle(1)).toBe('Ya la ofrece 1 asesor en Oqupa.')
    expect(offeredBySubtitle(0)).toBe('Ya la ofrecen en Oqupa.')
  })
  it('agrees the whole-house words with the property', () => {
    expect(wholeHouse('Departamento', 'm')).toBe('Todo el departamento')
    expect(wholeHouse('casa', 'f')).toBe('Toda la casa')
    expect(wholeHouseReservedLine('departamento', 'm')).toBe('Todo el departamento: nadie recibe contactos nuevos')
    expect(stillReservedBody('departamento', 'm')).toBe('Vale para todo el departamento. Sin respuesta dos veces seguidas, la reserva termina.')
  })
  it('tells the others in the toast', () => {
    expect(reservedWholeToast('departamento', 'm', ['Rosa'])).toBe('Reservaste todo el departamento. Le avisamos a Rosa.')
    expect(reservedWholeToast('casa', 'f', [])).toBe('Reservaste toda la casa.')
    expect(reservedWholeToast('casa', 'f', ['Rosa', 'Luis'])).toBe('Reservaste toda la casa. Les avisamos a Rosa y Luis.')
    expect(reservedWholeToast('casa', 'f', ['a', 'b', 'c'])).toBe('Reservaste toda la casa. Les avisamos a los demás.')
  })
  it('writes the still-reserved summary', () => {
    expect(stillReservedSummary({ propertyWord: 'departamento', place: 'Castilla', price: 'S/ 950 al mes', since: new Date('2026-12-16T15:00:00Z'), gender: 'm' }))
      .toBe('Departamento en Castilla · S/\u00a0950\u00a0al\u00a0mes · reservado desde el 16 de diciembre') // the price never breaks across lines
    expect(stillReservedSummary({ propertyWord: 'casa', place: '', price: null, since: null, gender: 'f' })).toBe('Casa')
  })
})
