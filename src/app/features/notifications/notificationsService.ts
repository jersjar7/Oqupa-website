// DISC-19 — the website's half of the notification records the server writes
// in users/{uid}/notifications (notifyUser, NOT-01). Same reads and writes as
// the app's repository (notifications_repository_impl.dart): the newest 50 by
// createdAt, and marking read writes { isRead: true } only — the one field the
// Firestore rules let a person change. Titles and bodies are never logged.
import {
  collection, doc, getDocs, limit, onSnapshot, orderBy, query, updateDoc, where, writeBatch,
} from 'firebase/firestore'
import { db } from '@/lib/firebase'

export const NOTIFICATIONS_LIMIT = 50
const BATCH_LIMIT = 400

export interface NotificationRecord {
  id: string
  title: string
  body: string
  createdAt: Date
  isRead: boolean
  type: string
  /** The ids the server put in data, as strings (listingId, thumbKey, …). */
  data: Record<string, unknown>
}

const str = (v: unknown) => (typeof v === 'string' ? v : '')

export function parseNotification(id: string, d: Record<string, unknown>): NotificationRecord {
  const at = d.createdAt as { toDate?: () => Date } | null | undefined
  const data = d.data && typeof d.data === 'object' && !Array.isArray(d.data) ? (d.data as Record<string, unknown>) : {}
  return {
    id,
    title: str(d.title),
    body: str(d.body),
    // A record whose server time is still pending reads as now, as in the app.
    createdAt: typeof at?.toDate === 'function' ? at.toDate() : new Date(),
    isRead: d.isRead === true,
    type: str(d.type),
    data,
  }
}

const notificationsRef = (uid: string) => collection(db, 'users', uid, 'notifications')

/** Live: the newest 50, newest first. Returns the unsubscribe. */
export function watchNotifications(
  uid: string,
  onItems: (items: NotificationRecord[]) => void,
  onError: (e: unknown) => void,
): () => void {
  return onSnapshot(
    query(notificationsRef(uid), orderBy('createdAt', 'desc'), limit(NOTIFICATIONS_LIMIT)),
    (snap) => onItems(snap.docs.map((x) => parseNotification(x.id, x.data() as Record<string, unknown>))),
    (e) => onError(e),
  )
}

export async function markNotificationRead(uid: string, id: string): Promise<void> {
  await updateDoc(doc(db, 'users', uid, 'notifications', id), { isRead: true })
}

/** Every unread record, not only the 50 shown — as the app's "mark all". */
export async function markAllNotificationsRead(uid: string): Promise<void> {
  const snap = await getDocs(query(notificationsRef(uid), where('isRead', '==', false)))
  for (let start = 0; start < snap.docs.length; start += BATCH_LIMIT) {
    const batch = writeBatch(db)
    for (const d of snap.docs.slice(start, start + BATCH_LIMIT)) batch.update(d.ref, { isRead: true })
    await batch.commit()
  }
}
