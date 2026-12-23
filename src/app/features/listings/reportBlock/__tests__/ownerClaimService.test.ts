import { describe, it, expect, vi, beforeEach } from 'vitest'

const call = vi.hoisted(() => vi.fn())
vi.mock('firebase/functions', () => ({ getFunctions: () => ({}), httpsCallable: () => call }))
const { claimOwnProperty } = await import('../ownerClaimService')

// Braces matter: an arrow that returns the mock makes vitest call it as a teardown after each test.
beforeEach(() => { call.mockReset() })

describe('claimOwnProperty', () => {
  it('sends the listing and the marked offers, and returns the counts and identity', async () => {
    call.mockResolvedValue({ data: { status: 'received', reviewing: 2, authorised: 1, identity: 'needed' } })
    const out = await claimOwnProperty({ listingId: 'L1', authorised: ['L2'], shown: ['L1', 'L2', 'L3'] })
    expect(call).toHaveBeenCalledWith({ listingId: 'L1', authorised: ['L2'], shown: ['L1', 'L2', 'L3'] })
    expect(out).toEqual({ ok: true, reviewing: 2, authorised: 1, identity: 'needed' })
  })
  it('shows the server\'s own sentence for a refusal, minus the HTTP status the SDK adds', async () => {
    call.mockImplementation(async () => { throw new Error('Ya hiciste varios pedidos hoy. Escríbenos a admin@oqupa.com. [429]') })
    expect(await claimOwnProperty({ listingId: 'L1', authorised: [], shown: [] })).toEqual({ ok: false, message: 'Ya hiciste varios pedidos hoy. Escríbenos a admin@oqupa.com.' })
  })
  it('never shows a sentence it does not know', async () => {
    call.mockImplementation(async () => { throw new Error('INTERNAL: stack at index.js:12') })
    expect(await claimOwnProperty({ listingId: 'L1', authorised: [], shown: [] })).toEqual({ ok: false, message: 'No pudimos completar el pedido. Intenta de nuevo.' })
  })
  it('an answer without a known identity is a failure, not a success', async () => {
    call.mockResolvedValue({ data: { status: 'received' } })
    expect((await claimOwnProperty({ listingId: 'L1', authorised: [], shown: [] })).ok).toBe(false)
  })
})
