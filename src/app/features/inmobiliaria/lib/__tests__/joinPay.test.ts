import { describe, it, expect } from 'vitest'
import {
  CASE_WORDS, JOIN_GATE_WORDS, asesorFromQuery, caseForState, doneLines, gratisNote, listQuote, negocioNote, negocioPrice, resolveTeam, sumarUrl,
  type Outcome,
} from '../joinPay'
import type { Team } from '../../services/membershipService'

const team = (o: Partial<Omit<Team, 'places'>> & { places?: Partial<Team['places']> } = {}): Team => ({
  name: 'Sol del Norte',
  me: { uid: 'lucia', titular: true },
  places: { plan: 'negocio', seats: 7, used: 6, held: 1, free: 0, ...o.places },
  canInvite: true,
  canInviteNonAttendingAdmin: false,
  members: o.members ?? [{ uid: 'lucia', name: 'Lucía Paredes', photoKey: null, role: 'admin', attends: true, titular: true, defaultAssignee: true }],
  invitations: [],
  requests: o.requests ?? [{ uid: 'pedro', name: 'Pedro Ruiz', photoKey: null, requestedAt: Date.UTC(2026, 11, 17, 15), expiresAt: null, laterBy: null }],
})

describe('the link', () => {
  it('reads the asesor and refuses anything that is not a uid', () => {
    expect(asesorFromQuery(new URLSearchParams('asesor=AbC123xyz'))).toBe('AbC123xyz')
    expect(asesorFromQuery(new URLSearchParams('asesor=../x'))).toBeNull()
    expect(asesorFromQuery(new URLSearchParams(''))).toBeNull()
  })
  it('is the route the email points to', () => {
    expect(sumarUrl('abc123')).toBe('/negocio/equipo/sumar?asesor=abc123')
    expect(sumarUrl('abc123', '&listo=1')).toBe('/negocio/equipo/sumar?asesor=abc123&listo=1')
  })
  it('the sign-in window never names the asesor (his name is private before sign-in)', () => {
    expect(JOIN_GATE_WORDS.title).toBe('Entra para sumar a un asesor')
    expect(JSON.stringify(JOIN_GATE_WORDS)).not.toMatch(/agente|Piura/i)
  })
})

describe('which screen', () => {
  it('no free place on Negocio: «un lugar más» (F23)', () => {
    const o = resolveTeam(team(), 'pedro', false) as Extract<Outcome, { kind: 'ready' }>
    expect(o.kind).toBe('ready')
    expect(o.variant).toBe('negocio')
    expect(o.holdsPlace).toBe(true)
  })
  it('Gratis: «activar Negocio» (F24)', () => {
    const o = resolveTeam(team({ places: { plan: 'gratis', seats: 1, used: 1, held: 0, free: 0 } }), 'pedro', false)
    expect(o).toMatchObject({ kind: 'ready', variant: 'gratis' })
  })
  it('a free place or a paused plan: Equipo already answers', () => {
    expect(resolveTeam(team({ places: { free: 1 } }), 'pedro', false)).toEqual({ kind: 'toEquipo' })
    expect(resolveTeam(team({ places: { plan: 'paused' } }), 'pedro', false)).toEqual({ kind: 'toEquipo' })
  })
  it('already a member: «ya es parte» for a late link, «Listo» after paying', () => {
    const t = team({
      requests: [],
      members: [{ uid: 'pedro', name: 'Pedro Ruiz', photoKey: null, role: 'asesor', attends: true, titular: false, defaultAssignee: false }],
      places: { seats: 8, free: 0 },
    })
    expect(resolveTeam(t, 'pedro', false)).toMatchObject({ kind: 'case', which: 'joined' })
    expect(resolveTeam(t, 'pedro', true)).toEqual({ kind: 'done', asesorName: 'Pedro Ruiz', inmName: 'Sol del Norte', seats: 8, allUsed: true })
  })
  it('no request and not a member: the request closed', () => {
    expect(resolveTeam(team({ requests: [] }), 'pedro', false)).toMatchObject({ kind: 'case', which: 'closed' })
  })
})

