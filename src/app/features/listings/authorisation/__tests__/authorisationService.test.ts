// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

type Answer = 'ok' | 'already' | { code: string; message?: string }

const fb = vi.hoisted(() => ({
  uploads: [] as Array<{ path: string; file: unknown; meta: unknown }>,
  uploadError: null as unknown,
  uploadHangs: false,
  cancelled: 0,
  calls: [] as Array<{ name: string; data: unknown }>,
  answers: [] as Array<'ok' | 'already' | { code: string; message?: string }>,
}))

vi.mock('@/lib/firebase', () => ({ storage: { __storage: true }, functions: { __functions: true } }))
vi.mock('firebase/storage', () => ({
  ref: (_s: unknown, path: string) => ({ path }),
  uploadBytesResumable: (r: { path: string }, file: unknown, meta: unknown) => {
    let reject: (e: unknown) => void = () => {}
    const done = new Promise((res, rej) => {
      reject = rej
      if (fb.uploadHangs) return
      if (fb.uploadError) { rej(fb.uploadError); return }
      fb.uploads.push({ path: r.path, file, meta })
      res({})
    })
    return Object.assign(done, { cancel: () => { fb.cancelled += 1; reject(new Error('storage/canceled')); return true } })
  },
}))
vi.mock('firebase/functions', () => ({
  httpsCallable: (_f: unknown, name: string) => async (data: unknown) => {
    fb.calls.push({ name, data })
    const next: Answer = fb.answers.shift() ?? 'ok'
    if (typeof next === 'object') throw Object.assign(new Error(next.message ?? next.code), { code: `functions/${next.code}` })
    return { data: next === 'already' ? { declared: true, already: true } : { declared: true } }
  },
}))

import {
  uploadAuthorisation,
  declareAuthorisationAfterPublish,
  retryPendingDeclarations,
  pendingDeclarations,
} from '../authorisationService'

const BAD_FILE = 'No pudimos adjuntar la autorización. Súbela otra vez.'

