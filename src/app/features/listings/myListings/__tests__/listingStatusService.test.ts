// PUB-14 — a status change goes through runCommand, one command per step, the
// second with the version the first answered; a refusal stops and says the
// server's sentence.
import { describe, it, expect, vi, beforeEach } from 'vitest'

const call = vi.hoisted(() => vi.fn())
vi.mock('firebase/functions', () => ({ getFunctions: () => ({}), httpsCallable: () => call }))

import { runStatusSteps, STATUS_CHANGE_FAILED } from '../listingStatusService'

beforeEach(() => call.mockReset())

describe('runStatusSteps', () => {
  it('sends the envelope the gateway expects', async () => {
    call.mockResolvedValueOnce({ data: { status: 'applied', version: 8 } })
    const out = await runStatusSteps({
      listingId: 'L1', uid: 'me', version: 7, keys: ['k1'],
      steps: [{ command: 'listing.setAvailability', availability: 'reserved', expectedAvailability: 'available' }],
    })
    expect(out).toEqual({ ok: true, version: 8 })
    expect(call).toHaveBeenCalledWith({
      command: 'listing.setAvailability', accountKey: 'me', target: { kind: 'listing', id: 'L1' },
      args: { availability: 'reserved' }, expectedValues: { availability: 'available' },
      expectedVersion: 7, idempotencyKey: 'k1', client: { app: 'web' },
    })
  })

  it('two steps: the second carries the first answer\'s version', async () => {
    call.mockResolvedValueOnce({ data: { status: 'applied', version: 3 } }).mockResolvedValueOnce({ data: { status: 'applied', version: 4 } })
    const out = await runStatusSteps({
      listingId: 'L1', uid: 'me', version: 2, keys: ['a', 'b'],
      steps: [
        { command: 'listing.setStatus', status: 'active', expectedStatus: 'deactivated' },
        { command: 'listing.setAvailability', availability: 'reserved', expectedAvailability: 'available' },
      ],
    })
    expect(out).toEqual({ ok: true, version: 4 })
    expect(call.mock.calls[0]![0]).toMatchObject({ command: 'listing.setStatus', args: { status: 'active' }, expectedValues: { status: 'deactivated' }, expectedVersion: 2, idempotencyKey: 'a' })
    expect(call.mock.calls[1]![0]).toMatchObject({ command: 'listing.setAvailability', expectedVersion: 3, idempotencyKey: 'b' })
  })

  it('a refusal stops with the server\'s Spanish sentence', async () => {
    call.mockResolvedValueOnce({ data: { status: 'refused', refusal: { code: 'stale', message: 'Alguien cambió esto.' } } })
    const out = await runStatusSteps({
      listingId: 'L1', uid: 'me', version: 1, keys: ['a', 'b'],
      steps: [
        { command: 'listing.setStatus', status: 'active', expectedStatus: 'sold' },
        { command: 'listing.setAvailability', availability: 'reserved', expectedAvailability: 'available' },
      ],
    })
    expect(out).toEqual({ ok: false, code: 'stale', message: 'Alguien cambió esto.', applied: 0 })
    expect(call).toHaveBeenCalledTimes(1)
  })

  it('a lost answer reads as error with our own sentence', async () => {
    call.mockRejectedValueOnce(new Error('network'))
    const out = await runStatusSteps({
      listingId: 'L1', uid: 'me', version: 1, keys: ['a'],
      steps: [{ command: 'listing.setStatus', status: 'sold', expectedStatus: 'active' }],
    })
    expect(out).toEqual({ ok: false, code: 'error', message: STATUS_CHANGE_FAILED, applied: 0 })
  })
})
