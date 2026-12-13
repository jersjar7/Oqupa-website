// DISC-19 — how a notification's time and day group read, word for word the
// app's list (notifications_page.dart: _formatTimestamp, _groupFor). Both use
// the device's own calendar day.

export type NotificationGroupLabel = 'Hoy' | 'Esta semana' | 'Anteriores'

const MIN = 60_000
const H = 60 * MIN
const D = 24 * H

/** "Ahora", "Hace 5 min", "Hace 3 h", "Hace 1 día", "Hace 4 días", then "2/11/2026". */
export function notificationTime(at: Date, now: Date = new Date()): string {
  const diff = Math.max(0, now.getTime() - at.getTime())
  if (diff < MIN) return 'Ahora'
  if (diff < H) return `Hace ${Math.floor(diff / MIN)} min`
  if (diff < D) return `Hace ${Math.floor(diff / H)} h`
  const days = Math.floor(diff / D)
  if (days < 7) return `Hace ${days} ${days === 1 ? 'día' : 'días'}`
  return `${at.getDate()}/${at.getMonth() + 1}/${at.getFullYear()}`
}

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()

export function notificationGroup(at: Date, now: Date = new Date()): NotificationGroupLabel {
  const days = Math.round((startOfDay(now) - startOfDay(at)) / D)
  if (days <= 0) return 'Hoy'
  if (days < 7) return 'Esta semana'
  return 'Anteriores'
}

export interface NotificationGroup<T> {
  label: NotificationGroupLabel
  items: T[]
}

/** Newest first in, newest first out: a new group whenever the bucket changes. */
export function groupNotifications<T extends { createdAt: Date }>(items: T[], now: Date = new Date()): NotificationGroup<T>[] {
  const out: NotificationGroup<T>[] = []
  for (const item of items) {
    const label = notificationGroup(item.createdAt, now)
    const last = out[out.length - 1]
    if (last && last.label === label) last.items.push(item)
    else out.push({ label, items: [item] })
  }
  return out
}
