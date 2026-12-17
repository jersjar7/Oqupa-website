// PRO-12 — the website's profile photo states, the same as the app's (PRO-02):
// uploading under a ring, failed with the old photo back and Reintentar,
// Quitar without asking, Deshacer.
import { describe, it, expect, vi } from 'vitest'
import { ProfilePhotoController, type ProfilePhotoGateway } from '../profilePhotoController'

function gateway(over: Partial<ProfilePhotoGateway> = {}): ProfilePhotoGateway {
  return {
    upload: vi.fn(async (_b: Blob, onProgress: (p: number) => void) => { onProgress(0.5); return { key: 'user-photos/u1/2.webp' } }),
    save: vi.fn(async () => true),
    restore: vi.fn(async () => true),
    remove: vi.fn(async () => true),
    ...over,
  }
}
const blob = () => new Blob(['x'], { type: 'image/webp' })

describe('ProfilePhotoController', () => {
  it('starts with the saved photo, or the initials', () => {
    expect(new ProfilePhotoController(gateway(), 'user-photos/u1/1.webp').state.photoKey).toBe('user-photos/u1/1.webp')
    expect(new ProfilePhotoController(gateway(), undefined).state.photoKey).toBeNull()
  })

  it('a new photo shows at once under the ring, then is saved', async () => {
    let finish!: (v: { key: string }) => void
    const g = gateway({ upload: vi.fn(() => new Promise<{ key: string }>((r) => { finish = r })) })
    const c = new ProfilePhotoController(g, 'user-photos/u1/1.webp')
    const seen: string[] = []
    c.subscribe(() => seen.push(c.state.phase))
    const done = c.useNewPhoto(blob(), 'blob:preview')
    expect(c.state.phase).toBe('uploading')
    expect(c.state.preview).toBe('blob:preview')
    expect(c.state.progress).toBeGreaterThan(0)
    finish({ key: 'user-photos/u1/2.webp' })
    expect(await done).toBe(true)
    expect(g.save).toHaveBeenCalledWith('user-photos/u1/2.webp')
    expect(c.state).toMatchObject({ phase: 'idle', photoKey: 'user-photos/u1/2.webp', preview: null, problem: null })
    expect(seen).toContain('uploading')
  })

  it('a failed upload brings the old photo back with Reintentar', async () => {
    const g = gateway({ upload: vi.fn(async () => ({ problem: 'notUploaded' as const })) })
    const c = new ProfilePhotoController(g, 'user-photos/u1/1.webp')
    expect(await c.useNewPhoto(blob(), 'blob:p')).toBe(false)
    expect(c.state).toMatchObject({ phase: 'failed', problem: 'notUploaded', photoKey: 'user-photos/u1/1.webp', preview: null })
    expect(c.canRetry).toBe(true)
    expect(g.save).not.toHaveBeenCalled()
  })

  it('a save that fails after the upload is a failure too (the old photo stays)', async () => {
    const c = new ProfilePhotoController(gateway({ save: vi.fn(async () => false) }), 'user-photos/u1/1.webp')
    expect(await c.useNewPhoto(blob(), 'blob:p')).toBe(false)
    expect(c.state).toMatchObject({ phase: 'failed', problem: 'notUploaded', photoKey: 'user-photos/u1/1.webp' })
  })

  it('Reintentar sends the same photo again', async () => {
    const upload = vi.fn()
      .mockResolvedValueOnce({ problem: 'notUploaded' })
      .mockResolvedValueOnce({ key: 'user-photos/u1/3.webp' })
    const c = new ProfilePhotoController(gateway({ upload }), null)
    const b = blob()
    await c.useNewPhoto(b, 'blob:p')
    expect(await c.retry()).toBe(true)
    expect(upload.mock.calls[1]![0]).toBe(b)
    expect(c.state.photoKey).toBe('user-photos/u1/3.webp')
    expect(c.canRetry).toBe(false)
  })

  it('an unreadable photo offers no Reintentar', () => {
    const c = new ProfilePhotoController(gateway(), null)
    c.couldNotOpen()
    expect(c.state).toMatchObject({ phase: 'failed', problem: 'unreadable' })
    expect(c.canRetry).toBe(false)
  })

  it('ignores a second photo while one is uploading', async () => {
    let finish!: (v: { key: string }) => void
    const g = gateway({ upload: vi.fn(() => new Promise<{ key: string }>((r) => { finish = r })) })
    const c = new ProfilePhotoController(g, null)
    const first = c.useNewPhoto(blob(), 'blob:1')
    expect(await c.useNewPhoto(blob(), 'blob:2')).toBe(false)
    expect(await c.remove()).toBe(false)
    finish({ key: 'user-photos/u1/2.webp' })
    await first
    expect(g.upload).toHaveBeenCalledTimes(1)
  })

  it('Quitar shows the initials at once and Deshacer brings the same photo back', async () => {
    const g = gateway()
    const c = new ProfilePhotoController(g, 'user-photos/u1/1.webp')
    const removing = c.remove()
    expect(c.state.photoKey).toBeNull()
    expect(await removing).toBe(true)
    expect(await c.undoRemove()).toBe(true)
    // Only if no newer photo arrived meanwhile (hostile review, minor 2).
    expect(g.restore).toHaveBeenCalledWith('user-photos/u1/1.webp')
    expect(g.save).not.toHaveBeenCalled()
    expect(c.state.photoKey).toBe('user-photos/u1/1.webp')
    // Only once.
    expect(await c.undoRemove()).toBe(false)
  })

  it('a Quitar that did not save puts the photo back', async () => {
    const c = new ProfilePhotoController(gateway({ remove: vi.fn(async () => false) }), 'user-photos/u1/1.webp')
    expect(await c.remove()).toBe(false)
    expect(c.state.photoKey).toBe('user-photos/u1/1.webp')
  })

  it('a Deshacer that did not save leaves the initials', async () => {
    const c = new ProfilePhotoController(gateway({ restore: vi.fn(async () => false) }), 'user-photos/u1/1.webp')
    await c.remove()
    expect(await c.undoRemove()).toBe(false)
    expect(c.state.photoKey).toBeNull()
  })

  it('a new photo after Quitar forgets the Deshacer', async () => {
    const c = new ProfilePhotoController(gateway(), 'user-photos/u1/1.webp')
    await c.remove()
    await c.useNewPhoto(blob(), 'blob:p')
    expect(await c.undoRemove()).toBe(false)
    expect(c.state.photoKey).toBe('user-photos/u1/2.webp')
  })

  it('a new choice clears the red line', async () => {
    const c = new ProfilePhotoController(gateway({ upload: vi.fn(async () => ({ problem: 'notUploaded' as const })) }), null)
    await c.useNewPhoto(blob(), 'blob:p')
    c.clearProblem()
    expect(c.state).toMatchObject({ phase: 'idle', problem: null })
  })

  it('the ring only moves forward and never shows full before the save', async () => {
    const steps: number[] = []
    const g = gateway({
      upload: vi.fn(async (_b: Blob, on: (p: number) => void) => { on(0.6); on(0.3); on(1); return { key: 'user-photos/u1/2.webp' } }),
    })
    const c = new ProfilePhotoController(g, null)
    c.subscribe(() => { if (c.state.phase === 'uploading') steps.push(c.state.progress) })
    await c.useNewPhoto(blob(), 'blob:p')
    expect(steps).toEqual([...steps].sort((a, b) => a - b))
    expect(Math.max(...steps)).toBeLessThanOrEqual(0.95)
  })

  it('takes a photo changed elsewhere (another tab, the app) when idle', () => {
    const c = new ProfilePhotoController(gateway(), 'user-photos/u1/1.webp')
    c.syncSaved('user-photos/u1/9.webp')
    expect(c.state.photoKey).toBe('user-photos/u1/9.webp')
  })

  it('no new photo while a Quitar is still on its way (an old Quitar must not land after it)', async () => {
    let done!: (v: boolean) => void
    const g = gateway({ remove: vi.fn(() => new Promise<boolean>((r) => { done = r })) })
    const c = new ProfilePhotoController(g, 'user-photos/u1/1.webp')
    const removing = c.remove()
    expect(await c.useNewPhoto(blob(), 'blob:p')).toBe(false)
    expect(g.upload).not.toHaveBeenCalled()
    done(true)
    await removing
    expect(await c.useNewPhoto(blob(), 'blob:p')).toBe(true)
  })
})
