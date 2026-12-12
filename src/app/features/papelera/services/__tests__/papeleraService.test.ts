// F-06 on the website — Quitar and Restaurar go through the command gateway
// (`runCommand`, oqupa/functions/lib/gateway/commands/papelera.js). The
// envelopes are pinned here: the gateway refuses anything else as `invalid`.
// The Papelera list is the one query the rules allow (accountKey == uid,
// newest first; firestore.rules `match /trash/{trashId}`).
import { describe, it, expect, vi, beforeEach } from 'vitest'

const callable = vi.fn()
const httpsCallable = vi.fn((..._args: unknown[]) => callable)
vi.mock('firebase/functions', () => ({
  getFunctions: (_app: unknown, region: string) => ({ region }),
  httpsCallable: (...args: unknown[]) => httpsCallable(...args),
}))
const calls = vi.hoisted(() => ({ constraints: [] as unknown[], path: '' }))
const getDocs = vi.hoisted(() => vi.fn())
vi.mock('firebase/firestore', () => ({
  collection: (_db: unknown, path: string) => { calls.path = path; return { path } },
  where: (field: string, op: string, value: unknown) => ({ type: 'where', field, op, value }),
  orderBy: (field: string, dir: string) => ({ type: 'orderBy', field, dir }),
  limit: (n: number) => ({ type: 'limit', n }),
  query: (_c: unknown, ...constraints: unknown[]) => { calls.constraints = constraints; return { constraints } },
  getDocs: (q: unknown) => getDocs(q),
}))
vi.mock('@/lib/firebase', () => ({ db: {} }))

import {
  fetchMyTrash, removeListing, restoreTrashEntry, REMOVE_FAILED, RESTORE_FAILED, TRASH_PAGE_SIZE,
} from '../papeleraService'

const KEY = 'k-1234567890abcdef'

beforeEach(() => {
  callable.mockReset()
  httpsCallable.mockClear()
  getDocs.mockReset()
})

describe('removeListing (listing.delete)', () => {
  it('sends the listing, the version on screen, no arguments, from the web', async () => {
    callable.mockResolvedValue({ data: { status: 'applied', trashId: 'P1_1', version: 5, eventId: 'e', restorableUntil: '2027-01-10T00:00:00.000Z' } })
    await removeListing({ listingId: 'L1', uid: 'me', expectedVersion: 4, idempotencyKey: KEY })
    expect(httpsCallable).toHaveBeenCalledWith({ region: 'southamerica-east1' }, 'runCommand')
    expect(callable).toHaveBeenCalledWith({
      command: 'listing.delete',
      accountKey: 'me',
      target: { kind: 'listing', id: 'L1' },
      args: {},
      expectedVersion: 4,
      idempotencyKey: KEY,
      client: { app: 'web' },
    })
  })

  it('applied → the Papelera id the server answered, untouched', async () => {
    callable.mockResolvedValue({ data: { status: 'applied', trashId: 'listing_1793645641209_rtg8c8i_1', version: 1 } })
    await expect(removeListing({ listingId: 'L1', uid: 'me', expectedVersion: 0, idempotencyKey: KEY }))
      .resolves.toEqual({ ok: true, trashId: 'listing_1793645641209_rtg8c8i_1' })
  })

  it('applied without a Papelera id → ok, but nothing to undo with', async () => {
    callable.mockResolvedValue({ data: { status: 'applied' } })
    await expect(removeListing({ listingId: 'L1', uid: 'me', expectedVersion: 0, idempotencyKey: KEY }))
      .resolves.toEqual({ ok: true, trashId: null })
  })

  it('refused → the server\'s Spanish sentence and its code', async () => {
    callable.mockResolvedValue({ data: { status: 'refused', refusal: { code: 'stale', message: 'Alguien cambió esto. Vuelve a abrirlo.' } } })
    await expect(removeListing({ listingId: 'L1', uid: 'me', expectedVersion: 0, idempotencyKey: KEY }))
      .resolves.toEqual({ ok: false, code: 'stale', message: 'Alguien cambió esto. Vuelve a abrirlo.' })
  })

  it('a thrown call or an odd answer → the plain Spanish fallback, code "error"', async () => {
    callable.mockRejectedValue(new Error('network'))
    await expect(removeListing({ listingId: 'L1', uid: 'me', expectedVersion: 0, idempotencyKey: KEY }))
      .resolves.toEqual({ ok: false, code: 'error', message: REMOVE_FAILED })
    callable.mockResolvedValue({ data: { status: 'weird' } })
    await expect(removeListing({ listingId: 'L1', uid: 'me', expectedVersion: 0, idempotencyKey: KEY }))
      .resolves.toEqual({ ok: false, code: 'error', message: REMOVE_FAILED })
  })
})

