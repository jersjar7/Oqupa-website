// F-05 on the website — Deshacer goes through the command gateway
// (`runCommand` callable, oqupa/functions/lib/gateway). The envelope shape is
// pinned here: the gateway refuses anything else as `invalid`.
import { describe, it, expect, vi, beforeEach } from 'vitest'

const callable = vi.fn()
const httpsCallable = vi.fn((..._args: unknown[]) => callable)
vi.mock('firebase/functions', () => ({
  getFunctions: (_app: unknown, region: string) => ({ region }),
  httpsCallable: (...args: unknown[]) => httpsCallable(...args),
}))

import { newIdempotencyKey, undoActivityEvent, UNDO_FAILED } from '../undoService'

beforeEach(() => {
  callable.mockReset()
  httpsCallable.mockClear()
})

describe('newIdempotencyKey', () => {
  it('matches the gateway key format (16–100 of A-Z a-z 0-9 -) and differs each time', () => {
    const a = newIdempotencyKey()
    const b = newIdempotencyKey()
    expect(a).toMatch(/^[A-Za-z0-9-]{16,100}$/)
    expect(a).not.toBe(b)
  })
})

describe('undoActivityEvent', () => {
  it('sends the undo envelope for the row, in the person\'s own account, from the web', async () => {
    callable.mockResolvedValue({ data: { status: 'applied', eventId: 'ev9', version: 7 } })
    await undoActivityEvent({ eventId: 'ev1', uid: 'me', idempotencyKey: 'k-1234567890abcdef' })
    expect(httpsCallable).toHaveBeenCalledWith({ region: 'southamerica-east1' }, 'runCommand')
    expect(callable).toHaveBeenCalledWith({
      command: 'undo',
      accountKey: 'me',
      target: { kind: 'activity', id: 'ev1' },
      args: { eventId: 'ev1' },
      idempotencyKey: 'k-1234567890abcdef',
      client: { app: 'web' },
    })
  })

  it('applied → ok', async () => {
    callable.mockResolvedValue({ data: { status: 'applied', eventId: 'ev9', version: 7 } })
    await expect(undoActivityEvent({ eventId: 'ev1', uid: 'me', idempotencyKey: 'k-1234567890abcdef' })).resolves.toEqual({ ok: true })
  })

  it('refused → the server\'s own Spanish sentence and its code', async () => {
    callable.mockResolvedValue({ data: { status: 'refused', refusal: { code: 'stale', message: 'No se puede deshacer: se editó después desde otro dispositivo.' } } })
    await expect(undoActivityEvent({ eventId: 'ev1', uid: 'me', idempotencyKey: 'k-1234567890abcdef' })).resolves.toEqual({
      ok: false,
      code: 'stale',
      message: 'No se puede deshacer: se editó después desde otro dispositivo.',
    })
  })

  it('refused without a sentence → the plain Spanish fallback', async () => {
    callable.mockResolvedValue({ data: { status: 'refused', refusal: { code: 'invalid' } } })
    await expect(undoActivityEvent({ eventId: 'ev1', uid: 'me', idempotencyKey: 'k-1234567890abcdef' })).resolves.toEqual({ ok: false, code: 'invalid', message: UNDO_FAILED })
  })

  it('a thrown error (network, internal) never shows English', async () => {
    callable.mockRejectedValue(Object.assign(new Error('internal'), { code: 'functions/internal' }))
    await expect(undoActivityEvent({ eventId: 'ev1', uid: 'me', idempotencyKey: 'k-1234567890abcdef' })).resolves.toEqual({ ok: false, code: 'error', message: UNDO_FAILED })
  })

  it('an answer it does not understand is a failure, not a success', async () => {
    callable.mockResolvedValue({ data: { status: 'pending_approval' } })
    await expect(undoActivityEvent({ eventId: 'ev1', uid: 'me', idempotencyKey: 'k-1234567890abcdef' })).resolves.toEqual({ ok: false, code: 'error', message: UNDO_FAILED })
  })

  it('the fallback is Spanish', () => {
    expect(UNDO_FAILED).toBe('No pudimos deshacer el cambio. Vuelve a intentarlo.')
  })
})
