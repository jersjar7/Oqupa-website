// LEAD-07 — the words on a Contactos row and in the Agendar visita window:
// who, which listing, how they came ("Pidió tu contacto · Desde Facebook ·
// Hace 3 h"), when in Lima days, the day chips and the button.
import { describe, it, expect } from 'vitest'
import type { Contact } from '../contactosService'
import {
  personLine, listingLine, howLine, whenLabel, dayKeyOf, timeOf, dayChipLabel, bookButtonLabel,
  bookedMessage, isSlotRefusal, EMPTY_LINE,
} from '../contactosWords'

// 12:00 in Lima (UTC-5), Saturday 12 December 2026.
const NOW = new Date('2026-12-12T17:00:00Z')

const contact = (over: Partial<Contact> = {}): Contact => ({
  leadId: 'lead-1', listingId: 'list-1', accountKey: 'acct-1',
  listing: { title: 'Casa en Castilla', photo: null, active: true },
  name: null, kinds: ['contact_gate'], arrival: 'facebook',
  firstAt: '2026-12-12T14:00:00Z', lastAt: '2026-12-12T14:00:00Z',
  status: 'nuevo', hasVisit: false, canBook: true, agendaElsewhere: false,
  ...over,
})

describe('who and which listing', () => {
  it('the name, or "Persona interesada" when anonymous', () => {
    expect(personLine(contact())).toBe('Persona interesada')
    expect(personLine(contact({ name: 'Nombre Ficticio' }))).toBe('Nombre Ficticio')
  })
  it('the listing title, or "Publicación eliminada" when it is gone', () => {
    expect(listingLine(contact())).toBe('Casa en Castilla')
    expect(listingLine(contact({ listing: { title: null, photo: null, active: false } }))).toBe('Publicación eliminada')
  })
  it('the empty line', () => {
    expect(EMPTY_LINE).toBe('Aquí verás a quien pida tu contacto en tus publicaciones.')
  })
})

describe('whenLabel (Lima days)', () => {
  const ago = (ms: number) => new Date(NOW.getTime() - ms).toISOString()
  const MIN = 60_000
  const H = 60 * MIN
  it('Ahora under a minute, and for a clock a little ahead', () => {
    expect(whenLabel(ago(0), NOW)).toBe('Ahora')
    expect(whenLabel(ago(59_000), NOW)).toBe('Ahora')
    expect(whenLabel(ago(-30_000), NOW)).toBe('Ahora')
  })
  it('Hace N min under an hour', () => {
    expect(whenLabel(ago(MIN), NOW)).toBe('Hace 1 min')
    expect(whenLabel(ago(59 * MIN + 59_000), NOW)).toBe('Hace 59 min')
  })
  it('Hace N h under a day, even across midnight', () => {
    expect(whenLabel(ago(H), NOW)).toBe('Hace 1 h')
    expect(whenLabel(ago(23 * H + 59 * MIN), NOW)).toBe('Hace 23 h')
    // 13:00 yesterday Lima is 23 h ago.
    expect(whenLabel('2026-12-11T18:00:00Z', NOW)).toBe('Hace 23 h')
  })
  it('Ayer for the Lima day before, 24 h or more ago', () => {
    // 00:30 Lima on the 11th = 05:30Z: 35.5 h ago, still yesterday in Lima.
    expect(whenLabel('2026-12-11T05:30:00Z', NOW)).toBe('Ayer')
    // 23:30 Lima on the 10th = 04:30Z on the 11th in UTC — but the 10th in Lima.
    expect(whenLabel('2026-12-11T04:30:00Z', NOW)).toBe('10 dic')
  })
  it('a day and short month, lowercase; the year only when not this year', () => {
    expect(whenLabel('2026-12-01T15:00:00Z', NOW)).toBe('1 dic')
    expect(whenLabel('2026-09-20T15:00:00Z', NOW)).toBe('20 sep')
    expect(whenLabel('2025-12-12T15:00:00Z', NOW)).toBe('12 dic 2025')
  })
  it('a bad date says nothing rather than something false', () => {
    expect(whenLabel('not a date', NOW)).toBe('')
  })
})

