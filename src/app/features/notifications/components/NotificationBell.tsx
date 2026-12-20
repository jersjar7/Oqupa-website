// DISC-19 — the bell in the website's top bar (concept w-notifs; component
// UI-03 IconButton + UI-03b NotificationPanel). A green dot while any of the
// newest 50 records is unread — the same records the app's badge counts. The
// panel matches the phone's list: day groups, the listing photo, "Marcar todo
// como leído" and "Ver todas" (the page holds the rest).
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link, useNavigate } from 'react-router-dom'
import { Bell } from 'lucide-react'
import IconButton from '@/app/components/ui/IconButton'
import { NotificationPanel } from '@/app/components/ui/Notifications'
import { NOTIFICATIONS_PAGE_PATH } from '@/lib/notificationPath'
import { useNotificationFeed } from '../useNotificationFeed'
import { groupNotifications, NOTIFS_EMPTY_LINE, NOTIFS_EMPTY_TITLE } from '../notificationWords'
import { useConceptAlign } from '@/lib/conceptAlign'
import { toRowItem } from '../notificationView'
import { useRatingsOn } from '@/app/features/ratings/ratingsSwitch'
import { useRatingWindow } from '@/app/features/ratings/RatingWindow'

export const PANEL_MAX = 6

/**
 * The panel's distance from the screen's right edge: lined up with the bell,
 * but never closer than 16 px to either edge; on a phone (under 640 px) it
 * spans the screen with 16 px each side.
 */
export function panelRight(bellRight: number, screenWidth: number): number {
  const width = Math.min(400, screenWidth - 32)
  if (screenWidth < 640) return 16
  return Math.min(Math.max(16, screenWidth - bellRight), screenWidth - 16 - width)
}
export const MARK_ALL_ERROR = 'No pudimos marcarlas como leídas. Vuelve a intentarlo.'

export default function NotificationBell({ className = '' }: { className?: string }) {
  const { signedIn, status, items, unread, markRead, markAllRead } = useNotificationFeed()
  const [open, setOpen] = useState(false)
  // ALN-03: the empty window as drawn (w-notifs-empty-menu) — a bell, «Sin
  // notificaciones» and the line, nothing under it.
  const drawn = useConceptAlign()
  const [failed, setFailed] = useState(false)
  const [place, setPlace] = useState<{ top: number; right: number; maxHeight: number } | null>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const panelId = useId()
  const navigate = useNavigate()
  // RATE-03: the ask after a visit opens as the rating window (switch webRatings); off, or no open invite, the list.
  const ratingsOn = useRatingsOn()
  const rating = useRatingWindow()

  const close = useCallback((focusBell = false) => {
    setOpen(false)
    setFailed(false)
    if (focusBell) buttonRef.current?.focus()
  }, [])

  // Under the bell, its right edge on the bell's, never off the screen.
  useLayoutEffect(() => {
    if (!open) return
    const measure = () => {
      const r = buttonRef.current?.getBoundingClientRect()
      if (!r) return
      // On a phone the bottom tabs take the last ~80 px.
      const bottom = window.innerWidth < 768 ? 96 : 16
      setPlace({ top: r.bottom + 8, right: panelRight(r.right, window.innerWidth), maxHeight: Math.max(240, window.innerHeight - r.bottom - 8 - bottom) })
    }
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [open])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(true) }
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node
      if (panelRef.current?.contains(t) || buttonRef.current?.contains(t)) return
      close()
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('mousedown', onDown)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('mousedown', onDown)
    }
  }, [open, close])

  if (!signedIn) return null

  const now = new Date()
  const shown = items.slice(0, PANEL_MAX)
  const rows = new Map(shown.map((r) => [r.id, toRowItem(r, now)]))
  const groups = groupNotifications(shown, now).map((g) => ({ label: g.label, items: g.items.map((r) => rows.get(r.id)!) }))

  const drawnEmpty = drawn && status === 'ready' && items.length === 0

  const onOpen = (id: string) => {
    const row = rows.get(id)
    void markRead(id)
    close()
    if (!row) return
    if (ratingsOn && row.ratingFor) {
      void rating.open(row.ratingFor).then((shown) => { if (!shown) navigate(row.path) })
      return
    }
    navigate(row.path)
  }
  const onMarkAll = async () => {
    setFailed(false)
    if (!(await markAllRead())) setFailed(true)
  }

  return (
    <div className={`relative ${className}`}>
      <IconButton
        ref={buttonRef}
        label="Notificaciones"
        icon={<Bell />}
        hasNew={unread > 0}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => (open ? close() : setOpen(true))}
      />
      {rating.element}
      {/* In a portal: the public header's backdrop blur would otherwise make
          it the box a fixed panel is placed in, and the panel ran off the
          left edge on a phone (design review 2026-12-13). */}
      {open && createPortal(
        <div
          ref={panelRef}
          id={panelId}
          className="fixed z-[60] w-[min(400px,calc(100vw-32px))]"
          style={place ? { top: place.top, right: place.right } : { visibility: 'hidden' }}
        >
          <NotificationPanel
            groups={groups}
            status={status === 'error' ? 'error' : status === 'ready' ? 'ready' : 'loading'}
            onOpen={onOpen}
            onMarkAllRead={() => { void onMarkAll() }}
            className="flex !max-w-none flex-col"
            style={place ? { maxHeight: place.maxHeight } : undefined}
            bodyClassName="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-3 [mask-image:linear-gradient(to_bottom,black_calc(100%-16px),transparent)]"
            empty={drawn ? (
              <div data-notifs-empty="" className="flex flex-col items-center gap-2 px-4 pb-4 pt-4 text-center">
                <span aria-hidden="true" className="mb-1 flex size-16 items-center justify-center rounded-full bg-green-soft text-secondary">
                  <Bell className="size-7" strokeWidth={1.9} />
                </span>
                <p className="font-sans text-base font-medium text-ink">{NOTIFS_EMPTY_TITLE}</p>
                <p className="max-w-[320px] text-[15px] leading-5 text-ink-secondary [text-wrap:balance]">{NOTIFS_EMPTY_LINE}</p>
              </div>
            ) : undefined}
            footer={drawnEmpty ? undefined : (
              <>
                {failed && <p role="alert" className="px-3 pt-2 text-[15px] leading-5 text-error-strong">{MARK_ALL_ERROR}</p>}
                <div className="px-3 pt-1">
                  <Link
                    to={NOTIFICATIONS_PAGE_PATH}
                    onClick={() => close()}
                    className="flex min-h-11 items-center justify-center rounded font-sans text-[15px] font-medium text-secondary hover:underline hover:underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
                  >
                    Ver todas
                  </Link>
                </div>
              </>
            )}
          />
        </div>,
        document.body,
      )}
    </div>
  )
}
