import { describe, it, expect } from 'vitest'
import { parsePublicRating, parseInvite, parseMine, RatingWords, isInviteOpen, avgText } from '../ratingsLib'

describe('public stars (ADR-084)', () => {
  it('only from 5 different people, with a sane average', () => {
    expect(parsePublicRating({ avg: 4.8, count: 12 })).toEqual({ avg: 4.8, count: 12 })
    expect(parsePublicRating({ avg: 4.8, count: 5 })).toEqual({ avg: 4.8, count: 5 })
    expect(parsePublicRating({ avg: 4.8, count: 4 })).toBeNull()
    expect(parsePublicRating({ avg: 0.5, count: 9 })).toBeNull()
    expect(parsePublicRating({ avg: 5.2, count: 9 })).toBeNull()
    expect(parsePublicRating({ avg: '4.8', count: 9 })).toBeNull()
    expect(parsePublicRating(undefined)).toBeNull()
    expect(parsePublicRating([])).toBeNull()
  })
  it('writes the average with one decimal', () => {
    expect(avgText(4)).toBe('4.0')
    expect(avgText(4.76)).toBe('4.8')
  })
  it('says it as the app does', () => {
    expect(RatingWords.publicLine({ avg: 4.8, count: 12 })).toBe('4.8 · 12 calificaciones')
    expect(RatingWords.askTitle('Lucía Paredes')).toBe('¿Fuiste a la visita con Lucía Paredes?')
    expect(RatingWords.starsTitle('Lucía Paredes')).toBe('¿Cómo te fue con Lucía Paredes?')
    expect(RatingWords.starWord(4)).toBe('Muy bien')
    expect(RatingWords.visitLine(new Date('2026-12-09T20:00:00Z'))).toBe('Tu visita del miércoles 9 de diciembre')
    expect(RatingWords.visitLine(null)).toBe('Tu visita')
  })
})

describe('the right to rate', () => {
  const d = (o: object) => ({ raterUid: 'me', asesorUid: 'lu', expiresAt: new Date('2027-01-10T00:00:00Z'), basis: { kind: 'visit', at: new Date('2026-12-09T20:00:00Z') }, ...o })
  it('reads a visit invite', () => {
    const i = parseInvite('me', 'lu', d({}))!
    expect(i.kind).toBe('visit')
    expect(i.asksAttendance).toBe(true)
    expect(isInviteOpen(i, new Date('2026-12-20T00:00:00Z'))).toBe(true)
  })
  it('skips «¿Fuiste?» after a late cancel and for a chat', () => {
    expect(parseInvite('me', 'lu', d({ basis: { kind: 'visit', lateCancel: true } }))!.asksAttendance).toBe(false)
    const c = parseInvite('me', 'lu', d({ basis: { kind: 'chat' } }))!
    expect(c.kind).toBe('chat')
    expect(c.asksAttendance).toBe(false)
  })
  it('is closed once used or expired', () => {
    const now = new Date('2026-12-20T00:00:00Z')
    expect(isInviteOpen(parseInvite('me', 'lu', d({ usedAt: new Date('2026-12-15T00:00:00Z') }))!, now)).toBe(false)
    expect(isInviteOpen(parseInvite('me', 'lu', d({ expiresAt: new Date('2026-12-01T00:00:00Z') }))!, now)).toBe(false)
  })
  it('refuses another person\'s or a broken record', () => {
    expect(parseInvite('me', 'lu', d({ raterUid: 'other' }))).toBeNull()
    expect(parseInvite('me', 'lu', d({ asesorUid: 'x' }))).toBeNull()
    expect(parseInvite('me', 'lu', d({ expiresAt: null }))).toBeNull()
    expect(parseInvite('me', 'lu', null)).toBeNull()
  })
  it('reads her own stars unless deleted or out of range', () => {
    expect(parseMine('me', { raterUid: 'me', stars: 4 })).toEqual({ stars: 4 })
    expect(parseMine('me', { raterUid: 'me', stars: 4, deletedAt: new Date() })).toBeNull()
    expect(parseMine('me', { raterUid: 'me', stars: 6 })).toBeNull()
    expect(parseMine('me', { raterUid: 'x', stars: 4 })).toBeNull()
  })
})
