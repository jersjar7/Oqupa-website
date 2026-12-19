// NEG-15c — the owner whose asesor joined an inmobiliaria, on the website
// (concept E10, E11, L87; ADR-099 #9). The words are the app's
// (owner_ask.dart OwnerAskWords) word for word, with the drawing's 30-day
// sentence when the server's `ownerAskLapse` is on.
import { describe, it, expect } from 'vitest'
import { OWNER_ASK_COPY, deadlineLabel, parseAsks, seenIdAt, type OwnerAsk } from '../ownerAsk'

// Asked 4 Dec at 10:00 Lima: day 30 is 3 Jan, her last day 2 Jan.
const EXP = Date.parse('2027-01-03T15:00:00Z')
const ask = (extra: Partial<OwnerAsk> = {}): OwnerAsk => ({
  listingId: 'L1', asesorName: 'Miguel Castro', photoKey: null, inmName: 'Sol del Norte',
  district: 'Castilla', propertyType: 'casa', expiresAt: EXP, ...extra,
})

describe('the words (E10 = the app\'s G20)', () => {
  it('title, the line under it, the buttons, SEGUIR first', () => {
    const a = ask()
    expect(OWNER_ASK_COPY.label).toBe('Tu asesor')
    expect(OWNER_ASK_COPY.title(a)).toBe('Miguel Castro ahora trabaja en Sol del Norte')
    expect(OWNER_ASK_COPY.helps(a)).toBe('Te ayuda con tu casa en Castilla')
    expect(OWNER_ASK_COPY.keep(a)).toBe('Seguir con Miguel')
    expect(OWNER_ASK_COPY.other).toBe('Elegir otro asesor')
    expect(OWNER_ASK_COPY.none).toBe('Ya no quiero ayuda')
  })

  it('the body with the 30-day rule on, as drawn', () => {
    expect(OWNER_ASK_COPY.body(ask(), true)).toBe(
      'Si sigues con Miguel, Sol del Norte también verá los mensajes de compradores de tu casa. '
      + 'Mientras decides, solo los ve Miguel. Si no respondes hasta el 2 de enero, los compradores '
      + 'te escribirán a ti. La casa sigue siendo tuya.',
    )
  })

  it('rule off, or no date: no promise at 30 days', () => {
    expect(OWNER_ASK_COPY.body(ask(), false)).not.toContain('respondes hasta')
    expect(OWNER_ASK_COPY.body(ask({ expiresAt: null }), true)).not.toContain('respondes hasta')
  })

  it('a departamento agrees', () => {
    const a = ask({ propertyType: 'departamento' })
    expect(OWNER_ASK_COPY.helps(a)).toBe('Te ayuda con tu departamento en Castilla')
    expect(OWNER_ASK_COPY.body(a, true)).toMatch(/El departamento sigue siendo tuyo\.$/)
    expect(OWNER_ASK_COPY.kept(a)).toBe('Sigues con Miguel. Sol del Norte también verá los mensajes de tu departamento.')
  })

  it('E11: the toast after SEGUIR', () => {
    expect(OWNER_ASK_COPY.kept(ask())).toBe('Sigues con Miguel. Sol del Norte también verá los mensajes de tu casa.')
  })

  it('no name, no district: still true sentences', () => {
    const a = ask({ asesorName: null, district: null })
    expect(OWNER_ASK_COPY.title(a)).toBe('Tu asesor ahora trabaja en Sol del Norte')
    expect(OWNER_ASK_COPY.helps(a)).toBe('Te ayuda con tu casa')
    expect(OWNER_ASK_COPY.keep(a)).toBe('Seguir con tu asesor')
  })
})

describe('the dates', () => {
  it('her last day is the Lima day before day 30', () => {
    expect(deadlineLabel(EXP)).toBe('2 de enero')
    expect(deadlineLabel(Date.parse('2027-01-03T05:30:00Z'))).toBe('2 de enero')
    expect(deadlineLabel(Date.parse('2027-02-11T05:00:00Z'))).toBe('10 de febrero')
  })

  it('shown again once after each reminder (27 dic and 2 ene, from 09:00 Lima)', () => {
    const a = ask()
    const before = seenIdAt(a, Date.parse('2026-12-27T13:00:00Z'))
    const week = seenIdAt(a, Date.parse('2026-12-27T14:05:00Z'))
    const last = seenIdAt(a, Date.parse('2027-01-02T14:05:00Z'))
    expect(new Set([before, week, last]).size).toBe(3)
    expect(seenIdAt(a, Date.parse('2027-01-01T20:00:00Z'))).toBe(week)
  })
})

describe('what the server sends (ownerAsk.mine)', () => {
  it('keeps well-formed questions only, never a phone', () => {
    const out = parseAsks({
      status: 'ok',
      asks: [
        { listingId: 'L1', asesorName: 'Miguel Castro', photoKey: 'k', inmName: 'Sol del Norte', district: 'Castilla', propertyType: 'casa', expiresAt: EXP },
        { listingId: '', inmName: 'X' },
        { listingId: 'L2' },
        'junk',
      ],
    })
    expect(out).toEqual([ask({ photoKey: 'k' })])
    expect(parseAsks({ status: 'refused' })).toBeNull()
  })
})
