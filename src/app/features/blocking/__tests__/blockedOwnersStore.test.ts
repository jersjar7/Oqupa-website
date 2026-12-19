// BLK-01 (ADR-099 #4): the website reads the same blocked list as the app,
// users/{uid}/blockedOwners, live. Its listings are hidden from the map, the
// list and Guardados; Usuarios bloqueados unblocks.
import { describe, it, expect, beforeEach, vi } from 'vitest'
import {
  createBlockedOwnersStore,
  withoutBlocked,
  type BlockedOwner,
  type BlockedOwnersSource,
} from '../blockedOwnersStore'

function fakeSource() {
  const watchers = new Map<string, { next: (l: BlockedOwner[]) => void; fail: (e: Error) => void }>()
  const unsubscribed: string[] = []
  const source: BlockedOwnersSource = {
    watch: (uid, next, fail) => {
      watchers.set(uid, { next, fail })
      return () => unsubscribed.push(uid)
    },
  }
  return { source, watchers, unsubscribed }
}

describe('blocked owners store', () => {
  let f: ReturnType<typeof fakeSource>
  beforeEach(() => {
    f = fakeSource()
  })

  it('starts empty and not ready; a signed-in account\'s list arrives live', () => {
    const s = createBlockedOwnersStore(f.source)
    expect(s.get()).toMatchObject({ uid: null, ready: false, owners: [] })
    s.start('ana')
    expect(s.get()).toMatchObject({ uid: 'ana', ready: false })
    f.watchers.get('ana')!.next([{ ownerId: 'u1', name: 'Pedro Vílchez' }])
    expect(s.get().ready).toBe(true)
    expect([...s.get().ids]).toEqual(['u1'])
    // Unblocked on the app: gone at once.
    f.watchers.get('ana')!.next([])
    expect(s.get().ids.size).toBe(0)
  })

  it('signing out forgets the list and stops listening', () => {
    const s = createBlockedOwnersStore(f.source)
    s.start('ana')
    f.watchers.get('ana')!.next([{ ownerId: 'u1' }])
    s.stop()
    expect(f.unsubscribed).toEqual(['ana'])
    expect(s.get()).toMatchObject({ uid: null, ready: false, owners: [] })
    expect(s.get().ids.size).toBe(0)
  })

  it('another account sees only its own list', () => {
    const s = createBlockedOwnersStore(f.source)
    s.start('ana')
    f.watchers.get('ana')!.next([{ ownerId: 'u1' }])
    s.start('luis')
    expect(s.get().ids.size).toBe(0)
    // A late answer for Ana changes nothing for Luis.
    f.watchers.get('ana')!.next([{ ownerId: 'u9' }])
    expect(s.get().ids.size).toBe(0)
  })

  it('a failed read is said as failed, never as «nobody blocked»', () => {
    const s = createBlockedOwnersStore(f.source)
    s.start('ana')
    f.watchers.get('ana')!.fail(new Error('permission-denied'))
    expect(s.get()).toMatchObject({ ready: false, failed: true })
  })

  it('starting the same account twice keeps one listener', () => {
    const s = createBlockedOwnersStore(f.source)
    const watch = vi.spyOn(f.source, 'watch')
    s.start('ana')
    s.start('ana')
    expect(watch).toHaveBeenCalledTimes(1)
  })

  it('listeners hear each change', () => {
    const s = createBlockedOwnersStore(f.source)
    const heard = vi.fn()
    s.subscribe(heard)
    s.start('ana')
    f.watchers.get('ana')!.next([{ ownerId: 'u1' }])
    expect(heard).toHaveBeenCalled()
  })
})

describe('withoutBlocked', () => {
  const item = (id: string, ownerId: string) => ({ listing: { id, ownerId } })
  it('drops the listings of blocked publishers and keeps the rest in order', () => {
    const items = [item('a', 'u1'), item('b', 'u2'), item('c', 'u1'), item('d', 'u3')]
    expect(withoutBlocked(items, new Set(['u1'])).map((i) => i.listing.id)).toEqual(['b', 'd'])
  })
  it('with nobody blocked, returns the same array (no new render)', () => {
    const items = [item('a', 'u1')]
    expect(withoutBlocked(items, new Set())).toBe(items)
  })
})
