// PUB-05: the words and the plazo bar of the bandeja.
import { describe, it, expect } from 'vitest'
import { shortDay, longDay, plazo, typeOf, money, URGENT_DAYS } from '../libroFormat'

describe('dates, in Spanish', () => {
  it('short and long', () => {
    expect(shortDay('2026-12-31')).toBe('31 dic')
    expect(shortDay('2027-01-05')).toBe('5 ene')
    expect(shortDay('2026-09-01')).toBe('1 set')
    expect(longDay('2026-12-08')).toBe('8 de diciembre de 2026')
    expect(shortDay('nope')).toBe('')
  })
})

describe('the plazo bar — 15 business days, red at 3', () => {
  it('counts down in business days', () => {
    expect(plazo(11)).toMatchObject({ text: 'Quedan 11 días hábiles', urgent: false, late: false })
    expect(plazo(11).filled).toBeCloseTo(4 / 15)
    expect(plazo(15).filled).toBe(0)
  })

  it('turns red with 3 days left, and stays red', () => {
    expect(URGENT_DAYS).toBe(3)
    expect(plazo(4).urgent).toBe(false)
    expect(plazo(3)).toMatchObject({ text: 'Quedan 3 días hábiles', urgent: true })
    expect(plazo(1)).toMatchObject({ text: 'Queda 1 día hábil', urgent: true })
    expect(plazo(0)).toMatchObject({ text: 'Vence hoy', urgent: true, late: false, filled: 1 })
  })

  it('says how late a late Hoja is, and is full', () => {
    expect(plazo(-1)).toMatchObject({ text: 'Vencida hace 1 día hábil', urgent: true, late: true, filled: 1 })
    expect(plazo(-4).text).toBe('Vencida hace 4 días hábiles')
  })
})

describe('reclamo or queja', () => {
  it('a reclamo is a reclamo', () => {
    expect(typeOf({ type: 'reclamo', handledAs: 'reclamo' })).toEqual({ label: 'Reclamo', note: null })
  })
  it('a queja the team handles as a reclamo keeps her mark as a note', () => {
    expect(typeOf({ type: 'queja', handledAs: 'reclamo' })).toEqual({ label: 'Reclamo', note: 'marcó «queja»' })
  })
  it('a queja is a queja until then', () => {
    expect(typeOf({ type: 'queja', handledAs: 'queja' })).toEqual({ label: 'Queja', note: null })
  })
  it('no mark is answered as a reclamo, and says so', () => {
    expect(typeOf({ type: null, handledAs: 'reclamo' })).toEqual({ label: 'Reclamo', note: 'no marcó el tipo' })
  })
})

describe('money', () => {
  it('soles and dollars', () => {
    expect(money(29.9, 'PEN')).toBe('S/. 29.90')
    expect(money(4.99, 'USD')).toBe('US$ 4.99')
    expect(money(null, 'PEN')).toBe('')
  })
})
