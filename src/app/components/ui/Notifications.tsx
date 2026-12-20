import type { CSSProperties, ReactNode } from 'react'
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
  /** A second line under the text: the record's body (DISC-19). */
  detail?: string
  /** A notice from Oqupa itself: its icon on a soft green circle, in place of an avatar (the app's list). */
  icon?: ReactNode
  /** The listing's photo, on the right (the app's thumbKey). */
  thumbUrl?: string
}

/**
 * One row of the panel the bell opens (UI-03b, board b-w-status-notif), and of
 * the Notificaciones page (DISC-19). Unread: medium weight and a green dot.
 * Clicking opens it; the caller marks it read. A notice from Oqupa shows its
 * icon on a soft green circle, as the app's list; the listing photo sits on
 * the right when there is one.
 */
export function NotificationRow({ item, onOpen, demo, clampDetail = false, className = '', phone = false }: {
  /** VAR-60 (m-w-notifs): the phone page's row — the time in lower case, «hace 3 h». */
  phone?: boolean
  item: NotificationItem
  onOpen: (id: string) => void
  demo?: Extract<DemoState, 'hover' | 'focus'>
  /** The panel keeps the body to two lines; the page shows it whole. */
  clampDetail?: boolean
  className?: string
}) {
  return (
    <button
      type="button"
      data-demo={demo}
      onClick={() => onOpen(item.id)}
      className={`flex w-full cursor-pointer items-start gap-3 rounded-[12px] px-3 py-2.5 text-left outline-none hover:bg-surface-muted data-[demo=hover]:bg-surface-muted focus-visible:inset-ring-2 focus-visible:inset-ring-secondary data-[demo=focus]:inset-ring-2 data-[demo=focus]:inset-ring-secondary ${className}`}
    >
      {item.icon ? (
        <span data-icon-circle="" aria-hidden="true" className="flex size-[38px] shrink-0 items-center justify-center rounded-full bg-green-soft text-secondary *:size-[19px]">
          {item.icon}
        </span>
      ) : (
        <Avatar name={item.avatarName} photoUrl={item.avatarUrl} size={38} square={item.avatarSquare} />
      )}
      <span className="min-w-0 flex-1">
        <span className={`block break-words text-[15.5px] leading-[21px] text-ink ${item.unread ? 'font-medium' : ''}`}>{item.text}</span>
        {item.detail && (
          <span className={`mt-0.5 break-words text-[15px] leading-5 text-ink-secondary ${clampDetail ? 'line-clamp-2' : 'block'}`}>{item.detail}</span>
        )}
        <span className={`mt-0.5 block text-[14px] leading-5 text-ink-tertiary ${phone ? 'lowercase' : ''}`}>{item.time}</span>
        {item.unread && <span className="sr-only">No leída</span>}
      </span>
      {item.thumbUrl && (
        <img data-thumb="" src={item.thumbUrl} alt="" loading="lazy" width={52} height={52} className="size-[52px] shrink-0 rounded-[10px] bg-surface-muted object-cover" />
      )}
      {item.unread
        ? <span data-unread-dot="" aria-hidden="true" className="mt-1.5 size-[9px] shrink-0 rounded-full bg-secondary" />
        : item.thumbUrl ? <span aria-hidden="true" className="w-[9px] shrink-0" /> : null}
    </button>
  )
}

export interface NotificationGroupView {
  label: string
  items: NotificationItem[]
}

/**
 * The panel the bell opens: "Marcar todo como leído" at the top while any is
 * unread, then the rows — under their day ("Hoy", "Esta semana",
 * "Anteriores") when given as groups — and an optional footer ("Ver todas").
 * When every one is read, the bell's dot clears (the caller owns the bell).
 */
export function NotificationPanel({ items, groups, status = 'ready', onOpen, onMarkAllRead, footer, empty, className = '', bodyClassName = '', style }: {
  items?: NotificationItem[]
  groups?: NotificationGroupView[]
  status?: 'loading' | 'error' | 'ready'
  onOpen: (id: string) => void
  onMarkAllRead: () => void
  footer?: ReactNode
  /** Shown in place of the one-line "No tienes notificaciones" when there are none (ALN-03, the drawn empty window). */
  empty?: ReactNode
  className?: string
  /** The rows' box: the bell makes it scroll so the footer stays in sight. */
  bodyClassName?: string
  style?: CSSProperties
}) {
  const all = groups ? groups.flatMap((g) => g.items) : (items ?? [])
  const anyUnread = all.some((i) => i.unread)
  const message = status === 'loading' ? 'Cargando…'
    : status === 'error' ? 'No pudimos cargar tus notificaciones.'
      : all.length === 0 ? 'No tienes notificaciones' : null
  return (
    <section aria-label="Notificaciones" style={style} className={`w-full max-w-[380px] rounded-[18px] bg-white p-1.5 shadow-float inset-ring-1 inset-ring-border ${className}`}>
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-3 gap-y-1 px-3 pb-1.5 pt-1">
        <h3 className="font-serif text-h3 font-normal text-ink">Notificaciones</h3>
        {anyUnread && status === 'ready' && (
          <button
            type="button"
            onClick={onMarkAllRead}
            className={`inline-flex min-h-11 cursor-pointer items-center whitespace-nowrap rounded font-sans text-[15px] font-medium text-secondary hover:underline hover:underline-offset-2 ${FOCUS_RING}`}
          >
            Marcar todo como leído
          </button>
        )}
      </div>
      <div className={bodyClassName}>
      {status === 'ready' && all.length === 0 && empty ? (
        empty
      ) : message ? (
        <p className="px-3 py-4 text-[15px] leading-5 text-ink-secondary">{message}</p>
      ) : groups ? (
        groups.map((g) => (
          <div key={g.label}>
            <h4 className="px-3 pb-1 pt-3 font-sans text-[13px] font-medium uppercase tracking-[1px] text-ink-secondary">{g.label}</h4>
            <ul className="flex flex-col">
              {g.items.map((i, n) => <li key={i.id} className={n > 0 ? 'border-t border-border' : ''}><NotificationRow item={i} onOpen={onOpen} clampDetail /></li>)}
            </ul>
          </div>
        ))
      ) : (
        <ul className="flex flex-col">
          {all.map((i) => <li key={i.id}><NotificationRow item={i} onOpen={onOpen} /></li>)}
        </ul>
      )}
      </div>
      {footer}
    </section>
  )
}
