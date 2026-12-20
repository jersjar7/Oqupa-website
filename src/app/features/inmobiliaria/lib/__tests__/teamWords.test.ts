// @vitest-environment jsdom
// NEG-17 — Equipo's words and sums.
import { describe, it, expect, beforeEach } from 'vitest'
import {
  ago, canSayYes, districtsLine, fallbackAssignee, forgetInviteLink, invitationCreatedAt, keepInviteLink, keptInviteLinks,
  lastPlaceWarning, forgetAllInviteLinks, leaveListingsLine, listingsByPerson, removeListingsLine, requestPlaceLines, roleBadge, teamSubtitle,
  INVITE_DAYS_MS, endsIn, inviteSentLine, attendsToast,
} from '../teamWords'
import type { Places, TeamMember } from '../../services/membershipService'

const P = (o: Partial<Places>): Places => ({ plan: 'negocio', seats: 7, used: 5, held: 1, free: 1, ...o })
const M = (o: Partial<TeamMember> & { uid: string }): TeamMember => ({
  name: o.uid, photoKey: null, role: 'asesor', attends: true, titular: false, defaultAssignee: false, since: 0, ...o,
})

describe('roles (masculine generic: gender is not recorded)', () => {
  it('Asesor / Administrador · atiende / · no atiende', () => {
    expect(roleBadge({ role: 'asesor', attends: true })).toBe('Asesor')
    expect(roleBadge({ role: 'admin', attends: true })).toBe('Administrador · atiende')
    expect(roleBadge({ role: 'admin', attends: false })).toBe('Administrador · no atiende')
  })
})

describe('subtitle and times', () => {
  it('counts people and pending invitations', () => {
    expect(teamSubtitle({ members: [M({ uid: 'a' })], invitations: [] })).toBe('1 persona')
    const inv = { inviteId: 'i', maskedPhone: '', role: 'asesor' as const, attends: true, expiresAt: 0, invitedBy: '' }
    expect(teamSubtitle({ members: [M({ uid: 'a' }), M({ uid: 'b' })], invitations: [inv, inv] })).toBe('2 personas · 2 invitaciones pendientes')
  })
  it('ago', () => {
    const now = 1_000_000_000
    expect(ago(now - 10_000, now)).toBe('hace un momento')
    expect(ago(now - 60 * 60 * 1000, now)).toBe('hace 1 hora')
    expect(ago(now - 3 * 24 * 60 * 60 * 1000, now)).toBe('hace 3 días')
  })
  it('an invitation was made 7 days before it ends', () => {
    expect(invitationCreatedAt(INVITE_DAYS_MS + 5)).toBe(5)
    expect(invitationCreatedAt(null)).toBeNull()
  })
})

describe('requests and places — never a price', () => {
  it('SÍ only with a free place on Negocio', () => {
    expect(canSayYes({ places: P({ free: 1 }) })).toBe(true)
    expect(canSayYes({ places: P({ free: 0 }) })).toBe(false)
    expect(canSayYes({ places: P({ plan: 'gratis', free: 1 }) })).toBe(false)
    expect(canSayYes({ places: P({ plan: 'paused', free: 3 }) })).toBe(false)
  })
  it('the lines', () => {
    const r = { name: 'Pedro Ruiz' }
    expect(requestPlaceLines({ name: 'Sol del Norte', places: P({}) }, r)).toEqual(['Usará el último lugar libre de tu plan (7 lugares: 5 en uso, 1 guardado para una invitación).'])
    expect(requestPlaceLines({ name: 'Sol del Norte', places: P({ free: 2 }) }, r)).toEqual([])
    expect(requestPlaceLines({ name: 'Sol del Norte', places: P({ free: 0 }) }, r)).toEqual(['Tu plan no tiene un lugar libre para Pedro.', 'Agrega un lugar en Plan.'])
    expect(requestPlaceLines({ name: 'Sol del Norte', places: P({ plan: 'gratis', free: 0 }) }, r)).toEqual(['Para sumar asesores, Sol del Norte necesita Negocio.'])
    expect(requestPlaceLines({ name: 'Sol del Norte', places: P({ plan: 'paused' }) }, r)).toEqual(['Sol del Norte no puede sumar personas por ahora.'])
  })
  it('the last-place warning only when the invitation would take it from someone waiting', () => {
    const req = { uid: 'p', name: 'Pedro Ruiz', photoKey: null, requestedAt: 0, expiresAt: 0, laterBy: null }
    expect(lastPlaceWarning({ places: P({}), requests: [req] }, true)).toBe('Pedro Ruiz pide unirse y espera el último lugar libre. Si invitas, ese lugar será para esta invitación.')
    expect(lastPlaceWarning({ places: P({}), requests: [req] }, false)).toBeNull()
    expect(lastPlaceWarning({ places: P({ free: 2 }), requests: [req] }, true)).toBeNull()
    expect(lastPlaceWarning({ places: P({}), requests: [] }, true)).toBeNull()
  })
})

