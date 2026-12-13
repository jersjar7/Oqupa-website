// DISC-19 — one live list per signed-in person, shared by the bell and the
// Notificaciones page (the app's NotificationsBloc runs one stream app-wide).
// The unread count is the app's: unread records among the newest 50.
import { describe, it, expect, vi, beforeEach } from 'vitest'

const svc = vi.hoisted(() => ({
  listeners: [] as { uid: string; onItems: (i: unknown[]) => void; onError: (e: unknown) => void; stop: ReturnType<typeof vi.fn> }[],
  markNotificationRead: vi.fn(async () => {}),
  markAllNotificationsRead: vi.fn(async () => {}),
}))
vi.mock('../notificationsService', () => ({
  watchNotifications: (uid: string, onItems: (i: unknown[]) => void, onError: (e: unknown) => void) => {
    const stop = vi.fn()
    svc.listeners.push({ uid, onItems, onError, stop })
    return stop
  },
  markNotificationRead: svc.markNotificationRead,
  markAllNotificationsRead: svc.markAllNotificationsRead,
}))

import { useNotificationsStore, unreadCount } from '../notificationsStore'

const rec = (id: string, isRead: boolean) => ({ id, title: id, body: '', createdAt: new Date(), isRead, type: 'x', data: {} })
const s = () => useNotificationsStore.getState()

beforeEach(() => {
  svc.listeners.length = 0
  vi.clearAllMocks()
  s().reset()
})

describe('the shared list', () => {
  it('two users of the list (bell + page) share one listener', () => {
    const a = s().acquire('u1')
    const b = s().acquire('u1')
    expect(svc.listeners).toHaveLength(1)
    expect(s().status).toBe('loading')
    svc.listeners[0]!.onItems([rec('n1', false), rec('n2', true)])
    expect(s().status).toBe('ready')
    expect(unreadCount(s().items)).toBe(1)
    a()
    expect(svc.listeners[0]!.stop).not.toHaveBeenCalled()
    b()
    expect(svc.listeners[0]!.stop).toHaveBeenCalledTimes(1)
    expect(s().items).toEqual([])
  })
  it('another person signs in: the old list goes, a new one starts', () => {
    s().acquire('u1')
    svc.listeners[0]!.onItems([rec('n1', false)])
    s().acquire('u2')
    expect(svc.listeners[0]!.stop).toHaveBeenCalled()
    expect(svc.listeners[1]!.uid).toBe('u2')
    expect(s().items).toEqual([])
  })
  it('a failed listen is an error state, never a crash', () => {
    s().acquire('u1')
    svc.listeners[0]!.onError(new Error('x'))
    expect(s().status).toBe('error')
  })
})

describe('marking read', () => {
  it('one: shown read at once, then written', async () => {
    s().acquire('u1')
    svc.listeners[0]!.onItems([rec('n1', false), rec('n2', false)])
    await s().markRead('n1')
    expect(svc.markNotificationRead).toHaveBeenCalledWith('u1', 'n1')
    expect(s().items.find((i) => i.id === 'n1')!.isRead).toBe(true)
    expect(unreadCount(s().items)).toBe(1)
  })
  it('one already read: nothing written', async () => {
    s().acquire('u1')
    svc.listeners[0]!.onItems([rec('n1', true)])
    await s().markRead('n1')
    expect(svc.markNotificationRead).not.toHaveBeenCalled()
  })
  it('all: every one shown read at once (the bell dot clears), then written', async () => {
    s().acquire('u1')
    svc.listeners[0]!.onItems([rec('n1', false), rec('n2', false)])
    const ok = await s().markAllRead()
    expect(ok).toBe(true)
    expect(svc.markAllNotificationsRead).toHaveBeenCalledWith('u1')
    expect(unreadCount(s().items)).toBe(0)
  })
  it('all fails: the dots come back and the caller is told', async () => {
    s().acquire('u1')
    svc.listeners[0]!.onItems([rec('n1', false)])
    svc.markAllNotificationsRead.mockRejectedValueOnce(new Error('offline'))
    const ok = await s().markAllRead()
    expect(ok).toBe(false)
    expect(unreadCount(s().items)).toBe(1)
  })
  it('one fails: quietly shown unread again', async () => {
    s().acquire('u1')
    svc.listeners[0]!.onItems([rec('n1', false)])
    svc.markNotificationRead.mockRejectedValueOnce(new Error('offline'))
    await s().markRead('n1')
    expect(unreadCount(s().items)).toBe(1)
  })
})
