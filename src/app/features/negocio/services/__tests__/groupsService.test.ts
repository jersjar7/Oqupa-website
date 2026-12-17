// LST-05 — what the website sends for groups and bulk actions, and how it
// reads the answers (oqupa/functions/lib/gateway/group-run.js, bulk-run.js).
import { describe, it, expect, vi, beforeEach } from 'vitest'

const net = vi.hoisted(() => ({ call: vi.fn() }))
vi.mock('@/app/features/inmobiliaria/services/membershipService', () => ({ call: (...a: unknown[]) => net.call(...a) }))

import { BULK_MAX, createGroup, listGroups, runBulk, summary } from '../groupsService'

beforeEach(() => { net.call.mockReset() })

describe('groupsService', () => {
  it('group.list in the inmobiliaria\'s account; malformed rows are dropped', async () => {
    net.call.mockResolvedValue({ ok: true, data: { groups: [{ id: 'g1', name: 'Alquileres', count: 12 }, { id: '../x', name: 'Mala' }, { id: 'g2', name: '' }] } })
    const out = await listGroups('inmA', 'k-0123456789abcdef')
    expect(net.call.mock.calls[0]![0]).toMatchObject({ command: 'group.list', accountKey: 'inm_inmA', target: { kind: 'account', id: 'mine' }, args: {} })
    expect(out).toEqual({ ok: true, groups: [{ id: 'g1', name: 'Alquileres', count: 12 }] })
  })

  it('group.create sends the name and answers the new id', async () => {
    net.call.mockResolvedValue({ ok: true, data: { status: 'applied', groupId: 'g9' } })
    expect(await createGroup('inmA', 'Proyecto Los Ejidos', 'k1-0123456789abcdef')).toEqual({ ok: true, groupId: 'g9' })
    expect(net.call.mock.calls[0]![0]).toMatchObject({ command: 'group.create', args: { name: 'Proyecto Los Ejidos' }, idempotencyKey: 'k1-0123456789abcdef' })
  })

  it('the gate: 6 listings moved in ONE request; assigned in ONE request', async () => {
    const ids = ['L1', 'L2', 'L3', 'L4', 'L5', 'L6']
    net.call.mockImplementation(async (env: { args: { listingIds: string[] } }) => ({
      ok: true, data: { status: 'applied', results: env.args.listingIds.map((id) => ({ id, status: 'applied', eventId: `e_${id}` })) },
    }))
    const moved = await runBulk('inmA', ids, { action: 'setGroup', groupId: 'g1' }, (i) => `move-key-${i}-0123456789`)
    const assigned = await runBulk('inmA', ids, { action: 'assign', asesorUid: 'lucia' }, (i) => `assign-key-${i}-0123456789`)
    expect(net.call).toHaveBeenCalledTimes(2)
    expect(net.call.mock.calls[0]![0]).toMatchObject({ command: 'listing.bulk', args: { action: 'setGroup', listingIds: ids, groupId: 'g1' } })
    expect(net.call.mock.calls[1]![0]).toMatchObject({ command: 'listing.bulk', args: { action: 'assign', listingIds: ids, asesorUid: 'lucia' } })
    expect(summary(moved)).toEqual({ applied: 6, refusedMessage: null })
    expect(assigned.items.map((r) => r.eventId)).toEqual(ids.map((id) => `e_${id}`))
  })

  it('more than BULK_MAX go as several requests, each with its own key; pause sends what each row showed', async () => {
    const ids = Array.from({ length: BULK_MAX + 3 }, (_, i) => `L${i}`)
    net.call.mockImplementation(async (env: { args: { listingIds: string[] } }) => ({
      ok: true, data: { results: env.args.listingIds.map((id) => ({ id, status: 'applied', eventId: `e${id}` })) },
    }))
    const expected = Object.fromEntries(ids.map((id) => [id, { version: 2, status: 'active' }]))
    await runBulk('inmA', ids, { action: 'pause', expected }, (i) => `pause-key-${i}-0123456789`)
    expect(net.call).toHaveBeenCalledTimes(2)
    expect(net.call.mock.calls[0]![0].args.listingIds).toHaveLength(BULK_MAX)
    expect(Object.keys(net.call.mock.calls[1]![0].args.expected)).toEqual(['L50', 'L51', 'L52'])
    expect(net.call.mock.calls.map((c) => c[0].idempotencyKey)).toEqual(['pause-key-0-0123456789', 'pause-key-1-0123456789'])
  })

  it('partial: the first refusal\'s words; refused whole: its words for each; lost: retried later', async () => {
    net.call.mockResolvedValueOnce({ ok: true, data: { status: 'partial', results: [{ id: 'L1', status: 'applied', eventId: 'e1' }, { id: 'L2', status: 'refused', refusal: { code: 'stale', message: 'Alguien cambió esto mientras lo editabas. Vuelve a abrirlo.' } }] } })
    const partial = await runBulk('inmA', ['L1', 'L2'], { action: 'undo' }, () => 'k-0123456789abcdef')
    expect(net.call.mock.calls[0]![0].args).toEqual({ action: 'undo', eventIds: ['L1', 'L2'] })
    expect(summary(partial)).toEqual({ applied: 1, refusedMessage: 'Alguien cambió esto mientras lo editabas. Vuelve a abrirlo.' })
    net.call.mockResolvedValueOnce({ ok: false, thrown: false, code: 'plan', reason: null, message: 'Tu plan no incluye esto.', extra: {} })
    const refused = await runBulk('inmA', ['L1'], { action: 'assign', asesorUid: 'x' }, () => 'k-0123456789abcdef')
    expect(refused.refusal?.message).toBe('Tu plan no incluye esto.')
    expect(summary(refused).refusedMessage).toBe('Tu plan no incluye esto.')
    net.call.mockResolvedValueOnce({ ok: false, thrown: true, code: 'error', reason: null, message: 'x', extra: {} })
    expect((await runBulk('inmA', ['L1'], { action: 'assign', asesorUid: 'x' }, () => 'k-0123456789abcdef')).lost).toBe(true)
  })
})
