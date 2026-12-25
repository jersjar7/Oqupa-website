// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/firebase', () => ({ functions: {} }))
vi.mock('firebase/functions', () => ({ httpsCallable: vi.fn(() => vi.fn()) }))

import { cleanJpeg, createPhotoMasterQueue, encodeLargePhoto, fitWithin, type PhotoMasterDeps } from '../photoMasterService'

const file = (name: string, size = 10) => new File(['x'.repeat(size)], name, { type: 'image/jpeg' })
const large = { blob: new Blob(['large'], { type: 'image/webp' }), width: 4096, height: 3072 }

function deps<T extends Partial<PhotoMasterDeps>>(over: T = {} as T) {
  const log: string[] = []
  const d = {
    encode: vi.fn(async () => large as typeof large | null),
    step: vi.fn(async (data: Record<string, unknown>) =>
      data.category === 'property-master' ? { status: 'ok', uploadUrl: `https://put/${data.objectKey}` } : { status: 'ok' }),
    put: vi.fn(async () => {}),
    wait: vi.fn(async () => {}),
    log: (m: string) => void log.push(m),
    ...over,
  }
  return { d, log, queue: createPhotoMasterQueue(d) }
}

describe('the larger copy travels in the background', () => {
  it('asks, sends and confirms, naming the photo it belongs to', async () => {
    const { d, queue } = deps()
    await queue.add([{ file: file('a'), objectKey: 'property-photos/p/1-0.webp' }])
    expect(vi.mocked(d.step).mock.calls).toEqual([
      [{ category: 'property-master', objectKey: 'property-photos/p/1-0.webp', size: 5, contentType: 'image/webp', width: 4096, height: 3072 }],
      [{ category: 'property-master-done', objectKey: 'property-photos/p/1-0.webp' }],
    ])
    expect(d.put).toHaveBeenCalledWith('https://put/property-photos/p/1-0.webp', large.blob)
  })

  it('opens and sends one photo at a time, even when two listings are published in a row', async () => {
    let open = 0
    let most = 0
    const { queue } = deps({
      encode: async () => { open++; most = Math.max(most, open); await Promise.resolve(); return large },
      put: async () => { await Promise.resolve(); open-- },
    })
    void queue.add([{ file: file('a'), objectKey: 'a' }, { file: file('b'), objectKey: 'b' }])
    await queue.add([{ file: file('c'), objectKey: 'c' }])
    expect(most).toBe(1)
  })

  it('nothing to gain: nothing is asked or sent', async () => {
    const { d, queue } = deps({ encode: vi.fn(async () => null) })
    await queue.add([{ file: file('a'), objectKey: 'a' }])
    expect(d.step).not.toHaveBeenCalled()
  })

  it.each(['exists', 'not_larger', 'limit', 'something new'])('"%s" ends it quietly', async (status) => {
    const { d, log, queue } = deps({ step: vi.fn(async () => ({ status })) })
    await queue.add([{ file: file('a'), objectKey: 'a' }])
    expect(d.step).toHaveBeenCalledOnce()
    expect(d.put).not.toHaveBeenCalled()
    expect(log).toEqual([])
  })

  it('a failure is tried three times in all, logged, never thrown, and the next photo still goes', async () => {
    const put = vi.fn(async (url: string) => { if (url.endsWith('a')) throw new Error('offline') })
    const { d, log, queue } = deps({ put })
    await expect(queue.add([{ file: file('a'), objectKey: 'a' }, { file: file('b'), objectKey: 'b' }])).resolves.toBeUndefined()
    expect(put.mock.calls.filter(([u]) => u.endsWith('a'))).toHaveLength(3)
    expect(put.mock.calls.filter(([u]) => u.endsWith('b'))).toHaveLength(1)
    expect(vi.mocked(d.wait).mock.calls).toEqual([[5_000], [30_000]])
    expect(d.encode).toHaveBeenCalledTimes(2) // a retry does not open the photo again
    expect(log).toHaveLength(1)
  })

  it('not her photo, or a photo that cannot be opened: no retry', async () => {
    const refused = deps({ step: vi.fn(async () => { throw Object.assign(new Error('no'), { code: 'functions/permission-denied' }) }) })
    await refused.queue.add([{ file: file('a'), objectKey: 'a' }])
    expect(refused.d.step).toHaveBeenCalledOnce()
    const broken = deps({ encode: async () => { throw new Error('decode') } })
    await broken.queue.add([{ file: file('a'), objectKey: 'a' }])
    expect(broken.d.step).not.toHaveBeenCalled()
    expect(broken.log).toHaveLength(1)
  })
})

