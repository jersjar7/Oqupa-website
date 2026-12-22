// NEG-28 — the price on the review step: the total with IGV inside (ADR-077), the same for a company with RUC and a person.
import { describe, it, expect } from 'vitest'
import { totalCents, seatsLine, usdText, MIN_SEATS, MAX_SEATS, clampSeats } from '../price'

describe('Negocio price', () => {
  it('is US$ 9.99 for the first asesor and US$ 2.99 for each one more, the whole total', () => {
    expect(totalCents(1)).toBe(999)
    expect(totalCents(2)).toBe(1298)
    expect(totalCents(5)).toBe(2195)
    expect(totalCents(200)).toBe(999 + 199 * 299)
  })
  it('reads as US$ with two decimals', () => {
    expect(usdText(2195)).toBe('US$ 21.95')
    expect(usdText(999)).toBe('US$ 9.99')
  })
  it('says the asesores in the singular for one', () => {
    expect(seatsLine(1)).toBe('1 asesor · oportunidades y analítica')
    expect(seatsLine(5)).toBe('5 asesores · oportunidades y analítica')
  })
  it('keeps the number between 1 and 200 (the server\'s ceiling)', () => {
    expect([MIN_SEATS, MAX_SEATS]).toEqual([1, 200])
    expect(clampSeats(0)).toBe(1)
    expect(clampSeats(999)).toBe(200)
    expect(clampSeats(7)).toBe(7)
    expect(clampSeats(NaN)).toBe(1)
  })
})