describe('listings per person', () => {
  it('counts and districts, most first; no asesor is nobody\'s', () => {
    const m = listingsByPerson([
      { asesorUid: 'a', district: 'Castilla' }, { asesorUid: 'a', district: 'Piura' }, { asesorUid: 'a', district: 'Piura' },
      { asesorUid: 'b', district: null }, { asesorUid: null, district: 'Piura' },
    ])
    expect(m.get('a')).toEqual({ count: 3, districts: ['Piura', 'Castilla'] })
    expect(m.get('b')).toEqual({ count: 1, districts: [] })
    expect(districtsLine(['A', 'B', 'C', 'D', 'E'])).toBe('A, B, C y 2 más')
  })
})

describe('who attends after a removal', () => {
  it('the default asesor; else the longest in the team who attends', () => {
    const team = [M({ uid: 'x', defaultAssignee: true, since: 5 }), M({ uid: 'y', since: 1 }), M({ uid: 'z', attends: false, since: 0 })]
    expect(fallbackAssignee(team, 'y')?.uid).toBe('x')
    expect(fallbackAssignee(team, 'x')?.uid).toBe('y')
    expect(fallbackAssignee([M({ uid: 'x' })], 'x')).toBeNull()
    // No join date sorts first, as the server's longestSeated does.
    expect(fallbackAssignee([M({ uid: 'a', since: 5 }), M({ uid: 'b', since: null })], 'z')?.uid).toBe('b')
  })
  it('the removal and leaving lines', () => {
    expect(removeListingsLine(9, 'Sol del Norte')).toBe('Sus 9 publicaciones (incluidas las que trajo) y sus próximas visitas se quedan con Sol del Norte.')
    expect(removeListingsLine(null, 'Sol del Norte')).toBe('Sus publicaciones (incluidas las que trajo) y sus próximas visitas se quedan con Sol del Norte.')
    expect(leaveListingsLine(5, 'Sol del Norte', 'Andrea Seminario')).toBe('Tus 5 publicaciones y sus próximas visitas se quedan con Sol del Norte. Las atenderá Andrea Seminario.')
    expect(leaveListingsLine(1, 'Sol del Norte', null)).toBe('Tu publicación y sus próximas visitas se quedan con Sol del Norte.')
  })
})

describe('kept invitation links (this browser only)', () => {
  beforeEach(() => window.localStorage.clear())
  it('kept per admin until the invitation closes or ends', () => {
    keepInviteLink('ada', 'i1', 'https://oqupa.com/invitacion/abc', 2000)
    keepInviteLink('ada', 'i2', 'https://oqupa.com/invitacion/def', 2000)
    keepInviteLink('ada', 'bad', 'javascript:alert(1)', 2000)
    expect(keptInviteLinks('bea', ['i1'], 1000).size).toBe(0)
    const kept = keptInviteLinks('ada', ['i1'], 1000)
    expect([...kept.entries()]).toEqual([['i1', 'https://oqupa.com/invitacion/abc']])
    expect(keptInviteLinks('ada', ['i1', 'i2'], 1000).has('i2')).toBe(false) // forgotten once closed
    expect(keptInviteLinks('ada', ['i1'], 3000).size).toBe(0) // past its days
    expect(window.localStorage.getItem('oqupa.inviteLinks.ada')).toBeNull()
  })
  it('forgotten when cancelled', () => {
    keepInviteLink('ada', 'i1', 'https://oqupa.com/invitacion/abc', 2000)
    forgetInviteLink('ada', 'i1')
    expect(window.localStorage.getItem('oqupa.inviteLinks.ada')).toBeNull()
  })
  it('all forgotten at sign-out, nothing else touched', () => {
    keepInviteLink('ada', 'i1', 'https://oqupa.com/invitacion/abc', 2000)
    keepInviteLink('bea', 'i2', 'https://oqupa.com/invitacion/def', 2000)
    window.localStorage.setItem('other', 'x')
    forgetAllInviteLinks()
    expect(window.localStorage.length).toBe(1)
    expect(window.localStorage.getItem('other')).toBe('x')
  })
})

describe('FIX-Q-w-team: the pending invitation line (A-I113)', () => {
  const H = 60 * 60 * 1000
  const NOW = Date.parse('2026-12-20T12:00:00Z')
  it('«Enviada hace 1 día · vence en 6 días»', () => {
    expect(inviteSentLine(NOW + 6 * 24 * H, NOW)).toBe('Enviada hace 1 día · vence en 6 días')
  })
  it('hours and the last day', () => {
    expect(endsIn(NOW + 5 * H + 1000, NOW)).toBe('vence en 5 horas')
    expect(endsIn(NOW + 1 * H + 1000, NOW)).toBe('vence en 1 hora')
    expect(endsIn(NOW + 30 * 60 * 1000, NOW)).toBe('vence hoy')
    expect(endsIn(NOW + 24 * H + 1000, NOW)).toBe('vence en 1 día')
  })
  it('no date known: «Invitación»', () => {
    expect(inviteSentLine(null, NOW)).toBe('Invitación')
  })
  it('the attends toast', () => {
    expect(attendsToast('Hugo Admin Pérez', true)).toBe('Hugo atiende compradores')
    expect(attendsToast('Hugo Admin Pérez', false)).toBe('Hugo ya no atiende compradores')
  })
})
