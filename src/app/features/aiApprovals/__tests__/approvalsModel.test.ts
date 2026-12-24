import { describe, it, expect } from 'vitest'
import {
  parseApproval, stateOf, canDecide, pendingCount, titleOf, headingOf, dayTime, stateLine, kindOf, whyWaits, stateBanner,
  type ApprovalState, type ConnectionFacts,
} from '../approvalsModel'

const NOW = Date.UTC(2026, 11, 9, 15, 0) // 10:00 in Lima
const ts = (ms: number) => ({ toMillis: () => ms })
const doc = (over: Record<string, unknown> = {}) => ({
  status: 'pending', accountKey: 'me', listingId: 'l1', requestedBy: { kind: 'ai', uid: 'me', connectionId: 'c1' },
  command: { command: 'listing.setStatus', args: { status: 'active' }, target: { kind: 'listing', id: 'l1' }, expectedVersion: 3 },
  preview: { fields: ['status'], before: { status: 'draft' }, after: { status: 'active' } },
  createdAt: ts(NOW - 3_600_000), expiresAt: ts(NOW + 23 * 3_600_000), decidedAt: null, ...over,
})
const conns: ConnectionFacts = new Map([['c1', { status: 'active', provider: 'chatgpt' }]])

describe('parseApproval', () => {
  it('reads a stored request and classifies it', () => {
    const a = parseApproval('a1', doc())!
    expect(a).toMatchObject({ id: 'a1', status: 'pending', kind: 'publish', listingId: 'l1', connectionId: 'c1', byAi: true })
  })
  it('never guesses: a bad id, status or command is dropped', () => {
    expect(parseApproval('../x', doc())).toBeNull()
    expect(parseApproval('a1', doc({ status: 'weird' }))).toBeNull()
    expect(parseApproval('a1', doc({ command: {} }))).toBeNull()
    expect(parseApproval('a1', null)).toBeNull()
  })
  it('the AI\'s own description text replaces the redacted preview, so she approves exactly the words she reads', () => {
    const a = parseApproval('a1', doc({
      command: { command: 'listing.update', args: { description: 'Nuevo texto largo de la casa.' } },
      preview: { before: { description: 'Antes.' }, after: { description: '[oculto]' } }, proposedText: 'Nuevo texto largo de la casa.',
    }))!
    expect(a.kind).toBe('description')
    expect(a.changes[0]).toMatchObject({ before: 'Antes.', after: 'Nuevo texto largo de la casa.' })
  })
  it('kinds', () => {
    expect(kindOf('listing.update', { price: { amount: 1, currency: 'USD' } })).toBe('price')
    expect(kindOf('listing.delete', {})).toBe('delete')
    expect(kindOf('listing.setStatus', { status: 'sold' })).toBe('status')
    expect(kindOf('listing.setAvailability', { availability: 'reserved' })).toBe('availability')
    expect(kindOf('house.join', {})).toBe('other')
  })
})

describe('stateOf (b-ia-ap-states)', () => {
  const st = (over: Record<string, unknown>, c: ConnectionFacts = conns): ApprovalState => stateOf(parseApproval('a1', doc(over))!, c, NOW)
  it('waiting', () => expect(st({})).toBe('pending'))
  it('the server\'s own final states', () => {
    expect(st({ status: 'approved' })).toBe('approved')
    expect(st({ status: 'rejected' })).toBe('rejected')
    expect(st({ status: 'expired' })).toBe('expired')
    expect(st({ status: 'stale' })).toBe('changed')
    expect(st({ status: 'failed' })).toBe('failed')
  })
  it('past its time it reads Venció even before the sweep marks it, and cannot be decided', () => {
    const s = st({ expiresAt: ts(NOW - 1000) })
    expect(s).toBe('expired'); expect(canDecide(s)).toBe(false)
  })
  it('a paused connection is En pausa; a gone one is Permiso retirado; neither can be decided', () => {
    expect(st({}, new Map([['c1', { status: 'paused', provider: 'chatgpt' }]]))).toBe('paused')
    expect(st({}, new Map([['c1', { status: 'revoked', provider: 'chatgpt' }]]))).toBe('revoked')
    expect(st({}, new Map())).toBe('revoked')
    expect(canDecide('paused') || canDecide('revoked')).toBe(false)
  })
  it('the count on the tab is only what she can still decide', () => {
    const items = [parseApproval('a1', doc())!, parseApproval('a2', doc({ expiresAt: ts(NOW - 1) }))!, parseApproval('a3', doc({ status: 'approved' }))!]
    expect(pendingCount(items, conns, NOW)).toBe(1)
  })
})

describe('words', () => {
  const a = parseApproval('a1', doc())!
  it('titles name the thing asked', () => {
    expect(titleOf(a, 'Casa en Los Álamos')).toBe('Publicar casa en Los Álamos')
    expect(titleOf(parseApproval('a', doc({ command: { command: 'listing.delete', args: {} } }))!, 'Casa en Castilla')).toBe('Quitar casa en Castilla')
    expect(titleOf(parseApproval('a', doc({ command: { command: 'listing.setStatus', args: { status: 'sold' } } }))!, 'Casa en Castilla')).toBe('Marcar casa en Castilla como vendida')
  })
  it('headings follow the state: quiere / quería / publicó', () => {
    expect(headingOf(a, 'pending', 'ChatGPT')).toBe('ChatGPT quiere publicar una casa')
    expect(headingOf(a, 'expired', 'ChatGPT')).toBe('ChatGPT quería publicar una casa')
    expect(headingOf(a, 'approved', 'ChatGPT')).toBe('ChatGPT publicó una casa')
  })
  it('the one line of what yes does', () => expect(whyWaits(a)).toBe('Publica algo que todos verán'))
  it('days in Lima time, 24-hour', () => {
    expect(dayTime(NOW - 3_600_000, NOW)).toBe('hoy 9:00')
    expect(dayTime(NOW - 86_400_000 - 3_600_000, NOW)).toBe('ayer 9:00')
    expect(dayTime(NOW + 22 * 3_600_000, NOW)).toBe('mañana 8:00')
  })
  it('each state\'s line', () => {
    expect(stateLine(a, 'pending', 'ChatGPT', NOW)).toBe('ChatGPT · pedido 9:00')
    expect(stateLine({ ...a, decidedAtMs: NOW - 1_800_000 }, 'approved', 'ChatGPT', NOW)).toBe('ChatGPT · aprobada hoy 9:30')
    expect(stateLine(a, 'paused', 'ChatGPT', NOW)).toBe('ChatGPT · conexión en pausa')
    expect(stateLine(a, 'revoked', 'ChatGPT', NOW)).toBe('ChatGPT · retiraste el permiso')
  })
  it('banners: stale says nothing was applied; expired says nothing was done', () => {
    expect(stateBanner('changed')).toMatchObject({ title: 'La publicación cambió desde que tu IA lo pidió', line: 'No se aplicó ningún cambio.' })
    expect(stateBanner('expired')!.line).toBe('Pasó el tiempo para aprobarla, así que no se hizo nada.')
    expect(stateBanner('pending')).toBeNull()
  })
})
