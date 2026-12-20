// ASI-02 — the words of Visitas on the website: the same as the app's
// (ASI-01, VisitasWords) where both say the same thing, plus the week the
// website shows (board w-ai-visits) and "Moviendo · esperando a…"
// (w-ai-visit-moving). Lima days (UTC-5 all year).
import { describe, it, expect } from 'vitest'
import type { AgendaVisit } from '../visitasService'
import {
  addDays, bookedBy, bookedWhen, buyer, cancelLine, cancelTitle, cancelledPendingToast, chipLabel, dayColumnLabel,
  dayKeyOfIso, drawerTitle, durationLine, factsLine, firstName, limaParts, mondayOf, moveButton, moveTitle,
  movedToast, movingBadge, movingLine, noticeBody, noticeHeading, notifyTitle, priceLine, reminderWhen,
  weekRangeLabel, weekSummary, whoAsked, handoverLine
} from '../visitasWords'

// 12:00 Lima, Saturday 12 December 2026.
const NOW = new Date('2026-12-12T17:00:00Z')

const visit = (over: Partial<AgendaVisit> = {}): AgendaVisit => ({
  visitId: 'v1', version: 1, accountKey: 'me', listingId: 'l1', leadId: 'lead-1',
  start: '2026-12-14T15:00:00.000Z', end: '2026-12-14T15:30:00.000Z', local: '2026-12-14 10:00',
  buyerName: 'Daniel Prueba', bookedVia: 'asesor', bookedAt: '2026-12-12T07:20:00.000Z',
  reminderAt: null, reminderSentAt: null, handover: null,
  listing: {
    title: 'Casa en Castilla', photo: null, active: true, district: 'Castilla', operationType: 'venta',
    price: 333330, currency: 'PEN', propertyType: 'casa', bedrooms: 3, areaM2: 120,
  },
  ...over,
})

describe('Lima days', () => {
  it('an instant is read on Lima’s clock (UTC-5)', () => {
    expect(limaParts('2026-12-14T04:30:00Z')).toMatchObject({ dayKey: '2026-12-13', hh: 23, mm: 30, weekday: 0 })
    expect(dayKeyOfIso('2026-12-14T05:00:00Z')).toBe('2026-12-14')
  })
  it('the Monday of a week, and days from a day', () => {
    expect(mondayOf('2026-12-12')).toBe('2026-12-07')
    expect(mondayOf('2026-12-14')).toBe('2026-12-14')
    expect(mondayOf('2026-12-20')).toBe('2026-12-14')
    expect(addDays('2026-12-28', 5)).toBe('2027-01-02')
    expect(addDays('2026-12-14', -7)).toBe('2026-12-07')
  })
})

describe('the week', () => {
  it('its dates, "14 – 20 dic", across months "28 dic – 3 ene"', () => {
    expect(weekRangeLabel('2026-12-14')).toBe('14 – 20 dic')
    expect(weekRangeLabel('2026-12-28')).toBe('28 dic – 3 ene')
  })
  it('a column: "Lun 14", today "Sáb 12 · hoy"', () => {
    expect(dayColumnLabel('2026-12-14', NOW)).toBe('Lun 14')
    expect(dayColumnLabel('2026-12-12', NOW)).toBe('Sáb 12 · hoy')
  })
  it('the summary: how many, and how many la asistente booked', () => {
    const vs = [visit(), visit({ visitId: 'v2', bookedVia: 'asistente' }), visit({ visitId: 'v3', bookedVia: 'asistente' })]
    expect(weekSummary(vs, '2026-12-07', NOW)).toBe('Esta semana · 3 visitas, 2 las agendó tu asistente')
    expect(weekSummary([visit({ bookedVia: 'asistente' })], '2026-12-07', NOW)).toBe('Esta semana · 1 visita, la agendó tu asistente')
    expect(weekSummary([visit()], '2026-12-14', NOW)).toBe('Semana del 14 dic · 1 visita')
    expect(weekSummary([], '2026-12-07', NOW)).toBe('Esta semana · Sin visitas')
    // One of several: the number says which share is hers.
    expect(weekSummary([visit(), visit({ bookedVia: 'asistente' })], '2026-12-07', NOW)).toBe('Esta semana · 2 visitas, 1 la agendó tu asistente')
  })
})

