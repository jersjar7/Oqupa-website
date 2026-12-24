import { describe, it, expect } from 'vitest'
import type { ActivityEvent } from '@/app/features/activity/lib/activityDisplay'
import { parseApproval } from '@/app/features/aiApprovals/approvalsModel'
import { buildFeed, canUndoAi, dayHeading, groupByDay, inPeriod, matches, subLine, titleOf, undoWords } from '../aiActivityModel'

const NOW = Date.UTC(2026, 11, 9, 15, 0) // 10:00 Lima
const ev = (id: string, over: Partial<ActivityEvent> = {}): ActivityEvent => ({
  id, at: new Date(NOW - 3_600_000), actor: { kind: 'ai', uid: 'me', client: 'chatgpt' }, via: 'mcp', accountKey: 'me', command: 'listing.update',
  target: { kind: 'listing', id: 'l1' }, before: { description: 'a', version: 2 }, after: { description: 'b', version: 3 }, result: 'applied', refusal: null,
  undo: { possible: true, until: new Date(NOW + 86_400_000) }, ...over,
})
const approval = (over: Record<string, unknown> = {}) => parseApproval('ap1', {
  status: 'approved', requestedBy: { kind: 'ai', connectionId: 'c1' }, command: { command: 'listing.update', args: { description: 'b' } },
  resultEventId: 'e2', requestEventId: 'e9', decidedAt: { toMillis: () => NOW - 1_800_000 }, createdAt: { toMillis: () => NOW - 7_200_000 }, ...over,
})!

describe('buildFeed', () => {
  it('keeps an AI\'s rows and the rows she made by approving an AI\'s request; leaves out everything else', () => {
    const events = [
      ev('e1'),
      ev('e2', { actor: { kind: 'person', uid: 'me', client: null }, via: 'web' }),
      ev('e3', { actor: { kind: 'person', uid: 'me', client: null }, via: 'web' }),
      ev('e4', { actor: { kind: 'person', uid: 'me', client: null }, command: 'undo' }),
      ev('e5', { command: 'listing.create' }),
    ]
    const ids = buildFeed(events, [approval()]).map((i) => i.id)
    expect(ids.sort()).toEqual(['e1', 'e2'])
  })
  it('newest first', () => {
    const feed = buildFeed([ev('a', { at: new Date(NOW - 2 * 3_600_000) }), ev('b')], [])
    expect(feed.map((i) => i.id)).toEqual(['b', 'a'])
  })
  it('a refused row is «No disponible» when Oqupa answered with the neutral line, else Rechazada; a waiting one links its approval', () => {
    const feed = buildFeed([
      ev('r1', { result: 'refused', refusal: { code: 'not_available', message: 'Esto no está disponible para esta cuenta.' }, undo: null }),
      ev('r2', { result: 'refused', refusal: { code: 'not_found', message: 'No encontramos esa propiedad en esta cuenta.' }, undo: null }),
      ev('e9', { result: 'pending_approval', undo: null, command: 'listing.setStatus', after: { status: 'active' } }),
    ], [approval({ status: 'pending' })])
    const by = Object.fromEntries(feed.map((i) => [i.id, i]))
    expect(by.r1!.outcome).toBe('unavailable')
    expect(by.r2!.outcome).toBe('refused')
    expect(by.e9!.outcome).toBe('waiting')
    expect(by.e9!.waitingApproval?.id).toBe('ap1')
  })
})