describe('the copy itself', () => {
  it('fits 4096 on the long side and is never enlarged', () => {
    expect(fitWithin(8064, 6048, 4096)).toEqual({ width: 4096, height: 3072 })
    expect(fitWithin(3024, 4032, 4096)).toEqual({ width: 3024, height: 4032 })
  })

  it("loses Safari's EXIF block, comments and a second picture; keeps the picture and its colours", () => {
    const seg = (m: number, text: string) => [0xff, m, 0, text.length + 2, ...[...text].map((c) => c.charCodeAt(0))]
    const bytes = new Uint8Array([
      0xff, 0xd8, ...seg(0xe0, 'JFIF\0'), ...seg(0xe1, 'Exif\0GPS'), ...seg(0xe2, 'ICC_PROFILE\0x'), ...seg(0xe2, 'MPF\0'), ...seg(0xfe, 'casa'),
      ...seg(0xc0, 'pixels'), 0xff, 0xda, 1, 2, 3, 0xff, 0xd9,
    ])
    const out = String.fromCharCode(...cleanJpeg(bytes)!)
    expect(out).not.toMatch(/Exif|GPS|MPF|casa/)
    expect(out).toMatch(/JFIF.*ICC_PROFILE.*pixels/s)
    expect(out.endsWith('\x01\x02\x03\xff\xd9')).toBe(true)
    expect(cleanJpeg(new Uint8Array([1, 2, 3, 4]))).toBeNull()
    expect(cleanJpeg(bytes.subarray(0, 20))).toBeNull()
  })

  describe('in the browser', () => {
    afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks() })
    const browser = (w: number, h: number, blobs: (type: string, q: number) => Blob) => {
      const close = vi.fn()
      const open = vi.fn(async () => ({ width: w, height: h, close }))
      vi.stubGlobal('createImageBitmap', open)
      vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage: vi.fn() } as never)
      vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function (cb, type, q) { cb(blobs(type!, q as number)) })
      return { close, open }
    }

    it('opens the photo the right way up, gives its memory back, and makes a WebP', async () => {
      const b = browser(8000, 6000, (type) => new Blob(['x'], { type }))
      expect(await encodeLargePhoto(file('a'))).toMatchObject({ width: 4096, height: 3072, blob: { type: 'image/webp' } })
      expect(b.open).toHaveBeenCalledWith(expect.any(File), { imageOrientation: 'from-image' })
      expect(b.close).toHaveBeenCalledOnce()
    })

    it('a photo no larger than the one people see is skipped', async () => {
      const b = browser(1920, 1080, (type) => new Blob(['x'], { type }))
      expect(await encodeLargePhoto(file('a'))).toBeNull()
      expect(b.close).toHaveBeenCalledOnce()
    })

    it('too many bytes: a lighter one; still too many: none', async () => {
      const heavy = { size: 9 * 1024 * 1024, type: 'image/webp' } as Blob
      browser(4000, 3000, (type, q) => (q > 0.8 ? heavy : new Blob(['light'], { type })))
      expect((await encodeLargePhoto(file('a')))!.blob.size).toBe(5)
      browser(4000, 3000, () => heavy)
      expect(await encodeLargePhoto(file('a'))).toBeNull()
    })
  })
})