describe('one visit', () => {
  it('the drawer title, "Lunes 14 dic · 10:00"; 30 minutos and the district only', () => {
    expect(drawerTitle(visit())).toBe('Lunes 14 dic · 10:00')
    expect(durationLine(visit())).toBe('30 minutos · Castilla')
    expect(durationLine(visit({ listing: { ...visit().listing, district: null } }))).toBe('30 minutos')
  })
  it('the buyer, or Persona interesada; the first name', () => {
    expect(buyer(visit())).toBe('Daniel Prueba')
    expect(buyer(visit({ buyerName: null }))).toBe('Persona interesada')
    expect(firstName(visit())).toBe('Daniel')
    expect(firstName(visit({ buyerName: null }))).toBeNull()
  })
  it('who booked it and when, as the app says it', () => {
    expect(bookedBy(visit())).toBe('La agendaste tú')
    expect(bookedBy(visit({ bookedVia: 'asistente' }))).toBe('Agendó tu asistente')
    expect(bookedBy(visit({ bookedVia: 'admin' }))).toBe('La agendó tu inmobiliaria')
    // COV-02 (as COV-01 on the app): a visit handed over to him was not booked by him.
    expect(bookedBy(visit({ handover: { state: 'unconfirmed', confirmBy: null, overdue: false, fromName: 'Carla Zapata' } }))).toBe('Agendada')
    expect(bookedBy(visit({ handover: { state: 'confirmed' } }))).toBe('Agendada')
    expect(bookedBy(visit({ bookedVia: 'admin', handover: { state: 'confirmed' } }))).toBe('La agendó tu inmobiliaria')
    expect(bookedWhen(visit(), NOW)).toBe('Hoy, 2:20')
    expect(reminderWhen('2026-12-11T23:00:00Z', NOW)).toBe('Ayer, 18:00')
    expect(reminderWhen('2026-12-13T13:00:00Z', NOW)).toBe('Mañana, 8:00')
    expect(reminderWhen('2026-12-17T13:00:00Z', NOW)).toBe('Jueves 17, 8:00')
    expect(reminderWhen('2026-12-09T13:00:00Z', NOW)).toBe('Miércoles, 8:00')
  })
  it('price and facts, as the app’s listing card', () => {
    expect(priceLine(visit().listing)).toBe('S/. 333,330')
    expect(priceLine({ ...visit().listing, currency: 'USD', price: 120000 })).toBe('US$ 120,000')
    expect(priceLine({ ...visit().listing, operationType: 'alquiler', price: 1400 })).toBe('S/. 1,400 al mes')
    expect(priceLine({ ...visit().listing, price: null })).toBeNull()
    expect(factsLine(visit().listing)).toBe('Casa · 3 hab. · 120 m²')
    expect(factsLine({ ...visit().listing, propertyType: 'departamento', bedrooms: 2, areaM2: 68 })).toBe('Depto. · 2 hab. · 68 m²')
    expect(factsLine({ ...visit().listing, propertyType: null })).toBeNull()
  })
  it('a chip says time, buyer and place to a screen reader', () => {
    expect(chipLabel(visit())).toBe('10:00, Daniel Prueba, Casa en Castilla, la agendaste tú')
    expect(chipLabel(visit({ bookedVia: 'asistente' }))).toBe('10:00, Daniel Prueba, Casa en Castilla, agendó tu asistente')
  })
})

describe('move and cancel — the app’s words', () => {
  it('the move sheet: its title and the button that names the choice', () => {
    expect(moveTitle(visit())).toBe('Cambiar la visita de Daniel')
    expect(moveTitle(visit({ buyerName: null }))).toBe('Cambiar la visita')
    expect(moveButton(null, NOW)).toBe('ELIGE UN HORARIO')
    expect(moveButton('2026-12-12 16:00', NOW)).toBe('MOVER A HOY, 16:00')
    expect(moveButton('2026-12-13 11:00', NOW)).toBe('MOVER A MAÑANA, 11:00')
    expect(moveButton('2026-12-16 11:00', NOW)).toBe('MOVER AL MIÉRCOLES 16, 11:00')
    expect(movedToast('2026-12-13 11:00', NOW)).toBe('Visita movida a mañana, 11:00')
  })
  it('the cancel sheet', () => {
    expect(cancelTitle(visit())).toBe('¿Cancelar la visita de Daniel?')
    expect(cancelTitle(visit({ buyerName: null }))).toBe('¿Cancelar la visita?')
    expect(cancelLine(visit(), NOW)).toBe('Lunes 14, 10:00 · Casa en Castilla')
    expect(notifyTitle(visit())).toBe('Avisarle a Daniel')
    expect(notifyTitle(visit({ buyerName: null }))).toBe('Avisarle')
    expect(whoAsked(visit())).toBe('¿Lo pidió Daniel?')
    expect(whoAsked(visit({ buyerName: null }))).toBe('¿Lo pidió la persona?')
  })
  it('the notice left ready', () => {
    expect(noticeHeading(visit())).toBe('Te dejo el aviso listo para Daniel')
    expect(noticeHeading(visit({ buyerName: null }))).toBe('Te dejo el aviso listo')
    expect(noticeBody('moved', visit(), NOW)).toBe('Avísale a Daniel que su visita ahora es el lunes 14 a las 10:00')
    expect(noticeBody('cancelled', visit({ start: '2026-12-12T22:00:00.000Z', local: '2026-12-12 17:00' }), NOW))
      .toBe('Avísale a Daniel que cancelaste su visita de hoy a las 17:00')
    expect(cancelledPendingToast(visit())).toBe('Visita cancelada · Falta enviarle el aviso a Daniel.')
    expect(cancelledPendingToast(visit({ buyerName: null }))).toBe('Visita cancelada · Falta enviar el aviso.')
  })
  it('Moviendo · esperando a…', () => {
    expect(movingBadge(visit())).toBe('Moviendo · esperando a Daniel')
    expect(movingBadge(visit({ buyerName: null }))).toBe('Moviendo · esperando respuesta')
    expect(movingLine(visit(), NOW)).toBe('La moviste al lunes 14 a las 10:00. Cuando Daniel te conteste, toca Ya respondió.')
    expect(movingLine(visit({ buyerName: null }), NOW)).toBe('La moviste al lunes 14 a las 10:00. Cuando te conteste, toca Ya respondió.')
  })
})

describe('handoverLine (LEAD-06)', () => {
  it('who had it and until when to confirm; overdue asks for it now; nothing otherwise', () => {
    expect(handoverLine(visit({ handover: { state: 'unconfirmed', confirmBy: '2026-12-13T15:00:00.000Z', overdue: false, fromName: 'Jorge Paz' } }), NOW))
      .toBe('Te pasaron esta visita de Jorge Paz. Tienes hasta mañana, 10:00 para confirmarla.')
    expect(handoverLine(visit({ handover: { state: 'unconfirmed', confirmBy: null, overdue: true, fromName: null } }), NOW))
      .toBe('Te pasaron esta visita. Confírmala cuanto antes: el comprador espera saber que vas.')
    expect(handoverLine(visit({ handover: { state: 'confirmed' } }), NOW)).toBeNull()
    expect(handoverLine(visit(), NOW)).toBeNull()
  })
})

