import Avatar from './Avatar'
import { FOCUS_RING, type DemoState } from './states'

export interface NotificationItem {
  id: string
  text: string
  /** Already worded: "hace 2 h", "ayer". */
  time: string
  unread: boolean
  /** Who it is about — their photo or logo, or initials. */
  avatarName: string
  avatarUrl?: string
  /** An agency logo is a rounded square. */
  avatarSquare?: boolean
}

/**
 * One row of the panel the bell opens (UI-03b, board b-w-status-notif).
 * Unread: medium weight and a green dot. Clicking opens it; the caller marks
 * it read.
 */
export function NotificationRow({ item, onOpen, demo, className = '' }: {
  item: NotificationItem
  onOpen: (id: string) => void
  demo?: Extract<DemoState, 'hover' | 'focus'>
  className?: string
}) {
  return (
    <button
      type="button"
      data-demo={demo}
      onClick={() => onOpen(item.id)}
      className={`flex w-full cursor-pointer items-start gap-3 rounded-[12px] px-3 py-2.5 text-left outline-none hover:bg-surface-muted data-[demo=hover]:bg-surface-muted focus-visible:inset-ring-2 focus-visible:inset-ring-secondary data-[demo=focus]:inset-ring-2 data-[demo=focus]:inset-ring-secondary ${className}`}
    >
      <Avatar name={item.avatarName} photoUrl={item.avatarUrl} size={38} square={item.avatarSquare} />
      <span className="min-w-0 flex-1">
        <span className={`block text-[15.5px] leading-[21px] text-ink ${item.unread ? 'font-medium' : ''}`}>{item.text}</span>
        <span className="block text-[15px] leading-5 text-ink-secondary">{item.time}</span>
        {item.unread && <span className="sr-only">No leída</span>}
      </span>
      {item.unread && <span data-unread-dot="" aria-hidden="true" className="mt-1.5 size-[9px] shrink-0 rounded-full bg-secondary" />}
    </button>
  )
}

/**
 * The panel the bell opens: "Marcar todo como leído" at the top while any is
 * unread, then the rows. When every one is read, the bell's dot clears (the
 * caller owns the bell).
 */
export function NotificationPanel({ items, onOpen, onMarkAllRead, className = '' }: {
  items: NotificationItem[]
  onOpen: (id: string) => void
  onMarkAllRead: () => void
  className?: string
}) {
  const anyUnread = items.some((i) => i.unread)
  return (
    <section aria-label="Notificaciones" className={`w-full max-w-[380px] rounded-[18px] bg-white p-1.5 shadow-float inset-ring-1 inset-ring-border ${className}`}>
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-3 gap-y-1 px-3 pt-1">
        <h3 className="font-serif text-h3 font-normal text-ink">Notificaciones</h3>
        {anyUnread && (
          <button
            type="button"
            onClick={onMarkAllRead}
            className={`cursor-pointer whitespace-nowrap rounded font-sans text-[15px] font-medium text-secondary hover:underline hover:underline-offset-2 ${FOCUS_RING}`}
          >
            Marcar todo como leído
          </button>
        )}
      </div>
      {items.length === 0 ? (
        <p className="px-3 py-4 text-[15px] leading-5 text-ink-secondary">No tienes notificaciones</p>
      ) : (
        <ul className="flex flex-col">
          {items.map((i) => <li key={i.id}><NotificationRow item={i} onOpen={onOpen} /></li>)}
        </ul>
      )}
    </section>
  )
}
