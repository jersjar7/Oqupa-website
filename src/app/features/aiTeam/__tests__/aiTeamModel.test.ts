// IA-24 — what the administradora's Conexiones de IA decides, as plain functions.
import { describe, it, expect } from 'vitest'
import {
  parseTeam, teamActions, propsLine, policyCells, policyToArgs, policyFromRead, tapPolicyMode, leaverNotice, whoLine, type TeamRow,
} from '../aiTeamModel'

const raw = (over: Record<string, unknown> = {}) => ({
  connectionId: 'c1', uid: 'u1', memberName: 'Jorge Morales', provider: 'chatgpt', providerName: 'ChatGPT', providerLogo: null, status: 'active',
  label: 'Activa', scope: 'all', groups: { publicaciones: 'preparar', analitica: 'ver' }, pausedBy: null, createdAtMs: 1, lastUsedAtMs: 2, statusAtMs: 3, ...over,
})
const row = (over: Partial<TeamRow> = {}): TeamRow => ({ ...parseTeam({ connections: [raw()] }).rows[0]!, ...over })

describe('parseTeam', () => {
  it('reads rows and the policy; drops what it does not understand; never trusts an id', () => {
    const t = parseTeam({
      connections: [raw(), raw({ connectionId: '../x' }), raw({ status: 'wat' }), null, raw({ connectionId: 'c2', provider: 'zzz' })],
      policy: { maxMode: 'ver', groups: ['explorar', 'bogus'] }, inmobiliaria: { name: 'Sol del Norte' },
    })
    expect(t.rows.map((r) => r.connectionId)).toEqual(['c1', 'c2'])
    expect(t.rows[1]!.provider).toBe('other')
    expect(t.policy).toEqual({ maxMode: 'ver', groups: ['explorar'] })
    expect(t.inmName).toBe('Sol del Norte')
  })
  it('a missing policy is the server default (Preparar, every group)', () => {
    expect(parseTeam({ connections: [] }).policy).toEqual({ maxMode: 'preparar', groups: null })
  })
})

describe('teamActions (w-ia-agency)', () => {
  it('active: Pausar and Desconectar', () => expect(teamActions(row())).toEqual({ pause: true, resume: false, disconnect: true }))
  it('paused by an administradora: Reanudar and Desconectar', () => expect(teamActions(row({ status: 'paused', pausedBy: 'admin' }))).toEqual({ pause: false, resume: true, disconnect: true }))
  it('paused by the person herself: only Desconectar (the server refuses an admin lifting it)', () => expect(teamActions(row({ status: 'paused', pausedBy: 'person' }))).toEqual({ pause: false, resume: false, disconnect: true }))
  it('revoked: nothing', () => expect(teamActions(row({ status: 'revoked' }))).toEqual({ pause: false, resume: false, disconnect: false }))
  it('an expired or suspended one can still be disconnected, never paused', () => {
    expect(teamActions(row({ status: 'expired' }))).toEqual({ pause: false, resume: false, disconnect: true })
    expect(teamActions(row({ status: 'suspended' }))).toEqual({ pause: false, resume: false, disconnect: true })
  })
})

describe('words', () => {
  it('Propiedades by scope, in the drawing\'s words', () => {
    expect(propsLine(row({ scope: 'all' }))).toBe('Toda la inmobiliaria')
    expect(propsLine(row({ scope: 'listings' }))).toBe('Las propiedades que eligió')
    expect(propsLine(row({ scope: 'groups' }))).toBe('Los grupos que eligió')
    expect(propsLine(row({ status: 'revoked' }))).toBe('Ninguna')
  })
  it('who started it, with her role when the team list says it', () => {
    expect(whoLine(row(), new Map([['u1', { role: 'asesor' as const }]]))).toEqual({ name: 'Jorge Morales', sub: 'Asesor' })
    expect(whoLine(row({ status: 'revoked' }), new Map())).toEqual({ name: 'Jorge Morales', sub: 'Ya no está en el equipo' })
    expect(whoLine(row({ memberName: null }), new Map())).toEqual({ name: 'Una persona del equipo', sub: '' })
  })
  it('the leaver\'s notice names the latest ended connection of someone no longer in the team', () => {
    const rows = [row({ status: 'revoked', statusAtMs: Date.UTC(2026, 11, 8, 15) }), row({ connectionId: 'c9', uid: 'u9', memberName: 'Ana', status: 'revoked', statusAtMs: Date.UTC(2026, 11, 1, 15) })]
    expect(leaverNotice(rows, new Map(), 'Sol del Norte')).toBe('Jorge Morales salió del equipo el 8 de dic. Su conexión con Sol del Norte terminó al instante.')
    expect(leaverNotice(rows, new Map([['u1', { role: 'asesor' as const }], ['u9', { role: 'asesor' as const }]]), 'Sol del Norte')).toBeNull()
  })
})

describe('Política (w-ia-policy): the server keeps one ceiling and the groups kept', () => {
  it('cells: a mode is on when the group is kept and the mode is within the ceiling; a dash where the group lacks the mode', () => {
    const c = policyCells({ maxMode: 'preparar', groups: ['publicaciones', 'analitica'] })
    expect(c.publicaciones).toEqual({ kept: true, ver: 'on', preparar: 'on', ejecutar: 'off' })
    expect(c.analitica).toEqual({ kept: true, ver: 'on', preparar: 'on', ejecutar: 'none' })
    expect(c.explorar).toEqual({ kept: false, ver: 'off', preparar: 'none', ejecutar: 'off' })
  })
  it('null groups = every group kept', () => expect(policyCells({ maxMode: 'ver', groups: null }).negocio.kept).toBe(true))
  it('tapping a mode sets the ceiling; tapping the ceiling again lowers it one step, Ver again turns it off', () => {
    expect(tapPolicyMode('ejecutar', 'ver')).toBe('ver')
    expect(tapPolicyMode('ver', 'ejecutar')).toBe('ejecutar')
    expect(tapPolicyMode('preparar', 'preparar')).toBe('ver')
    expect(tapPolicyMode('ver', 'ver')).toBe('off')
  })
  it('saving sends exactly the ceiling and the groups kept; every group kept sends null', () => {
    expect(policyToArgs({ maxMode: 'ver', groups: ['explorar', 'publicaciones'] })).toEqual({ maxMode: 'ver', groups: ['explorar', 'publicaciones'] })
    expect(policyToArgs({ maxMode: 'preparar', groups: ['explorar', 'publicaciones', 'analitica', 'contactos', 'negocio'] })).toEqual({ maxMode: 'preparar', groups: null })
  })
  it('the page state starts from the read policy', () => {
    expect(policyFromRead({ maxMode: 'off', groups: null })).toEqual({ maxMode: 'off', groups: ['explorar', 'publicaciones', 'analitica', 'contactos', 'negocio'] })
  })
})
