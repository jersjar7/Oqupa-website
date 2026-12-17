// @vitest-environment jsdom
// PRO-12 — the website uploads the profile photo the way the app does
// (PRO-02): getUploadUrl with category `user` → user-photos/{uid}/…, a PUT to
// R2, then one targeted write of photoKey on users/{uid}.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const h = vi.hoisted(() => {
  const call = vi.fn()
  return {
    call,
    httpsCallable: vi.fn(() => call),
    updateDoc: vi.fn(async () => {}),
    stored: {} as Record<string, unknown> | null,
    txUpdate: vi.fn(),
    doc: vi.fn((_db: unknown, ...path: string[]) => ({ path: path.join('/') })),
  }
})
vi.mock('firebase/functions', () => ({ httpsCallable: h.httpsCallable }))
vi.mock('firebase/firestore', () => ({
  doc: h.doc,
  updateDoc: h.updateDoc,
  deleteField: () => '__delete__',
  serverTimestamp: () => '__now__',
  runTransaction: async (_db: unknown, fn: (tx: unknown) => Promise<unknown>) => fn({
    get: async () => ({ exists: () => h.stored !== null, data: () => h.stored }),
    update: h.txUpdate,
  }),
}))
vi.mock('@/lib/firebase', () => ({ db: { __db: true }, functions: { __fn: true } }))

import { createProfilePhotoGateway, isOwnPhoto, UPLOAD_TIMEOUT_MS, WRITE_TIMEOUT_MS } from '../profilePhotoService'

class MockXHR {
  static last: MockXHR
  static status = 200
  static hang = false
  static fail = false
  status = 200
  upload = { onprogress: null as ((e: { lengthComputable: boolean; loaded: number; total: number }) => void) | null }
  onload: (() => void) | null = null
  onerror: (() => void) | null = null
  onabort: (() => void) | null = null
  ontimeout: (() => void) | null = null
  open = vi.fn()
  setRequestHeader = vi.fn()
  abort = vi.fn(() => this.onabort?.())
  send = vi.fn(() => {
    MockXHR.last = this
    if (MockXHR.hang) return
    setTimeout(() => {
      if (MockXHR.fail) { this.onerror?.(); return }
      this.upload.onprogress?.({ lengthComputable: true, loaded: 5, total: 10 })
      this.status = MockXHR.status
      this.onload?.()
    }, 0)
  })
  constructor() { MockXHR.last = this }
}

const webp = () => new Blob(['x'], { type: 'image/webp' })

beforeEach(() => {
  vi.stubGlobal('XMLHttpRequest', MockXHR)
  MockXHR.status = 200
  MockXHR.hang = false
  MockXHR.fail = false
  h.call.mockReset()
  h.call.mockResolvedValue({ data: { uploads: [{ uploadUrl: 'https://r2.example/put', objectKey: 'user-photos/u1/123.webp' }] } })
  h.updateDoc.mockReset()
  h.updateDoc.mockResolvedValue(undefined)
})
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers() })

