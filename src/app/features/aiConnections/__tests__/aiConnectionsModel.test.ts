// IA-22 — the rules behind Ajustes → Conexiones de IA: reading the server's answers, the action each state offers
// (b-ia-states), the switches' limits (b-ia-switch), and the words for «Propiedades» and the dates.
import { describe, it, expect } from 'vitest'
import {
  roleLine, rowLine, detailActions, litOf, modesInfo, modesWiden, parseConnections, parseGrantRead, propertiesText, rowAccountLine, rowAction, rowsFor,
  safeStatusUrl, splitGroups, toneOf, whenWords, accountName,
} from '../aiConnectionsModel'
import { AI_CONNECTION_STATES } from '@/app/features/aiHelp/aiConnectionWords'

const row = (over: Record<string, unknown> = {}) => ({
  connectionId: 'c1', provider: 'claude', status: 'active', account: 'personal', inmId: null, pausedBy: null, statusReason: null, ...over,
})

describe('reading the list', () => {
  it('keeps the server rows, words each state as the board does, never invents one', () => {
    const rows = parseConnections({ connections: [row(), row({ connectionId: 'c2', status: 'banana' }), row({ connectionId: 'bad id!' }), 'x', null] })
    expect(rows).toHaveLength(1)
    expect(rows[0]!.providerName).toBe('Claude')
    expect(rows[0]!.label).toBe(AI_CONNECTION_STATES.active.label)
  })

  it('a consent without a connection is only Solicitada or Rechazada', () => {
    const rows = parseConnections({ connections: [
      row({ connectionId: null, status: 'requested', finishByMs: 5 }), row({ connectionId: null, status: 'denied' }), row({ connectionId: null, status: 'active' }),
    ] })
    expect(rows.map((r) => r.status)).toEqual(['requested', 'denied'])
    expect(rows[0]!.finishByMs).toBe(5)
  })

  it('an unknown provider is «Otra IA compatible»; nothing but plain text names it', () => {
    expect(parseConnections({ connections: [row({ provider: 'gemini' })] })[0]!.providerName).toBe('Otra IA compatible')
  })

  it('a garbled answer is an empty list', () => {
    expect(parseConnections(null)).toEqual([])
    expect(parseConnections({ connections: 'x' })).toEqual([])
  })

  it('the provider status link is https only', () => {
    expect(safeStatusUrl('https://status.claude.com')).toBe('https://status.claude.com/')
    expect(safeStatusUrl('javascript:alert(1)')).toBeNull()
    expect(safeStatusUrl('http://x.test')).toBeNull()
    expect(safeStatusUrl(5)).toBeNull()
  })
})

describe('the board of states: one action each', () => {
  const act = (status: string, extra: Record<string, unknown> = {}) => rowAction({ status, pausedBy: null, statusUrl: null, ...extra } as never)
  it('follows b-ia-states', () => {
    expect(act('active')).toBe('view')
    expect(act('paused')).toBe('resume')
    expect(act('expired')).toBe('reauth')
    expect(act('reauth_needed')).toBe('reauth')
    expect(act('requested')).toBe('reauth')
    expect(act('denied')).toBe('howToAdd')
    expect(act('role_changed')).toBe('view')
    expect(act('suspended')).toBe('support')
    expect(act('revoked')).toBe('none')
  })
  it('the provider being down shows its status page when there is one', () => {
    expect(act('provider_unavailable', { statusUrl: 'https://status.openai.com/' })).toBe('status')
    expect(act('provider_unavailable')).toBe('view')
  })
  it('a pause the administradora made is not hers to lift', () => {
    expect(act('paused', { pausedBy: 'admin' })).toBe('view')
    expect(detailActions({ status: 'paused', pausedBy: 'admin' })).toEqual({ main: null, disconnect: true })
    expect(detailActions({ status: 'paused', pausedBy: 'person' })).toEqual({ main: 'resume', disconnect: true })
  })
  it('keeps a request id only when it is a plain id, never anything else', () => {
    const ok = 'reqAAAAAAAAAAAAAAAAAAAAAAAA1'
    const rows = parseConnections({ connections: [
      { connectionId: null, provider: 'claude', status: 'requested', requestId: ok },
      { connectionId: null, provider: 'claude', status: 'requested', requestId: '../x?y=1' },
      { connectionId: null, provider: 'claude', status: 'requested' },
    ] })
    expect(rows.map((r) => r.requestId)).toEqual([ok, null, null])
  })
  it('the page of a connection: Pausar or Reanudar or Autorizar otra vez, and Desconectar while it lives', () => {
    expect(detailActions({ status: 'active', pausedBy: null })).toEqual({ main: 'pause', disconnect: true })
    expect(detailActions({ status: 'reauth_needed', pausedBy: null })).toEqual({ main: 'reauth', disconnect: true })
    expect(detailActions({ status: 'expired', pausedBy: null })).toEqual({ main: 'reauth', disconnect: true })
    // FIX-IA22: the drawn Desconectar on Cambió tu rol; the server accepts it (it only takes the row off her list).
    expect(detailActions({ status: 'role_changed', pausedBy: null })).toEqual({ main: null, disconnect: true })
    expect(detailActions({ status: 'suspended', pausedBy: null })).toEqual({ main: null, disconnect: true })
    // a pause by the administradora stays hers while the provider is flagged down
    expect(detailActions({ status: 'provider_unavailable', pausedBy: 'admin' })).toEqual({ main: null, disconnect: true })
    expect(detailActions({ status: 'provider_unavailable', pausedBy: null })).toEqual({ main: 'pause', disconnect: true })
    expect(detailActions({ status: 'revoked', pausedBy: null })).toEqual({ main: null, disconnect: false })
  })
  it('colours: yellow = you fix it, grey = nothing happens, red = Oqupa decided', () => {
    expect(toneOf('reauth_needed')).toBe('warn')
    expect(toneOf('paused')).toBe('warn')
    expect(toneOf('expired')).toBe('neutral')
    expect(toneOf('revoked')).toBe('neutral')
    expect(toneOf('suspended')).toBe('bad')
    expect(toneOf('denied')).toBe('bad')
    expect(toneOf('active')).toBe('good')
  })
})