describe('howLine', () => {
  it('kinds in order, then where they came from, then when, joined with " · "', () => {
    expect(howLine(contact({ kinds: ['contact_gate', 'whatsapp_tap', 'asistente_chat'], arrival: 'google' }), NOW))
      .toBe('Pidió tu contacto · Abrió WhatsApp · Escribió a tu asistente · Desde Google · Hace 3 h')
  })
  it.each([
    ['direct', 'Desde Oqupa'],
    ['whatsapp', 'Desde WhatsApp'],
    ['facebook', 'Desde Facebook'],
    ['google', 'Desde Google'],
    ['share', 'Desde un enlace compartido'],
    ['whatsapp_estado', 'Desde un estado de WhatsApp'],
    ['instagram_story', 'Desde una historia de Instagram'],
    ['ficha_qr', 'Desde el QR de la ficha'],
    ['owner_report', 'Desde un informe al dueño'],
  ])('arrival %s → %s', (arrival, words) => {
    expect(howLine(contact({ arrival }), NOW)).toBe(`Pidió tu contacto · ${words} · Hace 3 h`)
  })
  it('other, unknown or no arrival is left out; unknown kinds too', () => {
    expect(howLine(contact({ arrival: 'other' }), NOW)).toBe('Pidió tu contacto · Hace 3 h')
    expect(howLine(contact({ arrival: null }), NOW)).toBe('Pidió tu contacto · Hace 3 h')
    expect(howLine(contact({ arrival: 'carrier_pigeon', kinds: ['telepathy', 'whatsapp_tap'] }), NOW)).toBe('Abrió WhatsApp · Hace 3 h')
    expect(howLine(contact({ arrival: null, kinds: [] }), NOW)).toBe('Hace 3 h')
  })
})

describe('slots: day chips, button, toast', () => {
  it('reads the Lima day and time of a slot', () => {
    expect(dayKeyOf('2026-12-14 10:00')).toBe('2026-12-14')
    expect(timeOf('2026-12-14 10:00')).toBe('10:00')
  })
  // Design review round 1: the full weekday ("Mar 15" read as March).
  it('Hoy, Mañana, else the full weekday, capitalised, and the day', () => {
    expect(dayChipLabel('2026-12-12', NOW)).toBe('Hoy')
    expect(dayChipLabel('2026-12-13', NOW)).toBe('Mañana')
    expect(dayChipLabel('2026-12-14', NOW)).toBe('Lunes 14')
    expect(dayChipLabel('2026-12-15', NOW)).toBe('Martes 15')
    expect(dayChipLabel('2026-12-16', NOW)).toBe('Miércoles 16')
    expect(dayChipLabel('2026-12-19', NOW)).toBe('Sábado 19')
    expect(dayChipLabel('2027-01-01', NOW)).toBe('Viernes 1')
  })
  it('Hoy follows Lima, not UTC: at 20:00 Lima the 13th is still Mañana', () => {
    const late = new Date('2026-12-13T01:00:00Z') // 20:00 Lima on the 12th
    expect(dayChipLabel('2026-12-12', late)).toBe('Hoy')
    expect(dayChipLabel('2026-12-13', late)).toBe('Mañana')
  })
  it('the button: ELIGE UN HORARIO until a slot is chosen, then AGENDAR <DAY>, <TIME>', () => {
    expect(bookButtonLabel(null, NOW)).toBe('ELIGE UN HORARIO')
    expect(bookButtonLabel('2026-12-14 10:00', NOW)).toBe('AGENDAR LUNES 14, 10:00')
    expect(bookButtonLabel('2026-12-15 10:00', NOW)).toBe('AGENDAR MARTES 15, 10:00')
    expect(bookButtonLabel('2026-12-12 16:30', NOW)).toBe('AGENDAR HOY, 16:30')
    expect(bookButtonLabel('2026-12-13 09:00', NOW)).toBe('AGENDAR MAÑANA, 09:00')
  })
  // Design review round 1: short weekday and month, lowercase.
  it('the toast after booking: short weekday and month', () => {
    expect(bookedMessage('2026-12-14 11:00')).toBe('Visita agendada: lun 14 dic, 11:00')
    expect(bookedMessage('2027-01-02 15:30')).toBe('Visita agendada: sáb 2 ene, 15:30')
    expect(bookedMessage('2026-12-16 09:00')).toBe('Visita agendada: mié 16 dic, 09:00')
  })
  it('a slot refusal is one that asks to pick another time', () => {
    expect(isSlotRefusal('Ese horario ya no está disponible. Elige otro.')).toBe(true)
    expect(isSlotRefusal('Ese horario ya está ocupado. Elige otro.')).toBe(true)
    expect(isSlotRefusal('Ese horario ya pasó. Elige otro.')).toBe(true)
    expect(isSlotRefusal('Tu agenda tiene demasiadas visitas cerca de esa hora. Elige otro horario.')).toBe(true)
    expect(isSlotRefusal('Primero configura tu horario de visitas.')).toBe(false)
    expect(isSlotRefusal('Escribe solo el nombre de la persona (sin teléfono ni correo).')).toBe(false)
  })
})
