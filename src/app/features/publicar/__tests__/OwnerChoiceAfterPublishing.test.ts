// PUB-41 — «Sí, soy el dueño» after publishing: she joins the house first (house.join), and only once the server
// applied it does the offer wait for her DNI (`ownerHouse` wait). A refused join never starts a wait.
import { describe, expect, it, vi, beforeEach } from 'vitest'

const h = vi.hoisted(() => ({ wait: vi.fn() }))
vi.mock('@/lib/firebase', () => ({ db: {}, auth: {}, functions: {}, storage: {} }))
vi.mock('@/app/features/sharedHouseOwner/ownerHouseService', () => ({ callOwnerHouse: h.wait }))
vi.mock('@/app/features/inmobiliaria/services/membershipService', () => ({ call: vi.fn() }))

import { ownerWaitFor, sendHouseChoiceOutcome } from '../sharedHouse/houseService'

beforeEach(() => h.wait.mockReset())

const args = (send: never, listingId: string) => ({ accountKey: 'u1', listingId, choice: { houseId: 'h1', choice: 'owner' as const }, send })

describe('the choice «owner»', () => {
  it('joins with house.join, then asks the server to make the offer wait', async () => {
    h.wait.mockResolvedValue({ ok: true, state: 'waiting' })
    const send = vi.fn().mockResolvedValue({ ok: true, data: {} })
    expect(await sendHouseChoiceOutcome(args(send as never, 'LA'))).toEqual({ kind: 'applied' })
    expect(send.mock.calls[0]![0]).toMatchObject({ command: 'house.join', target: { kind: 'listing', id: 'LA' }, args: { houseId: 'h1' } })
    expect(h.wait).toHaveBeenCalledWith('wait', 'LA')
    expect(await ownerWaitFor('LA')).toMatchObject({ ok: true, state: 'waiting' })
  })
  it('a refused join waits for nothing', async () => {
    const send = vi.fn().mockResolvedValue({ ok: false, message: 'No se puede.' })
    expect((await sendHouseChoiceOutcome(args(send as never, 'LB'))).kind).toBe('refused')
    expect(h.wait).not.toHaveBeenCalled()
    expect(ownerWaitFor('LB')).toBeNull()
  })
  it('the other choices never wait', async () => {
    const send = vi.fn().mockResolvedValue({ ok: true, data: {} })
    await sendHouseChoiceOutcome({ accountKey: 'u1', listingId: 'LC', choice: { houseId: 'h1', choice: 'join' }, send: send as never })
    await sendHouseChoiceOutcome({ accountKey: 'u1', listingId: 'LD', choice: { houseId: 'h1', choice: 'notSame' }, send: send as never })
    expect(h.wait).not.toHaveBeenCalled()
    expect(send.mock.calls[1]![0].command).toBe('house.notSame')
  })
})
