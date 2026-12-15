// @vitest-environment jsdom
// ASI-02 — what the website remembers, in this browser only, about a notice
// left ready after a move or a cancel: "Falta enviarle el aviso", then
// "Moviendo · esperando a…" until the asesor says the buyer answered, and a
// cancelled visit struck through until its week ends. Nothing here is sent to
// the server; a browser that blocks storage simply forgets.
import { describe, it, expect, beforeEach, vi } from 'vitest'
import type { AgendaVisit } from '../visitasService'
import { clearNotice, cancelledKeepUntil, movingVisit, readNotices, saveNotice } from '../visitNotices'

const NOW = new Date('2026-12-12T17:00:00Z')
const v = (over: Partial<AgendaVisit> = {}): AgendaVisit => ({
  visitId: 'v1', version: 2, accountKey: 'me', listingId: 'l1', leadId: null,
  start: '2026-12-14T15:00:00.000Z', end: '2026-12-14T15:30:00.000Z', local: '2026-12-14 10:00',
  buyerName: 'Daniel Prueba', bookedVia: 'asesor', bookedAt: null, reminderAt: null, reminderSentAt: null, handover: null,
  listing: { title: 'Casa', photo: null, active: true, district: null, operationType: null, price: null, currency: null, propertyType: null, bedrooms: null, areaM2: null },
  ...over,
})

beforeEach(() => { localStorage.clear() })

describe('notices', () => {
  it('kept per person; a moved one until the visit starts', () => {
    saveNotice('me', { visitId: 'v1', kind: 'moved', state: 'pending', version: 2, keepUntil: '2026-12-14T15:00:00.000Z' })
    expect(readNotices('me', NOW).v1).toMatchObject({ kind: 'moved', state: 'pending' })
    expect(readNotices('other', NOW)).toEqual({})
    expect(readNotices('me', new Date('2026-12-14T15:00:00Z'))).toEqual({})
  })
  it('sent, then cleared when the buyer answered', () => {
    saveNotice('me', { visitId: 'v1', kind: 'moved', state: 'sent', sentAt: NOW.toISOString(), version: 2, keepUntil: '2026-12-14T15:00:00.000Z' })
    expect(readNotices('me', NOW).v1!.state).toBe('sent')
    clearNotice('me', 'v1')
    expect(readNotices('me', NOW)).toEqual({})
  })
  it('a moved visit shows Moviendo only while it is the same version as after the move', () => {
    const notices = { v1: { visitId: 'v1', kind: 'moved' as const, state: 'sent' as const, version: 2, keepUntil: '2026-12-14T15:00:00.000Z' } }
    expect(movingVisit(notices, v())).toBe(true)
    expect(movingVisit(notices, v({ version: 3 }))).toBe(false)
    expect(movingVisit({ v1: { ...notices.v1, state: 'pending' as const } }, v())).toBe(false)
  })
  it('a cancelled visit is kept, with what the week needs to draw it, until its week ends', () => {
    expect(cancelledKeepUntil(v())).toBe('2026-12-21T05:00:00.000Z')
    saveNotice('me', { visitId: 'v1', kind: 'cancelled', state: 'pending', notify: true, version: 3, keepUntil: cancelledKeepUntil(v()), visit: v() })
    expect(readNotices('me', NOW).v1!.visit!.buyerName).toBe('Daniel Prueba')
  })
  it('a browser that refuses storage forgets, and nothing breaks', () => {
    const spy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked') })
    const set = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked') })
    expect(() => saveNotice('me', { visitId: 'v1', kind: 'moved', state: 'pending', version: 2, keepUntil: '2026-12-14T15:00:00.000Z' })).not.toThrow()
    expect(readNotices('me', NOW)).toEqual({})
    spy.mockRestore(); set.mockRestore()
  })
  it('garbage in storage reads as nothing', () => {
    localStorage.setItem('oqupa.visitas.notices.v1.me', '{not json')
    expect(readNotices('me', NOW)).toEqual({})
    localStorage.setItem('oqupa.visitas.notices.v1.me', JSON.stringify({ v1: { kind: 'other' } }))
    expect(readNotices('me', NOW)).toEqual({})
  })
})
