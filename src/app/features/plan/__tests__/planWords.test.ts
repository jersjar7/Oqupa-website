// PLN-01 — the Plan page's words (concept F66–F73, Web PDF pp. 380–387): dates, the places line, the floor notice and
// the fixed Spanish for every refusal. Nothing the server or Stripe says is shown as received.
import { describe, it, expect } from 'vitest'
import {
  GENERIC_PLAN_ERROR, daysLeft, firstNames, floorNotice, longDate, placesLine, placesSubtitle, planRefusal, shortMonthDate, seatsButton,
} from '../planWords'

const JAN7 = Date.UTC(2027, 0, 7, 17) // 12:00 in Lima

describe('Plan words', () => {
  it('writes dates the way the drawings do, in Lima time', () => {
    expect(longDate(JAN7)).toBe('7 de enero')
    expect(shortMonthDate(JAN7)).toBe('7 ene')
    // 02:00 UTC on the 8th is still the 7th in Lima.
    expect(longDate(Date.UTC(2027, 0, 8, 2))).toBe('7 de enero')
  })

  it('names asesores by first name: «Lucía y Diego»', () => {
    expect(firstNames(['Lucía Paredes'])).toBe('Lucía')
    expect(firstNames(['Lucía Paredes', 'Diego Ramírez'])).toBe('Lucía y Diego')
    expect(firstNames(['Lucía Paredes', 'Diego Ramírez', 'Carla Zapata'])).toBe('Lucía, Diego y Carla')
  })

  it('says the places in use, held and free with their singular and plural', () => {
    expect(placesLine({ used: 5, held: 1, free: 1 })).toBe('5 en uso · 1 guardado · 1 libre')
    expect(placesLine({ used: 4, held: 2, free: 3 })).toBe('4 en uso · 2 guardados · 3 libres')
    expect(placesSubtitle({ seats: 7, used: 5, held: 1, free: 1 })).toBe('Hoy: 7 lugares · 5 en uso · 1 guardado para una invitación · 1 libre')
    expect(placesSubtitle({ seats: 3, used: 1, held: 2, free: 0 })).toBe('Hoy: 3 lugares · 1 en uso · 2 guardados para invitaciones · 0 libres')
  })

  it('explains the floor of the places (F72)', () => {
    expect(floorNotice({ minimum: 6, used: 5, held: 1 })).toBe('6 es lo mínimo hoy: 5 personas atienden y 1 invitación tiene un lugar guardado. Primero quita a alguien o cancela una invitación.')
    expect(floorNotice({ minimum: 5, used: 5, held: 0 })).toBe('5 es lo mínimo hoy: 5 personas atienden. Primero quita a alguien.')
    expect(floorNotice({ minimum: 3, used: 1, held: 2 })).toBe('3 es lo mínimo hoy: 1 persona atiende y 2 invitaciones tienen un lugar guardado. Primero quita a alguien o cancela una invitación.')
    expect(floorNotice({ minimum: 1, used: 0, held: 0 })).toBe('1 es lo mínimo: el plan siempre tiene un lugar.')
    expect(floorNotice({ minimum: 2, used: 0, held: 2 })).toBe('2 es lo mínimo hoy: 2 invitaciones tienen un lugar guardado. Primero cancela una invitación.')
  })

  it('counts the days that remain from the next charge, never less than one', () => {
    expect(daysLeft(Date.UTC(2027, 0, 7, 17), Date.UTC(2026, 11, 17, 17))).toBe(21)
    expect(daysLeft(Date.UTC(2027, 0, 7, 17), Date.UTC(2027, 0, 7, 16))).toBe(1)
  })

  it('labels the confirm button by how many places change', () => {
    expect(seatsButton(7, 8)).toBe('Agregar 1 lugar')
    expect(seatsButton(7, 9)).toBe('Agregar 2 lugares')
    expect(seatsButton(7, 6)).toBe('Quitar 1 lugar')
    expect(seatsButton(7, 4)).toBe('Quitar 3 lugares')
    expect(seatsButton(7, 7)).toBe('Cambiar lugares')
  })

  it('shows only our own Spanish for a refusal', () => {
    expect(planRefusal('seats_in_use')).toContain('lugares')
    expect(planRefusal('plan_ending')).toContain('termina')
    expect(planRefusal('reduction_waiting')).toContain('Deshacer')
    expect(planRefusal('busy')).toContain('otro cambio')
    expect(planRefusal('something_new')).toBe(GENERIC_PLAN_ERROR)
    expect(planRefusal('toString')).toBe(GENERIC_PLAN_ERROR)
  })
})
