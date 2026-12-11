// PUB-03/PUB-04 (website half) — `listing.update` of the description through
// the command gateway (`runCommand`, oqupa/functions/lib/gateway). The
// envelope is pinned here: the gateway refuses any other shape as `invalid`.
import { describe, it, expect, vi, beforeEach } from 'vitest'

const callable = vi.fn()
const httpsCallable = vi.fn((..._args: unknown[]) => callable)
vi.mock('firebase/functions', () => ({
  getFunctions: (_app: unknown, region: string) => ({ region }),
  httpsCallable: (...args: unknown[]) => httpsCallable(...args),
}))

import { updateListingDescription } from '../listingUpdateService'
import { EDIT_SAVE_FAILED } from '../../editListingSave'

const req = {
  listingId: 'L1',
  uid: 'me',
  description: 'Casa amplia con jardín y cochera.',
  expectedVersion: 4,
  expectedDescription: 'Casa amplia con jardín.',
  idempotencyKey: 'k-1234567890abcdef',
}

beforeEach(() => {
  callable.mockReset()
  httpsCallable.mockClear()
})

describe('updateListingDescription', () => {
  it('sends listing.update of the description, in the person\'s own account, from the web', async () => {
    callable.mockResolvedValue({ data: { status: 'applied', eventId: 'ev1', version: 5 } })
    await updateListingDescription(req)
    expect(httpsCallable).toHaveBeenCalledWith({ region: 'southamerica-east1' }, 'runCommand')
    expect(callable).toHaveBeenCalledTimes(1)
    expect(callable).toHaveBeenCalledWith({
      command: 'listing.update',
      accountKey: 'me',
      target: { kind: 'listing', id: 'L1' },
      args: { description: 'Casa amplia con jardín y cochera.' },
      expectedVersion: 4,
      expectedValues: { description: 'Casa amplia con jardín.' },
      idempotencyKey: 'k-1234567890abcdef',
      client: { app: 'web' },
    })
  })

  it('applied → ok with the new version', async () => {
    callable.mockResolvedValue({ data: { status: 'applied', eventId: 'ev1', version: 5 } })
    await expect(updateListingDescription(req)).resolves.toEqual({ ok: true, version: 5 })
  })

  it('applied without a usable version → the expected one plus one', async () => {
    callable.mockResolvedValue({ data: { status: 'applied', eventId: 'ev1' } })
    await expect(updateListingDescription(req)).resolves.toEqual({ ok: true, version: 5 })
  })

  it('refused → the server\'s own Spanish sentence and its code', async () => {
    callable.mockResolvedValue({ data: { status: 'refused', refusal: { code: 'stale', message: 'Alguien cambió esto mientras lo editabas. Vuelve a abrirlo.' } } })
    await expect(updateListingDescription(req)).resolves.toEqual({
      ok: false, code: 'stale', message: 'Alguien cambió esto mientras lo editabas. Vuelve a abrirlo.',
    })
  })

  it('refused without a sentence → the plain Spanish fallback', async () => {
    callable.mockResolvedValue({ data: { status: 'refused', refusal: { code: 'invalid' } } })
    await expect(updateListingDescription(req)).resolves.toEqual({ ok: false, code: 'invalid', message: EDIT_SAVE_FAILED })
  })

  it('a failed call (network, server error) → code "error", never an English message', async () => {
    callable.mockRejectedValue(new Error('internal'))
    await expect(updateListingDescription(req)).resolves.toEqual({ ok: false, code: 'error', message: EDIT_SAVE_FAILED })
  })

  it('an answer it does not understand → code "error"', async () => {
    callable.mockResolvedValue({ data: { status: 'pending_approval' } })
    await expect(updateListingDescription(req)).resolves.toEqual({ ok: false, code: 'error', message: EDIT_SAVE_FAILED })
  })
})