describe('filters and words', () => {
  const feed = buildFeed([
    ev('c'), ev('r', { result: 'refused', refusal: { code: 'not_found', message: 'x' }, undo: null }), ev('w', { result: 'pending_approval', undo: null }),
    ev('u', { undo: { possible: false, undoneByEventId: 'x' } }),
  ], [])
  const f = (x: 'all' | 'changes' | 'refused' | 'waiting') => feed.filter((i) => matches(i, x)).map((i) => i.id).sort()
  it('Todo, Cambios, Rechazadas, Esperan tu respuesta', () => {
    expect(f('all')).toEqual(['c', 'r', 'u', 'w'])
    expect(f('changes')).toEqual(['c', 'u'])
    expect(f('refused')).toEqual(['r'])
    expect(f('waiting')).toEqual(['w'])
  })
  it('titles read like the drawing', () => {
    const t = (e: Partial<ActivityEvent>) => titleOf(buildFeed([ev('x', e)], [])[0]!)
    expect(t({})).toBe('ChatGPT cambió la descripción')
    expect(t({ command: 'listing.setStatus', after: { status: 'active', version: 4 } })).toBe('ChatGPT publicó una casa')
    expect(t({ command: 'listing.delete', after: { version: 4 } })).toBe('ChatGPT quitó una casa')
    expect(t({ after: { price: { amount: 1, currency: 'USD' }, version: 4 } })).toBe('ChatGPT cambió un precio')
    expect(t({ result: 'refused', refusal: { code: 'x', message: 'y' } })).toBe('ChatGPT pidió una edición que no se hizo')
    expect(t({ actor: { kind: 'ai', uid: 'me', client: 'claude' } })).toBe('Claude cambió la descripción')
  })
  it('the second line says who prepared and who approved', () => {
    const via = buildFeed([ev('e2', { actor: { kind: 'person', uid: 'me', client: null } })], [approval()])[0]!
    expect(subLine(via, 'Casa en Los Tallanes')).toBe('Casa en Los Tallanes · Tu IA lo preparó · aprobaste 9:30')
    expect(subLine(buildFeed([ev('d')], [])[0]!, 'Casa en Castilla')).toBe('Casa en Castilla · ChatGPT lo hizo con tu sí')
  })
})

describe('canUndoAi (Deshacer)', () => {
  it('offered for an applied, undoable change in her account, inside its window', () => expect(canUndoAi(ev('a'), 'me', new Date(NOW))).toBe(true))
  it('also a status change and Reservada, which the server can now reverse', () => {
    expect(canUndoAi(ev('a', { command: 'listing.setStatus', after: { status: 'active', version: 3 } }), 'me', new Date(NOW))).toBe(true)
    expect(canUndoAi(ev('a', { command: 'listing.setAvailability', after: { availability: 'reserved', version: 3 } }), 'me', new Date(NOW))).toBe(true)
  })
  it('never for what it cannot reverse, someone else\'s account, a past window, an undone row or a refusal', () => {
    expect(canUndoAi(ev('a', { command: 'listing.delete' }), 'me', new Date(NOW))).toBe(false)
    expect(canUndoAi(ev('a', { after: { price: 1, version: 3 } }), 'me', new Date(NOW))).toBe(false)
    expect(canUndoAi(ev('a'), 'other', new Date(NOW))).toBe(false)
    expect(canUndoAi(ev('a', { undo: { possible: true, until: new Date(NOW - 1) } }), 'me', new Date(NOW))).toBe(false)
    expect(canUndoAi(ev('a', { undo: { possible: true, until: new Date(NOW + 1000), undoneByEventId: 'z' } }), 'me', new Date(NOW))).toBe(false)
    expect(canUndoAi(ev('a', { result: 'refused' }), 'me', new Date(NOW))).toBe(false)
  })
  it('the confirm line says what comes back', () => expect(undoWords({ kind: 'description' })).toBe('La descripción vuelve a como estaba antes de este cambio.'))
})

describe('days', () => {
  it('headings in Lima time', () => {
    expect(dayHeading(new Date(NOW), NOW)).toBe('HOY · 9 DE DICIEMBRE')
    expect(dayHeading(new Date(NOW - 86_400_000), NOW)).toBe('AYER · 8 DE DICIEMBRE')
  })
  it('groups in order and filters by period', () => {
    const feed = buildFeed([ev('a'), ev('b', { at: new Date(NOW - 86_400_000) })], [])
    expect(groupByDay(feed, NOW).map((g) => [g.heading, g.items.length])).toEqual([['HOY · 9 DE DICIEMBRE', 1], ['AYER · 8 DE DICIEMBRE', 1]])
    expect(inPeriod(new Date(NOW - 86_400_000), 'today', NOW)).toBe(false)
    expect(inPeriod(new Date(NOW - 86_400_000), 'week', NOW)).toBe(true)
  })
})
