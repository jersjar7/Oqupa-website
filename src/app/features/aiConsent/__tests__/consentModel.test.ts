import { describe, it, expect } from 'vitest'
import {
  blockedLine, buildGrant, hasAnyPermission, litModes, propertiesLine, resourceReady, safeDenied, safeFinish, summaryLines,
  tapMode, visibleRows, whatIsNew, type AccountDetail, type ModesInfo,
} from '../consentModel'

const FULL: ModesInfo = { offered: ['ver', 'preparar', 'ejecutar'], allowed: ['ver', 'preparar', 'ejecutar'] }
const CAPPED: ModesInfo = { offered: ['ver', 'preparar', 'ejecutar'], allowed: ['ver', 'preparar'] }
const NONE: ModesInfo = { offered: ['ver', 'preparar', 'ejecutar'], allowed: [] }
const EXPLORAR: ModesInfo = { offered: ['ver', 'ejecutar'], allowed: ['ver', 'ejecutar'] }

describe('the permission table', () => {
  it('Preparar lights Ver too; Ejecutar lights all three', () => {
    expect(litModes(FULL.offered, 'none')).toEqual([])
    expect(litModes(FULL.offered, 'ver')).toEqual(['ver'])
    expect(litModes(FULL.offered, 'preparar')).toEqual(['ver', 'preparar'])
    expect(litModes(FULL.offered, 'ejecutar')).toEqual(['ver', 'preparar', 'ejecutar'])
    expect(litModes(EXPLORAR.offered, 'ejecutar')).toEqual(['ver', 'ejecutar'])
  })

  it('tapping raises, tapping the top one steps down, and everything starts off', () => {
    expect(tapMode(FULL, 'none', 'ver')).toBe('ver')
    expect(tapMode(FULL, 'ver', 'preparar')).toBe('preparar')
    expect(tapMode(FULL, 'preparar', 'preparar')).toBe('ver')
    expect(tapMode(FULL, 'ver', 'ver')).toBe('none')
    expect(tapMode(FULL, 'ejecutar', 'ver')).toBe('ver')
    expect(tapMode(EXPLORAR, 'ejecutar', 'ejecutar')).toBe('ver')
  })

  it('a mode the inmobiliaria\'s policy takes away, or the group does not have, never changes anything', () => {
    expect(tapMode(CAPPED, 'preparar', 'ejecutar')).toBe('preparar')
    expect(tapMode(NONE, 'none', 'ver')).toBe('none')
    expect(tapMode(EXPLORAR, 'ver', 'preparar')).toBe('ver')
  })

  it('says why a row is grey, in the drawn words', () => {
    expect(blockedLine(FULL)).toBeNull()
    expect(blockedLine(CAPPED)).toBe('Ejecutar: tu inmobiliaria no lo permite')
    expect(blockedLine(NONE)).toBe('Tu inmobiliaria no lo permite')
  })

  it('draws only the groups the server offers, in the drawn order', () => {
    const d = { modes: { analitica: FULL, explorar: FULL, publicaciones: FULL } } as unknown as AccountDetail
    expect(visibleRows(d).map((r) => r.group)).toEqual(['explorar', 'publicaciones', 'analitica'])
  })
})

describe('the grant that is sent', () => {
  it('carries only the groups that are on, and the properties she chose', () => {
    expect(buildGrant({ explorar: 'none', publicaciones: 'preparar', analitica: 'ver' }, { kind: 'all' })).toEqual({
      groups: { publicaciones: 'preparar', analitica: 'ver' }, resources: { scope: 'all', listingIds: [], groupIds: [] },
    })
    expect(buildGrant({ publicaciones: 'ver' }, { kind: 'listings', ids: ['a', 'b', 'a'] }).resources).toEqual({ scope: 'listings', listingIds: ['a', 'b'], groupIds: [] })
    expect(buildGrant({ publicaciones: 'ver' }, { kind: 'groups', ids: ['g'] }).resources).toEqual({ scope: 'groups', listingIds: [], groupIds: ['g'] })
  })

  it('nothing on means nothing to send; a limited choice needs at least one item and at most 50', () => {
    expect(hasAnyPermission({ explorar: 'none', analitica: 'none' })).toBe(false)
    expect(hasAnyPermission({ explorar: 'none', analitica: 'ver' })).toBe(true)
    expect(resourceReady({ kind: 'all' })).toBe(true)
    expect(resourceReady({ kind: 'listings', ids: [] })).toBe(false)
    expect(resourceReady({ kind: 'groups', ids: [] })).toBe(false)
    expect(resourceReady({ kind: 'listings', ids: Array.from({ length: 51 }, (_, i) => `l${i}`) })).toBe(false)
  })
})

