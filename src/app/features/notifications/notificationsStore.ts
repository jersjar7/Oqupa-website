// DISC-19 — one live notifications list per signed-in person, shared by the
// bell and the Notificaciones page, as the app's NotificationsBloc runs one
// stream app-wide. Marking read shows at once (the bell's dot clears the
// moment "Marcar todo como leído" is pressed) and is undone if the write fails.
import { create } from 'zustand'
import {
  markAllNotificationsRead, markNotificationRead, watchNotifications, type NotificationRecord,
} from './notificationsService'

type Status = 'idle' | 'loading' | 'ready' | 'error'

interface State {
  uid: string | null
  status: Status
  /** What the screens show: the records with the reads not yet echoed back. */
  items: NotificationRecord[]
  /** Starts (or shares) the list for uid; call the returned function when done. */
  acquire: (uid: string) => () => void
  markRead: (id: string) => Promise<void>
  /** false when the write failed (the dots are back). */
  markAllRead: () => Promise<boolean>
  reset: () => void
}

/** The bell's count, as the app's: unread records among the newest 50. */
export const unreadCount = (items: NotificationRecord[]) => items.filter((i) => !i.isRead).length

let raw: NotificationRecord[] = []
let readNow = new Set<string>()
let stop: (() => void) | null = null
let users = 0

const view = () => raw.map((r) => (readNow.has(r.id) && !r.isRead ? { ...r, isRead: true } : r))

export const useNotificationsStore = create<State>((set, get) => {
  const publish = () => set({ items: view() })
  const close = () => {
    stop?.()
    stop = null
    raw = []
    readNow = new Set()
    set({ uid: null, status: 'idle', items: [] })
  }
  return {
    uid: null,
    status: 'idle',
    items: [],
    acquire: (uid) => {
      if (get().uid !== uid) {
        close()
        users = 0
        set({ uid, status: 'loading' })
        stop = watchNotifications(
          uid,
          (items) => {
            if (get().uid !== uid) return
            raw = items
            set({ status: 'ready', items: view() })
          },
          () => { if (get().uid === uid) set({ status: 'error' }) },
        )
      }
      users += 1
      let released = false
      return () => {
        if (released) return
        released = true
        users -= 1
        if (users <= 0 && get().uid === uid) { users = 0; close() }
      }
    },
    markRead: async (id) => {
      const uid = get().uid
      const item = get().items.find((i) => i.id === id)
      if (!uid || !item || item.isRead) return
      readNow.add(id)
      publish()
      try {
        await markNotificationRead(uid, id)
      } catch {
        readNow.delete(id)
        publish()
      }
    },
    markAllRead: async () => {
      const uid = get().uid
      if (!uid) return false
      const ids = get().items.filter((i) => !i.isRead).map((i) => i.id)
      ids.forEach((id) => readNow.add(id))
      publish()
      try {
        await markAllNotificationsRead(uid)
        return true
      } catch {
        ids.forEach((id) => readNow.delete(id))
        publish()
        return false
      }
    },
    reset: () => { close(); users = 0 },
  }
})
