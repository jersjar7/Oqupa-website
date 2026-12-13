// Shared test doubles for DISC-19: a fake notificationsService (live list
// driven by the test) and a signed-in person.
import { vi } from 'vitest'
import type { NotificationRecord } from '../notificationsService'

export const feed = {
  listeners: [] as { uid: string; onItems: (i: NotificationRecord[]) => void; onError: (e: unknown) => void }[],
  markNotificationRead: vi.fn(async (..._a: unknown[]) => {}),
  markAllNotificationsRead: vi.fn(async (..._a: unknown[]) => {}),
  push(items: NotificationRecord[]) { feed.listeners[feed.listeners.length - 1]!.onItems(items) },
}

export const serviceMock = () => ({
  watchNotifications: (uid: string, onItems: (i: NotificationRecord[]) => void, onError: (e: unknown) => void) => {
    feed.listeners.push({ uid, onItems, onError })
    return () => {}
  },
  markNotificationRead: (...a: unknown[]) => feed.markNotificationRead(...a),
  markAllNotificationsRead: (...a: unknown[]) => feed.markAllNotificationsRead(...a),
})

export const rec = (over: Partial<NotificationRecord> = {}): NotificationRecord => ({
  id: 'n1', title: 'Tu propiedad está publicada', body: 'Ya aparece en el mapa.', createdAt: new Date(),
  isRead: false, type: 'listingPublished', data: { listingId: 'L1' }, ...over,
})