describe('restoreTrashEntry (listing.restore)', () => {
  it('sends the Papelera entry as the target, no arguments, no version', async () => {
    callable.mockResolvedValue({ data: { status: 'applied', version: 2, listing: { id: 'L1', status: 'deactivated' } } })
    await restoreTrashEntry({ trashId: 'listing_1793645641209_rtg8c8i_1', uid: 'me', idempotencyKey: KEY })
    expect(callable).toHaveBeenCalledWith({
      command: 'listing.restore',
      accountKey: 'me',
      target: { kind: 'trash', id: 'listing_1793645641209_rtg8c8i_1' },
      args: {},
      idempotencyKey: KEY,
      client: { app: 'web' },
    })
  })

  it('applied → ok with the listing id; refused → the server\'s sentence', async () => {
    callable.mockResolvedValue({ data: { status: 'applied', listing: { id: 'L1', status: 'deactivated' } } })
    await expect(restoreTrashEntry({ trashId: 'P1_1', uid: 'me', idempotencyKey: KEY })).resolves.toEqual({ ok: true, listingId: 'L1' })
    callable.mockResolvedValue({ data: { status: 'refused', refusal: { code: 'invalid', message: 'Esta publicación ya volvió a Mis propiedades.' } } })
    await expect(restoreTrashEntry({ trashId: 'P1_1', uid: 'me', idempotencyKey: KEY }))
      .resolves.toEqual({ ok: false, code: 'invalid', message: 'Esta publicación ya volvió a Mis propiedades.' })
  })

  it('a thrown call → the plain Spanish fallback', async () => {
    callable.mockRejectedValue(new Error('network'))
    await expect(restoreTrashEntry({ trashId: 'P1_1', uid: 'me', idempotencyKey: KEY }))
      .resolves.toEqual({ ok: false, code: 'error', message: RESTORE_FAILED })
  })
})

describe('fetchMyTrash', () => {
  it('asks only for the person\'s own entries, newest first', async () => {
    getDocs.mockResolvedValue({ docs: [] })
    await fetchMyTrash('uid-1')
    expect(calls.path).toBe('trash')
    expect(calls.constraints).toEqual([
      { type: 'where', field: 'accountKey', op: '==', value: 'uid-1' },
      { type: 'orderBy', field: 'deletedAt', dir: 'desc' },
      { type: 'limit', n: TRASH_PAGE_SIZE },
    ])
  })

  it('needs the signed-in person', async () => {
    await expect(fetchMyTrash('')).rejects.toThrow()
  })

  it('turns documents into entries, keeping the document id as the Papelera id', async () => {
    const ts = (ms: number) => ({ toMillis: () => ms })
    getDocs.mockResolvedValue({
      docs: [{
        id: 'listing_1793645641209_rtg8c8i_1',
        data: () => ({
          accountKey: 'uid-1', state: 'kept', restorable: true,
          deletedAt: ts(Date.UTC(2026, 11, 10)), purgeAt: ts(Date.UTC(2027, 0, 9)),
          deletedBy: { kind: 'person', uid: 'uid-1', via: 'web' },
          listing: { price: { amount: 96000, currency: 'USD' } },
          property: { propertyType: 'casa', location: { distrito: 'Castilla' }, media: { photoKeys: ['property-photos/p/1.webp'] } },
        }),
      }],
    })
    const [e] = await fetchMyTrash('uid-1')
    expect(e).toMatchObject({ id: 'listing_1793645641209_rtg8c8i_1', propertyType: 'casa', distrito: 'Castilla', photo: 'property-photos/p/1.webp' })
  })
})