describe('profilePhotoService', () => {
  it('asks getUploadUrl for one photo of this account and PUTs it to R2', async () => {
    const g = createProfilePhotoGateway('u1')
    const progress: number[] = []
    const r = await g.upload(webp(), (p) => progress.push(p))
    expect(h.httpsCallable).toHaveBeenCalledWith({ __fn: true }, 'getUploadUrl')
    expect(h.call).toHaveBeenCalledWith({ category: 'user', entityId: 'u1', fileCount: 1, contentType: 'image/webp' })
    expect(MockXHR.last.open).toHaveBeenCalledWith('PUT', 'https://r2.example/put')
    expect(MockXHR.last.setRequestHeader).toHaveBeenCalledWith('Content-Type', 'image/webp')
    expect(r).toEqual({ key: 'user-photos/u1/123.webp' })
    expect(progress.length).toBeGreaterThan(0)
    expect(Math.max(...progress)).toBeLessThan(1)
  })

  it('sends a JPEG as a JPEG (Safari cannot make WebP)', async () => {
    await createProfilePhotoGateway('u1').upload(new Blob(['x'], { type: 'image/jpeg' }), () => {})
    expect(h.call).toHaveBeenCalledWith(expect.objectContaining({ contentType: 'image/jpeg' }))
    expect(MockXHR.last.setRequestHeader).toHaveBeenCalledWith('Content-Type', 'image/jpeg')
  })

  it('never sends anything but a WebP or a JPEG', async () => {
    const r = await createProfilePhotoGateway('u1').upload(new Blob(['<svg/>'], { type: 'image/svg+xml' }), () => {})
    expect(r).toEqual({ problem: 'unreadable' })
    expect(h.call).not.toHaveBeenCalled()
  })

  it('a refused PUT, a network error or a failed callable is "not uploaded"', async () => {
    MockXHR.status = 403
    expect(await createProfilePhotoGateway('u1').upload(webp(), () => {})).toEqual({ problem: 'notUploaded' })
    MockXHR.status = 200
    MockXHR.fail = true
    expect(await createProfilePhotoGateway('u1').upload(webp(), () => {})).toEqual({ problem: 'notUploaded' })
    MockXHR.fail = false
    h.call.mockRejectedValueOnce(new Error('offline'))
    expect(await createProfilePhotoGateway('u1').upload(webp(), () => {})).toEqual({ problem: 'notUploaded' })
  })

  it('a key for someone else is never used', async () => {
    h.call.mockResolvedValueOnce({ data: { uploads: [{ uploadUrl: 'https://r2.example/put', objectKey: 'user-photos/u2/1.webp' }] } })
    expect(await createProfilePhotoGateway('u1').upload(webp(), () => {})).toEqual({ problem: 'notUploaded' })
  })

  it('a stuck upload gives up and is "not uploaded" (the ring never spins forever)', async () => {
    vi.useFakeTimers()
    MockXHR.hang = true
    const p = createProfilePhotoGateway('u1').upload(webp(), () => {})
    await vi.advanceTimersByTimeAsync(UPLOAD_TIMEOUT_MS + 10)
    expect(await p).toEqual({ problem: 'notUploaded' })
    expect(MockXHR.last.abort).toHaveBeenCalled()
  })

  it('saves only photoKey (and updatedAt) on the account', async () => {
    expect(await createProfilePhotoGateway('u1').save('user-photos/u1/123.webp')).toBe(true)
    expect(h.doc).toHaveBeenCalledWith({ __db: true }, 'users', 'u1')
    expect(h.updateDoc).toHaveBeenCalledWith({ path: 'users/u1' }, { photoKey: 'user-photos/u1/123.webp', updatedAt: '__now__' })
  })

  it('refuses to save a key that is not this account\'s own', async () => {
    const g = createProfilePhotoGateway('u1')
    expect(await g.save('user-photos/u2/1.webp')).toBe(false)
    expect(await g.save('property-photos/p/1.webp')).toBe(false)
    expect(await g.save('')).toBe(false)
    expect(h.updateDoc).not.toHaveBeenCalled()
  })

  it('Quitar removes photoKey and the old photoUrl, which every reader falls back to', async () => {
    expect(await createProfilePhotoGateway('u1').remove()).toBe(true)
    expect(h.updateDoc).toHaveBeenCalledWith({ path: 'users/u1' }, { photoKey: '__delete__', photoUrl: '__delete__', updatedAt: '__now__' })
  })

  it('a write that fails or never answers counts as not saved', async () => {
    h.updateDoc.mockRejectedValueOnce(new Error('denied'))
    expect(await createProfilePhotoGateway('u1').save('user-photos/u1/1.webp')).toBe(false)
    vi.useFakeTimers()
    h.updateDoc.mockReturnValueOnce(new Promise<undefined>(() => {}))
    const p = createProfilePhotoGateway('u1').remove()
    await vi.advanceTimersByTimeAsync(WRITE_TIMEOUT_MS + 10)
    expect(await p).toBe(false)
  })

  it('isOwnPhoto: own uploads and an old https photo (Deshacer after an old photo)', () => {
    expect(isOwnPhoto('u1', 'user-photos/u1/1.webp')).toBe(true)
    expect(isOwnPhoto('u1', 'https://lh3.googleusercontent.com/a/x')).toBe(true)
    expect(isOwnPhoto('u1', 'user-photos/u10/1.webp')).toBe(false)
    expect(isOwnPhoto('u1', 'user-photos/u1/../u2/1.webp')).toBe(false)
    expect(isOwnPhoto('u1', 'http://evil.example/x')).toBe(false)
  })

  it('Deshacer puts the old photo back only if no newer photo was saved meanwhile', async () => {
    h.stored = {}
    expect(await createProfilePhotoGateway('u1').restore('user-photos/u1/1.webp')).toBe(true)
    expect(h.txUpdate).toHaveBeenCalledWith({ path: 'users/u1' }, { photoKey: 'user-photos/u1/1.webp', updatedAt: '__now__' })
    h.txUpdate.mockClear()
    h.stored = { photoKey: 'user-photos/u1/9.webp' }
    expect(await createProfilePhotoGateway('u1').restore('user-photos/u1/1.webp')).toBe(false)
    expect(h.txUpdate).not.toHaveBeenCalled()
    expect(await createProfilePhotoGateway('u1').restore('user-photos/u2/1.webp')).toBe(false)
  })
})
