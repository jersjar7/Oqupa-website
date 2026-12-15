import { describe, it, expect, vi, beforeEach } from 'vitest'

const fb = vi.hoisted(() => ({
  uploads: [] as Array<{ path: string; file: unknown; meta: unknown }>,
  uploadError: null as unknown,
  calls: [] as Array<{ name: string; data: unknown; opts: unknown }>,
  answers: [] as Array<'ok' | 'already' | Error>,
}))

vi.mock('@/lib/firebase', () => ({ storage: { __storage: true }, functions: { __functions: true } }))
vi.mock('firebase/storage', () => ({
  ref: (_s: unknown, path: string) => ({ path }),
  uploadBytes: async (r: { path: string }, file: unknown, meta: unknown) => {
    if (fb.uploadError) throw fb.uploadError
    fb.uploads.push({ path: r.path, file, meta })
    return {}
  },
}))
vi.mock('firebase/functions', () => ({
  httpsCallable: (_f: unknown, name: string, opts: unknown) => async (data: unknown) => {
    fb.calls.push({ name, data, opts })
    const next = fb.answers.shift() ?? 'ok'
    if (next instanceof Error) throw next
    return { data: next === 'already' ? { declared: true, already: true } : { declared: true } }
  },
}))

import { uploadAuthorisation, declareAuthorisationAfterPublish } from '../authorisationService'

beforeEach(() => {
  fb.uploads.length = 0
  fb.calls.length = 0
  fb.answers.length = 0
  fb.uploadError = null
  vi.restoreAllMocks()
})

describe('uploading the copy (Firebase Storage, never R2)', () => {
  it('goes to listingAuthorisations/personal/{uid}/{now}-{safeName} with its content type, and returns that key', async () => {
    const file = new File(['x'], 'Carta del dueño.pdf', { type: 'application/pdf' })
    const key = await uploadAuthorisation({ uid: 'u1', file, now: () => 1797000000000 })
    expect(key).toBe('listingAuthorisations/personal/u1/1797000000000-Carta_del_due_o.pdf')
    expect(fb.uploads).toEqual([{ path: key, file, meta: { contentType: 'application/pdf' } }])
  })

  it('a HEIC with no browser type is sent as image/heic', async () => {
    const file = new File(['x'], 'foto.heic', { type: '' })
    await uploadAuthorisation({ uid: 'u1', file, now: () => 1 })
    expect(fb.uploads[0]!.meta).toEqual({ contentType: 'image/heic' })
  })

  it('a refused upload throws (the wizard then does not publish)', async () => {
    fb.uploadError = new Error('storage/unauthorized')
    const file = new File(['x'], 'a.pdf', { type: 'application/pdf' })
    await expect(uploadAuthorisation({ uid: 'u1', file })).rejects.toThrow()
  })

  it('a file that is not a PDF or a photo is never sent', async () => {
    const file = new File(['<svg/>'], 'a.svg', { type: 'image/svg+xml' })
    await expect(uploadAuthorisation({ uid: 'u1', file })).rejects.toThrow()
    expect(fb.uploads).toEqual([])
  })
})

describe('declaring after the listing was written (callable declareListingAuthorisation)', () => {
  it('sends {listingId} without a copy, {listingId, fileKey} with one', async () => {
    expect(await declareAuthorisationAfterPublish({ listingId: 'L1' })).toBe(true)
    expect(await declareAuthorisationAfterPublish({ listingId: 'L2', fileKey: 'listingAuthorisations/personal/u1/1-a.pdf' })).toBe(true)
    expect(fb.calls.map((c) => [c.name, c.data])).toEqual([
      ['declareListingAuthorisation', { listingId: 'L1' }],
      ['declareListingAuthorisation', { listingId: 'L2', fileKey: 'listingAuthorisations/personal/u1/1-a.pdf' }],
    ])
  })

  it('{declared: true, already: true} counts as done', async () => {
    fb.answers.push('already')
    expect(await declareAuthorisationAfterPublish({ listingId: 'L1' })).toBe(true)
    expect(fb.calls).toHaveLength(1)
  })

  it('one failure is retried once, silently', async () => {
    fb.answers.push(new Error('unavailable'), 'ok')
    expect(await declareAuthorisationAfterPublish({ listingId: 'L1' })).toBe(true)
    expect(fb.calls).toHaveLength(2)
  })

  it('two failures are logged and never thrown — the listing is already live', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    fb.answers.push(new Error('unavailable'), new Error('unavailable'))
    await expect(declareAuthorisationAfterPublish({ listingId: 'L1' })).resolves.toBe(false)
    expect(fb.calls).toHaveLength(2)
    expect(warn).toHaveBeenCalled()
  })
})
