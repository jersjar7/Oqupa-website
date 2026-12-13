// PUB-16 — choosing and stopping go through the command gateway
// (`runCommand`; oqupa functions/lib/gateway/representation-run.js). The
// envelopes are pinned here: the gateway refuses anything else as `invalid`.
import { describe, it, expect, vi, beforeEach } from 'vitest'

const callable = vi.fn()
const httpsCallable = vi.fn((..._args: unknown[]) => callable)
vi.mock('firebase/functions', () => ({
  getFunctions: (_app: unknown, region: string) => ({ region }),
  httpsCallable: (...args: unknown[]) => httpsCallable(...args),
}))

import { chooseAsesor, stopAsesor } from '../asesorChoiceService'
import { ASESOR_COPY } from '../../lib/asesorChoice'

const KEY = 'k-1234567890abcdef'

beforeEach(() => {
  callable.mockReset()
  httpsCallable.mockClear()
})

describe('chooseAsesor (representation.choose)', () => {
  it('sends the listing and the asesor, in the owner\'s own account, from the web', async () => {
    callable.mockResolvedValue({ data: { status: 'applied', eventId: 'e1', version: 5 } })
    const r = await chooseAsesor({ listingId: 'L1', uid: 'me', asesorUid: 'm1', idempotencyKey: KEY })
    expect(httpsCallable).toHaveBeenCalledWith({ region: 'southamerica-east1' }, 'runCommand')
    expect(callable).toHaveBeenCalledWith({
      command: 'representation.choose',
      accountKey: 'me',
      target: { kind: 'listing', id: 'L1' },
      args: { asesorUid: 'm1' },
      idempotencyKey: KEY,
      client: { app: 'web' },
    })
    expect(r).toEqual({ ok: true })
  })

  it('a refusal comes back with the server\'s Spanish words', async () => {
    callable.mockResolvedValue({ data: { status: 'refused', refusal: { code: 'invalid', message: 'Este asesor no tiene WhatsApp en su perfil. Elige a otro.' } } })
    expect(await chooseAsesor({ listingId: 'L1', uid: 'me', asesorUid: 'm1', idempotencyKey: KEY }))
      .toEqual({ ok: false, code: 'invalid', message: 'Este asesor no tiene WhatsApp en su perfil. Elige a otro.' })
  })

  it('a refusal without words, or a lost answer, reads as the app\'s failure line', async () => {
    callable.mockResolvedValue({ data: { status: 'refused', refusal: { code: 'rate_limited' } } })
    expect(await chooseAsesor({ listingId: 'L1', uid: 'me', asesorUid: 'm1', idempotencyKey: KEY }))
      .toEqual({ ok: false, code: 'rate_limited', message: ASESOR_COPY.failed })
    callable.mockRejectedValue(new Error('network'))
    expect(await chooseAsesor({ listingId: 'L1', uid: 'me', asesorUid: 'm1', idempotencyKey: KEY }))
      .toEqual({ ok: false, code: 'error', message: ASESOR_COPY.failed })
    callable.mockResolvedValue({ data: { status: 'odd' } })
    expect((await chooseAsesor({ listingId: 'L1', uid: 'me', asesorUid: 'm1', idempotencyKey: KEY })).ok).toBe(false)
  })
})

describe('stopAsesor (representation.stop)', () => {
  it('sends the asesor she saw, so a changed listing is never stopped by mistake', async () => {
    callable.mockResolvedValue({ data: { status: 'applied', eventId: 'e2', version: 6 } })
    const r = await stopAsesor({ listingId: 'L1', uid: 'me', asesorUid: 'm1', idempotencyKey: KEY })
    expect(callable).toHaveBeenCalledWith({
      command: 'representation.stop',
      accountKey: 'me',
      target: { kind: 'listing', id: 'L1' },
      args: { asesorUid: 'm1' },
      idempotencyKey: KEY,
      client: { app: 'web' },
    })
    expect(r).toEqual({ ok: true })
  })

  it('a lost answer reads as the stop failure line', async () => {
    callable.mockRejectedValue(new Error('network'))
    expect(await stopAsesor({ listingId: 'L1', uid: 'me', asesorUid: 'm1', idempotencyKey: KEY }))
      .toEqual({ ok: false, code: 'error', message: ASESOR_COPY.stopFailed })
  })
})