describe('words', () => {
  it('the places note, as drawn', () => {
    expect(negocioNote({ plan: 'negocio', seats: 7, used: 6, held: 1, free: 0 }, 'Pedro Ruiz'))
      .toBe('Tu plan tiene 7 lugares: 6 en uso y 1 guardado para una invitación. No queda ninguno libre: agrega 1 para Pedro.')
    expect(negocioNote({ plan: 'negocio', seats: 5, used: 5, held: 0, free: 0 }, 'Pedro'))
      .toBe('Tu plan tiene 5 lugares: 5 en uso. No queda ninguno libre: agrega 1 para Pedro.')
  })
  it('the Gratis note', () => {
    expect(gratisNote('Tangarará', true)).toBe('Tangarará tiene 1 lugar y lo usas tú. Para sumar asesores, activa Oqupa Negocio con 2 lugares.')
    expect(gratisNote('Tangarará', false)).not.toMatch(/lo usas tú/)
  })
  it('the four cases, as drawn', () => {
    const w = (c: keyof typeof CASE_WORDS) => CASE_WORDS[c]({ asesor: 'Pedro Ruiz', inm: 'Sol del Norte', me: 'Lucía Paredes', admin: 'Carla Zapata' })
    expect(w('joined')).toEqual({ title: 'Pedro ya es parte de Sol del Norte', text: 'Alguien del equipo ya lo sumó. No tienes que hacer nada.', button: 'equipo' })
    expect(w('closed')).toEqual({ title: 'Este pedido se cerró', text: 'Pasaron 7 días sin respuesta. Si Pedro es de tu equipo, invítalo desde Equipo.', button: 'equipo' })
    expect(w('withdrawn')).toEqual({ title: 'Pedro retiró su pedido', text: 'Ya no pide unirse a Sol del Norte. No tienes que hacer nada.', button: 'equipo' })
    expect(w('not-admin')).toEqual({
      title: 'Solo quien administra Sol del Norte puede sumar asesores',
      text: 'Entraste como Lucía Paredes. Avísale a Carla Zapata, o entra con su cuenta.',
      button: 'mapa',
    })
  })
  it('done', () => {
    expect(doneLines({ asesorName: 'Pedro Ruiz', inmName: 'Sol del Norte', seats: 8, allUsed: true })).toEqual({
      title: 'Pedro Ruiz ya es parte de Sol del Norte',
      text: 'Le avisamos. Tu plan tiene ahora 8 lugares, todos ocupados.',
    })
  })
  it('never says «agente»', () => {
    for (const c of Object.keys(CASE_WORDS) as Array<keyof typeof CASE_WORDS>) {
      expect(JSON.stringify(CASE_WORDS[c]({ asesor: 'Pedro', inm: 'X', me: null, admin: null }))).not.toMatch(/agente/i)
    }
  })
})

describe('prices (list prices; dates wait on PAY-01)', () => {
  it('Negocio for n places: 9.99 + 2.99 each other', () => {
    expect(negocioPrice(8)).toBe(30.92)
    expect(negocioPrice(2)).toBe(12.98)
  })
  it('Gratis to Negocio with 2 places: 12.98', () => {
    const q = listQuote({ variant: 'gratis', seats: 1, asesor: 'Pedro Ruiz', inmName: 'Tangarará' })
    expect(q.monthlyUsd).toBe(12.98)
    expect(q.rows).toEqual([{ label: 'Negocio · tu lugar', usd: 9.99 }, { label: '1 lugar más (Pedro)', usd: 2.99 }])
    expect(q.subtitle).toBe('2 lugares: tú y Pedro')
    expect(q.footnote).toBe('Pagas en la página segura de Stripe. Al volver, Pedro ya es parte de Tangarará.')
  })
  it('one more place on Negocio shows no invented dates', () => {
    const q = listQuote({ variant: 'negocio', seats: 7, asesor: 'Pedro', inmName: 'Sol del Norte' })
    expect(q.subtitle).toBe('De 7 a 8 lugares')
    expect(q.todayNote).toBeNull()
    expect(q.totalLabel).toBe('Al mes')
  })
})

describe('NEG-15d: a link that no longer waits answers by what really happened', () => {
  it('withdrawn, declined, past its days, unknown: each its own case; a member is «ya es parte»', () => {
    expect(caseForState('withdrawn')).toBe('withdrawn')
    expect(caseForState('declined')).toBe('declined')
    expect(caseForState('joined')).toBe('joined')
    for (const s of ['expired', 'none', 'requested'] as const) expect(caseForState(s)).toBe('closed')
    expect(caseForState(null)).toBe('closed')
  })
  it('the declined card says someone answered, with no number of days and nothing to do', () => {
    const w = CASE_WORDS.declined({ asesor: 'Pedro Ruiz', inm: 'Sol del Norte', me: null, admin: null })
    expect(w).toEqual({ title: 'Este pedido ya fue respondido', text: 'Alguien del equipo lo respondió. No tienes que hacer nada.', button: 'equipo' })
  })
  it('every case, every state: a title, a sentence, no «agente», no price', () => {
    for (const which of ['joined', 'closed', 'withdrawn', 'declined', 'not-admin'] as const) {
      const w = CASE_WORDS[which]({ asesor: 'Pedro Ruiz', inm: 'Sol del Norte', me: 'Lucía', admin: 'Carla' })
      expect(w.title.length).toBeGreaterThan(0)
      expect(JSON.stringify(w)).not.toMatch(/agente|US\$|S\//i)
    }
  })
})