describe('the grant', () => {
  const answer = {
    grant: { groups: { publicaciones: 'preparar', analitica: 'ver', zzz: 'ejecutar', contactos: 'nope' }, resources: { scope: 'listings', listingIds: ['a', 'b c', 7], groupIds: [] } },
    effective: { publicaciones: 'ver' },
    policy: { maxMode: 'ver', groups: ['publicaciones'] },
    needsReconsent: false,
    grantVersion: 4,
  }
  it('is read group by group; anything unknown is off', () => {
    const g = parseGrantRead(answer)!
    expect(g.grant.groups.publicaciones).toBe('preparar')
    expect(g.grant.groups.contactos).toBe('none')
    expect(g.grant.groups.explorar).toBe('none')
    expect(Object.keys(g.grant.groups)).not.toContain('zzz')
    expect(g.grant.resources).toEqual({ scope: 'listings', listingIds: ['a'], groupIds: [] })
    expect(g.effective.publicaciones).toBe('ver')
    expect(g.grantVersion).toBe(4)
  })
  it('no grant, no screen', () => {
    expect(parseGrantRead({})).toBeNull()
    expect(parseGrantRead(null)).toBeNull()
  })
  it('a missing version is 1', () => {
    expect(parseGrantRead({ grant: {} })!.grantVersion).toBe(1)
  })

  it('a dash marks a mode the group does not have', () => {
    expect(modesInfo('explorar', null).offered).toEqual(['ver', 'ejecutar'])
    expect(modesInfo('analitica', null).offered).toEqual(['ver', 'preparar'])
  })
  it('the administradora\'s cap and removed groups grey a switch out', () => {
    const p = { maxMode: 'preparar' as const, groups: ['publicaciones', 'contactos'] }
    expect(modesInfo('publicaciones', p).allowed).toEqual(['ver', 'preparar'])
    expect(modesInfo('negocio', p).allowed).toEqual([])
    expect(modesInfo('contactos', { maxMode: 'off', groups: null }).allowed).toEqual([])
    expect(modesInfo('contactos', { maxMode: 'ejecutar', groups: null }).allowed).toEqual(['ver', 'preparar', 'ejecutar'])
  })
  it('a personal account has four groups, a company five (Perfil y negocio is only the company\'s)', () => {
    expect(rowsFor(false).map((r) => r.group)).toEqual(['explorar', 'publicaciones', 'analitica', 'contactos'])
    expect(rowsFor(true).map((r) => r.group)).toContain('negocio')
  })
  it('lit switches: Preparar includes Ver; a dash is never lit', () => {
    expect(litOf('preparar', ['ver', 'preparar', 'ejecutar'])).toEqual(['ver', 'preparar'])
    expect(litOf('ejecutar', ['ver', 'ejecutar'])).toEqual(['ver', 'ejecutar'])
    expect(litOf('none', ['ver'])).toEqual([])
  })
  it('adding a permission widens, taking one away does not', () => {
    expect(modesWiden({ publicaciones: 'ejecutar' }, { publicaciones: 'preparar' })).toBe(true)
    expect(modesWiden({ analitica: 'ver' }, {})).toBe(true)
    expect(modesWiden({ publicaciones: 'ver' }, { publicaciones: 'preparar', analitica: 'ver' })).toBe(false)
    expect(modesWiden({}, { publicaciones: 'preparar' })).toBe(false)
  })
  it('splits what she holds from what she does not', () => {
    const { held, notHeld } = splitGroups(false, { explorar: 'ver', publicaciones: 'none' })
    expect(held.map((r) => r.group)).toEqual(['explorar'])
    expect(notHeld.map((r) => r.group)).toEqual(['publicaciones', 'analitica', 'contactos'])
  })
})