beforeEach(() => {
  fb.uploads.length = 0
  fb.calls.length = 0
  fb.answers.length = 0
  fb.uploadError = null
  fb.uploadHangs = false
  fb.cancelled = 0
  localStorage.clear()
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('uploading the copy (Firebase Storage, never R2)', () => {
  it('goes to listingAuthorisations/personal/{uid}/{now}-{safeName} with its content type, and returns that key', async () => {
    const file = new File(['x'], 'Carta del dueño.pdf', { type: 'application/pdf' })
    const key = await uploadAuthorisation({ uid: 'u1', file, now: () => 1797000000000 })
    expect(key).toBe('listingAuthorisations/personal/u1/1797000000000-Carta_del_due_o.pdf')
    expect(fb.uploads).toEqual([{ path: key, file, meta: { contentType: 'application/pdf' } }])
  })

  it('PUB-21: a member uploads into her inmobiliaria\'s folder', async () => {
    const file = new File(['x'], 'carta.pdf', { type: 'application/pdf' })
    const key = await uploadAuthorisation({ uid: 'u1', file, now: () => 7, account: 'norte' })
    expect(key).toBe('listingAuthorisations/norte/u1/7-carta.pdf')
  })

  it('a HEIC with no browser type is sent as image/heic; an x-pdf label as application/pdf', async () => {
    await uploadAuthorisation({ uid: 'u1', file: new File(['x'], 'foto.heic', { type: '' }), now: () => 1 })
    await uploadAuthorisation({ uid: 'u1', file: new File(['x'], 'carta.pdf', { type: 'application/x-pdf' }), now: () => 2 })
    expect(fb.uploads.map((u) => u.meta)).toEqual([{ contentType: 'image/heic' }, { contentType: 'application/pdf' }])
  })

  it('a refused upload throws (the wizard then does not publish)', async () => {
    fb.uploadError = new Error('storage/unauthorized')
    const file = new File(['x'], 'a.pdf', { type: 'application/pdf' })
    await expect(uploadAuthorisation({ uid: 'u1', file })).rejects.toThrow()
  })

  it('an upload that has not finished in 60 s is cancelled and throws', async () => {
    vi.useFakeTimers()
    fb.uploadHangs = true
    const file = new File(['x'], 'a.pdf', { type: 'application/pdf' })
    const p = uploadAuthorisation({ uid: 'u1', file })
    const caught = p.catch((e: Error) => e)
    await vi.advanceTimersByTimeAsync(59_999)
    expect(fb.cancelled).toBe(0)
    await vi.advanceTimersByTimeAsync(1)
    expect(await caught).toBeInstanceOf(Error)
    expect(fb.cancelled).toBe(1)
  })

  it('a file that is not a PDF or a photo is never sent', async () => {
    const file = new File(['<svg/>'], 'a.svg', { type: 'image/svg+xml' })
    await expect(uploadAuthorisation({ uid: 'u1', file })).rejects.toThrow()
    expect(fb.uploads).toEqual([])
  })
})

describe('declaring after the listing was written (callable declareListingAuthorisation)', () => {
  it('sends {listingId} without a copy, {listingId, fileKey} with one; nothing left pending', async () => {
    expect(await declareAuthorisationAfterPublish({ uid: 'u1', listingId: 'L1' })).toBe('declared')
    expect(await declareAuthorisationAfterPublish({ uid: 'u1', listingId: 'L2', fileKey: 'listingAuthorisations/personal/u1/1-a.pdf' })).toBe('declared')
    expect(fb.calls.map((c) => [c.name, c.data])).toEqual([
      ['declareListingAuthorisation', { listingId: 'L1' }],
      ['declareListingAuthorisation', { listingId: 'L2', fileKey: 'listingAuthorisations/personal/u1/1-a.pdf' }],
    ])
    expect(pendingDeclarations('u1')).toEqual([])
  })

  it('{declared: true, already: true} counts as done', async () => {
    fb.answers.push('already')
    expect(await declareAuthorisationAfterPublish({ uid: 'u1', listingId: 'L1' })).toBe('declared')
    expect(fb.calls).toHaveLength(1)
    expect(pendingDeclarations('u1')).toEqual([])
  })

  it('one failure is retried once, silently', async () => {
    fb.answers.push({ code: 'unavailable' }, 'ok')
    expect(await declareAuthorisationAfterPublish({ uid: 'u1', listingId: 'L1' })).toBe('declared')
    expect(fb.calls).toHaveLength(2)
  })

  it('it is remembered BEFORE the call (a closed tab cannot lose it)', async () => {
    let seen: unknown = null
    fb.answers.push('ok')
    const p = declareAuthorisationAfterPublish({ uid: 'u1', listingId: 'L1', fileKey: 'k', now: () => 5 })
    seen = pendingDeclarations('u1')
    await p
    expect(seen).toEqual([{ listingId: 'L1', fileKey: 'k', at: 5 }])
  })

  it('two failures: never thrown, kept for later, and sent by the next retry', async () => {
    fb.answers.push({ code: 'unavailable' }, { code: 'deadline-exceeded' })
    await expect(declareAuthorisationAfterPublish({ uid: 'u1', listingId: 'L1', fileKey: 'k', now: () => 5 })).resolves.toBe('failed')
    expect(pendingDeclarations('u1')).toEqual([{ listingId: 'L1', fileKey: 'k', at: 5 }])
    await retryPendingDeclarations('u1', () => 10)
    expect(fb.calls[fb.calls.length - 1]!.data).toEqual({ listingId: 'L1', fileKey: 'k' })
    expect(pendingDeclarations('u1')).toEqual([])
  })

  it('a final refusal is not kept (it would fail forever)', async () => {
    fb.answers.push({ code: 'permission-denied' })
    expect(await declareAuthorisationAfterPublish({ uid: 'u1', listingId: 'L1' })).toBe('refused')
    expect(fb.calls).toHaveLength(1)
    expect(pendingDeclarations('u1')).toEqual([])
  })

  it('the copy cannot be read: bad-file, and the tick is still declared without it', async () => {
    fb.answers.push({ code: 'invalid-argument', message: BAD_FILE }, 'ok')
    expect(await declareAuthorisationAfterPublish({ uid: 'u1', listingId: 'L1', fileKey: 'k' })).toBe('bad-file')
    expect(fb.calls.map((c) => c.data)).toEqual([{ listingId: 'L1', fileKey: 'k' }, { listingId: 'L1' }])
    expect(pendingDeclarations('u1')).toEqual([])
  })

  it('pending declarations belong to one account and expire after 30 days', async () => {
    fb.answers.push({ code: 'unavailable' }, { code: 'unavailable' })
    await declareAuthorisationAfterPublish({ uid: 'u1', listingId: 'L1', now: () => 0 })
    expect(pendingDeclarations('u2')).toEqual([])
    fb.calls.length = 0
    await retryPendingDeclarations('u1', () => 31 * 24 * 60 * 60 * 1000)
    expect(fb.calls).toEqual([])
    expect(pendingDeclarations('u1')).toEqual([])
  })

  it('storage that throws never breaks the declaration', async () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('QuotaExceeded') })
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('SecurityError') })
    expect(await declareAuthorisationAfterPublish({ uid: 'u1', listingId: 'L1' })).toBe('declared')
  })
})
