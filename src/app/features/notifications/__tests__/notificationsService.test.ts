// DISC-19 — the website reads and marks the app's notification records,
// users/{uid}/notifications, exactly as the app's repository does
// (notifications_repository_impl.dart): the newest 50 by createdAt; a read
// writes { isRead: true } and nothing else (the rules allow only that field).
import { describe, it, expect, vi, beforeEach } from 'vitest'

const fs = vi.hoisted(() => {
  const batches: { ops: unknown[][]; commit: ReturnType<typeof vi.fn> }[] = []
  return {
    batches,
    updateDoc: vi.fn(async () => {}),
    getDocs: vi.fn(async (..._a: unknown[]) => ({ docs: [] as unknown[] })),
    onSnapshot: vi.fn((..._a: unknown[]) => () => {}),
    writeBatch: vi.fn(() => {
      const b = { ops: [] as unknown[][], commit: vi.fn(async () => {}) }
      batches.push(b)
      return { update: (...a: unknown[]) => { b.ops.push(['update', ...a]) }, commit: b.commit }
    }),
  }
})
vi.mock('firebase/firestore', () => ({
  collection: (_db: unknown, ...path: string[]) => ({ path: path.join('/') }),
  doc: (_db: unknown, ...path: string[]) => ({ path: path.join('/') }),
  query: (ref: { path: string }, ...parts: unknown[]) => ({ path: ref.path, parts }),
  orderBy: (f: string, d: string) => ['orderBy', f, d],
  limit: (n: number) => ['limit', n],
  where: (f: string, op: string, v: unknown) => ['where', f, op, v],
  updateDoc: fs.updateDoc,
  getDocs: fs.getDocs,
  onSnapshot: fs.onSnapshot,
  writeBatch: fs.writeBatch,
}))
vi.mock('@/lib/firebase', () => ({ db: {} }))

import {
  parseNotification, watchNotifications, markNotificationRead, markAllNotificationsRead, NOTIFICATIONS_LIMIT,
} from '../notificationsService'

const ts = (d: Date) => ({ toDate: () => d })

beforeEach(() => {
  vi.clearAllMocks()
  fs.batches.length = 0
})

describe('parseNotification', () => {
  it('reads the record the server writes', () => {
    const at = new Date('2026-12-13T10:00:00Z')
    expect(parseNotification('n1', {
      title: 'Tu propiedad está publicada', body: 'Ya aparece en el mapa.', createdAt: ts(at), isRead: false,
      type: 'listingPublished', data: { listingId: 'L1', thumbKey: 'property-photos/p/1.webp' },
    })).toEqual({
      id: 'n1', title: 'Tu propiedad está publicada', body: 'Ya aparece en el mapa.', createdAt: at, isRead: false,
      type: 'listingPublished', data: { listingId: 'L1', thumbKey: 'property-photos/p/1.webp' },
    })
  })
  it('lenient like the app: missing fields become empty, a pending time is now', () => {
    const before = Date.now()
    const n = parseNotification('n2', { createdAt: null, data: 'x' })
    expect(n).toMatchObject({ title: '', body: '', isRead: false, type: '', data: {} })
    expect(n.createdAt.getTime()).toBeGreaterThanOrEqual(before)
  })
})

describe('watchNotifications', () => {
  it('listens to the newest 50 of users/{uid}/notifications, newest first', () => {
    const onItems = vi.fn()
    watchNotifications('u1', onItems, vi.fn())
    const q = fs.onSnapshot.mock.calls[0]![0] as { path: string; parts: unknown[] }
    expect(q.path).toBe('users/u1/notifications')
    expect(q.parts).toEqual([['orderBy', 'createdAt', 'desc'], ['limit', NOTIFICATIONS_LIMIT]])
    expect(NOTIFICATIONS_LIMIT).toBe(50)
    const next = fs.onSnapshot.mock.calls[0]![1] as (s: unknown) => void
    next({ docs: [{ id: 'a', data: () => ({ title: 'A', isRead: true, createdAt: ts(new Date()) }) }] })
    expect(onItems.mock.calls[0]![0].map((n: { id: string }) => n.id)).toEqual(['a'])
  })
  it('reports a failed listen', () => {
    const onError = vi.fn()
    watchNotifications('u1', vi.fn(), onError)
    const fail = fs.onSnapshot.mock.calls[0]![2] as (e: Error) => void
    fail(new Error('permission-denied'))
    expect(onError).toHaveBeenCalled()
  })
})

describe('marking read', () => {
  it('one: { isRead: true } only', async () => {
    await markNotificationRead('u1', 'n1')
    expect(fs.updateDoc).toHaveBeenCalledWith({ path: 'users/u1/notifications/n1' }, { isRead: true })
  })
  it('all: every unread record, in batches of 400, { isRead: true } only', async () => {
    const docs = Array.from({ length: 450 }, (_, i) => ({ id: `n${i}`, ref: { path: `users/u1/notifications/n${i}` } }))
    fs.getDocs.mockResolvedValueOnce({ docs })
    await markAllNotificationsRead('u1')
    const q = fs.getDocs.mock.calls[0]![0] as unknown as { path: string; parts: unknown[] }
    expect(q).toEqual({ path: 'users/u1/notifications', parts: [['where', 'isRead', '==', false]] })
    expect(fs.batches.map((b) => b.ops.length)).toEqual([400, 50])
    expect(fs.batches[0]!.ops[0]).toEqual(['update', { path: 'users/u1/notifications/n0' }, { isRead: true }])
    expect(fs.batches.every((b) => b.commit.mock.calls.length === 1)).toBe(true)
  })
  it('all, with nothing unread: writes nothing', async () => {
    await markAllNotificationsRead('u1')
    expect(fs.writeBatch).not.toHaveBeenCalled()
  })
})
