// DISC-19 — the signed-in person's live notifications, shared by every screen
// that shows them (one listener, notificationsStore).
import { useEffect } from 'react'
import { useAuthStore } from '@/stores/authStore'
import { unreadCount, useNotificationsStore } from './notificationsStore'

export function useNotificationFeed() {
  const { firebaseUser, user } = useAuthStore()
  const uid = firebaseUser?.uid ?? null
  const hasProfile = !!user
  const signedIn = !!uid && hasProfile
  const acquire = useNotificationsStore((s) => s.acquire)
  const status = useNotificationsStore((s) => s.status)
  const items = useNotificationsStore((s) => s.items)
  const markRead = useNotificationsStore((s) => s.markRead)
  const markAllRead = useNotificationsStore((s) => s.markAllRead)
  useEffect(() => (signedIn && uid ? acquire(uid) : undefined), [signedIn, uid, acquire])
  return {
    signedIn,
    status: signedIn ? status : 'idle',
    items: signedIn ? items : [],
    unread: signedIn ? unreadCount(items) : 0,
    markRead,
    markAllRead,
  }
}