describe('who and what it covers', () => {
  const admin = { member: { inmId: 'i1', inmName: 'Sol del Norte', role: 'admin' as const } }
  const none = { member: null }
  const company = { account: 'company' as const, inmId: 'i1', status: 'active' as const, statusReason: null }
  it('subtitle: company and role, or Cuenta personal', () => {
    expect(rowAccountLine({ ...company } as never, admin)).toBe('Sol del Norte · Administrador')
    expect(rowAccountLine({ account: 'personal', inmId: null, status: 'active', statusReason: null } as never, admin)).toBe('Cuenta personal')
  })
  it('after her role changed the company is named from the server\'s reason, without a role', () => {
    const r = { ...company, status: 'role_changed' as const, statusReason: 'Saliste de Sol del Norte.' }
    expect(accountName(r, none)).toBe('Sol del Norte')
    expect(rowAccountLine(r as never, none)).toBe('Sol del Norte')
  })
  it('Propiedades says what it reaches', () => {
    const g = (scope: string, ids: string[] = [], groups: Record<string, string> = { publicaciones: 'ver' }) =>
      ({ groups, resources: { scope, listingIds: scope === 'listings' ? ids : [], groupIds: scope === 'groups' ? ids : [] } }) as never
    expect(propertiesText(company, g('all'), admin)).toBe('Toda la inmobiliaria')
    expect(propertiesText(company, g('all'), { member: { inmId: 'i1', inmName: 'x', role: 'asesor' } })).toBe('Tu cartera asignada y las que te asignen después')
    expect(propertiesText({ ...company, account: 'personal' }, g('all'), none)).toBe('Todas tus propiedades')
    expect(propertiesText(company, g('listings', ['a', 'b']), admin)).toBe('2 propiedades que elegiste')
    expect(propertiesText(company, g('groups', ['g']), admin)).toBe('1 grupo de la inmobiliaria')
    expect(propertiesText(company, g('all', [], { explorar: 'ver' }), admin)).toBe('Tus guardados y a quién sigues')
    expect(propertiesText({ ...company, status: 'role_changed' }, g('all'), none)).toBe('Ninguna de la inmobiliaria')
  })
})

describe('who she is, never the wrong thing', () => {
  const co = { account: 'company' as const, inmId: 'i1', status: 'active' as const }
  it('a company connection never reads «Cuenta personal»: her role, «Asesor independiente», or nothing', () => {
    expect(roleLine(co, { member: { inmId: 'i1', inmName: 'x', role: 'asesor' } })).toBe('Asesor')
    expect(roleLine({ ...co, status: 'role_changed' }, { member: null, independent: true })).toBe('Asesor independiente')
    expect(roleLine(co, { member: null })).toBe('')
    expect(roleLine({ account: 'personal', inmId: null, status: 'active' }, { member: null })).toBe('Cuenta personal')
  })
  it('Solicitada names the AI and the time', () => {
    const r = parseConnections({ connections: [{ connectionId: null, provider: 'claude', status: 'requested', finishByMs: Date.UTC(2026, 11, 4, 15, 30) }] })[0]!
    expect(rowLine(r, 0)).toBe('Claude pidió conectarse. Termina antes de las 10:30.')
  })
})

describe('dates, in Lima', () => {
  const noon = Date.UTC(2026, 11, 4, 17, 0) // 12:00 in Lima
  it('today, yesterday, then the day', () => {
    expect(whenWords(Date.UTC(2026, 11, 4, 14, 18), noon)).toBe('Hoy 09:18')
    expect(whenWords(Date.UTC(2026, 11, 3, 14, 18), noon)).toBe('Ayer 09:18')
    expect(whenWords(Date.UTC(2026, 11, 1, 14, 18), noon)).toBe('1 dic')
    expect(whenWords(null, noon)).toBe('—')
  })
})