describe('the review and «pide un permiso más»', () => {
  const had = { groups: { publicaciones: 'preparar', analitica: 'ver' }, resources: { scope: 'all', listingIds: [], groupIds: [] } } as never
  const wants = { groups: { publicaciones: 'preparar', analitica: 'ver', explorar: 'ver' }, resources: { scope: 'all', listingIds: [], groupIds: [] } } as never

  it('one line per group that is on, with the mode in words', () => {
    expect(summaryLines(had).map((l) => `${l.label}: ${l.words}`)).toEqual(['Publicaciones: ver y preparar', 'Analítica e informes: ver'])
    expect(summaryLines(null)).toEqual([])
  })

  it('what is new is only what rose, and wider properties count', () => {
    expect(whatIsNew(had, wants).groups.map((g) => g.label)).toEqual(['Explorar y guardar'])
    expect(whatIsNew(had, had)).toEqual({ groups: [], resources: false })
    const limited = { groups: { publicaciones: 'ver' }, resources: { scope: 'listings', listingIds: ['a'], groupIds: [] } } as never
    const wider = { groups: { publicaciones: 'ver' }, resources: { scope: 'listings', listingIds: ['a', 'b'], groupIds: [] } } as never
    const all = { groups: { publicaciones: 'ver' }, resources: { scope: 'all', listingIds: [], groupIds: [] } } as never
    expect(whatIsNew(limited, wider).resources).toBe(true)
    expect(whatIsNew(limited, all).resources).toBe(true)
    expect(whatIsNew(all, limited).resources).toBe(false)
    const grp = { groups: { publicaciones: 'ver' }, resources: { scope: 'groups', listingIds: [], groupIds: ['g'] } } as never
    expect(whatIsNew(limited, grp).resources).toBe(true)
    expect(whatIsNew(null, limited).resources).toBe(true)
  })

  it('the properties line says what the connection reaches, including «las que te asignen después»', () => {
    expect(propertiesLine('portfolio', { kind: 'all' }, 4, [])).toBe('Tus 4 propiedades asignadas y las que te asignen después')
    expect(propertiesLine('company', { kind: 'all' }, 9, [])).toBe('Toda la inmobiliaria')
    expect(propertiesLine('personal', { kind: 'listings', ids: ['a', 'b'] }, 9, [])).toBe('2 propiedades que elegiste')
    expect(propertiesLine('company', { kind: 'groups', ids: ['g'] }, 0, ['Casas en venta'])).toBe('El grupo Casas en venta')
  })
})

describe('where the browser may go (never an open redirect)', () => {
  const BASE = 'https://mcp.test'
  it('the yes goes only to the server\'s own /oauth/finish', () => {
    expect(safeFinish('https://mcp.test/oauth/finish?req=r&t=x', BASE)).toBe('https://mcp.test/oauth/finish?req=r&t=x')
    for (const bad of ['https://evil.example/oauth/finish?req=r', 'https://mcp.test/other', 'http://mcp.test/oauth/finish', 'javascript:alert(1)',
      'https://mcp.test.evil.example/oauth/finish', '//evil.example/oauth/finish', 42, null, undefined, 'https://user@evil.example/oauth/finish']) {
      expect(safeFinish(bad, BASE), String(bad)).toBeNull()
    }
  })

  it('the no goes only to the callback host the page showed', () => {
    expect(safeDenied('https://chatgpt.com/connector_platform_oauth_redirect?error=access_denied', 'chatgpt.com')).toContain('error=access_denied')
    for (const bad of ['https://evil.example/cb', 'https://chatgpt.com.evil.example/cb', 'javascript:alert(1)', 'http://chatgpt.com/cb', 7, null]) {
      expect(safeDenied(bad, 'chatgpt.com'), String(bad)).toBeNull()
    }
    expect(safeDenied('http://localhost:6274/cb?error=access_denied', 'localhost:6274')).not.toBeNull()
  })
})
