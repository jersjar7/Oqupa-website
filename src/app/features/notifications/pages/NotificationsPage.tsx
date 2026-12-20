// DISC-19 — Todas las notificaciones (concept w-x-notifs), the website's
// /app/notificaciones: the newest 50 records, grouped by day as the app's list
// (Hoy, Esta semana, Anteriores), "Marcar todo como leído", and "Ajustes" while
// the notification-preferences switch is on. A row opens its screen
// (notificationPath) and is marked read; a type whose screen is not built yet
// opens this list, so the click only marks it read. Unlike the app, opening
// the page does not mark everything read: the dots stay until a row is opened
// or "Marcar todo como leído" is pressed (concept w-x-notifs).
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Bell, BellOff, Settings } from 'lucide-react'
import { useSetPageMeta } from '@/app/components/shell/pageMetaContext'
import { NotificationRow } from '@/app/components/ui/Notifications'
import EmptyState from '@/app/components/ui/EmptyState'
import { FOCUS_RING } from '@/app/components/ui/states'
import { useCapabilitySwitch } from '@/lib/capabilitySwitches'
import { NOTIFICATIONS_PAGE_PATH } from '@/lib/notificationPath'
import { useNotificationFeed } from '../useNotificationFeed'
import { groupNotifications, NOTIFS_EMPTY_LINE, NOTIFS_EMPTY_TITLE } from '../notificationWords'
import { useConceptAlign } from '@/lib/conceptAlign'
import { usePhonePro } from '@/app/components/shell/phonePro'
import { toRowItem } from '../notificationView'
import { useRatingsOn } from '@/app/features/ratings/ratingsSwitch'
import { useRatingWindow } from '@/app/features/ratings/RatingWindow'
import { MARK_ALL_ERROR } from '../components/NotificationBell'
import { NOTIFICATION_PREFS_SWITCH, NOTIFICATION_SETTINGS_PATH } from '../notificationPrefsSwitch'

const LINK = `inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded font-sans text-[15px] font-medium text-secondary hover:underline hover:underline-offset-2 ${FOCUS_RING}`

export default function NotificationsPage() {
  useSetPageMeta({ title: 'Notificaciones' })
  const { status, items, unread, markRead, markAllRead } = useNotificationFeed()
  const prefsOn = useCapabilitySwitch(NOTIFICATION_PREFS_SWITCH)
  // ALN-03: empty as drawn (w-notifs-empty) — a bell, the line on what will
  // arrive here, in a white card.
  const drawn = useConceptAlign()
  // VAR-60 (m-w-notifs): the drawn phone page.
  const pro = usePhonePro()
  const navigate = useNavigate()
  const [failed, setFailed] = useState(false)
  const ratingsOn = useRatingsOn()
  const rating = useRatingWindow()

  const now = new Date()
  const rows = new Map(items.map((r) => [r.id, toRowItem(r, now)]))
  const groups = groupNotifications(items, now)

  const onOpen = (id: string) => {
    void markRead(id)
    const row = rows.get(id)
    // RATE-03: the ask opens as the rating window; with none open, this list stays.
    if (ratingsOn && row?.ratingFor) { void rating.open(row.ratingFor); return }
    const path = row?.path
    if (path && path !== NOTIFICATIONS_PAGE_PATH) navigate(path)
  }
  const onMarkAll = async () => {
    setFailed(false)
    if (!(await markAllRead())) setFailed(true)
  }

  return (
    <div className="mx-auto w-full max-w-[760px] px-4 py-5 sm:px-6 sm:py-7">
      {rating.element}
      {pro && unread > 0 && status === 'ready' && (
        <div data-testid="unread-line" className="mb-3 flex items-center justify-between gap-3">
          <span className="text-[17px] text-ink-secondary">{unread === 1 ? '1 sin leer' : `${unread} sin leer`}</span>
          <button type="button" onClick={() => { void onMarkAll() }} className={`${LINK} text-[17px] font-bold`}>Marcar todo como leído</button>
        </div>
      )}
      {!pro && (unread > 0 || prefsOn) && (
        <div className="mb-3 flex flex-wrap items-center justify-end gap-x-6 gap-y-1">
          {unread > 0 && status === 'ready' && (
            <button type="button" onClick={() => { void onMarkAll() }} className={LINK}>Marcar todo como leído</button>
          )}
          {prefsOn && (
            <Link to={NOTIFICATION_SETTINGS_PATH} className={LINK}>
              <Settings className="size-[18px]" aria-hidden="true" />
              Ajustes
            </Link>
          )}
        </div>
      )}
      {failed && <p role="alert" className="mb-3 text-[15px] leading-5 text-error-strong">{MARK_ALL_ERROR}</p>}

      {status === 'ready' && items.length === 0 && pro ? (
        // W-L131 (m-w-notifs-empty): on a phone, no card — the bell, «Aún no tienes avisos», one small line.
        <EmptyState
          icon={<Bell className="h-[26px] w-[26px]" strokeWidth={2} />}
          title="Aún no tienes avisos"
          line="Cuando haya algo para ti, lo verás aquí."
          className="py-12"
        />
      ) : status === 'ready' && items.length === 0 && drawn ? (
        <div data-empty-card="" className="rounded-[18px] bg-white px-5 py-12 shadow-card inset-ring-1 inset-ring-border sm:py-14">
          <EmptyState
            icon={<Bell className="h-[26px] w-[26px]" strokeWidth={2} />}
            title={NOTIFS_EMPTY_TITLE}
            line={NOTIFS_EMPTY_LINE}
            className="mx-auto max-w-[440px] [&>p]:max-w-[340px]"
          />
        </div>
      ) : status === 'ready' && items.length === 0 ? (
        <EmptyState
          icon={<BellOff className="h-[26px] w-[26px]" strokeWidth={2} />}
          title="Sin notificaciones"
          line="Te avisaremos cuando haya actualizaciones importantes sobre tus propiedades."
          className="py-12"
        />
      ) : (
        <section aria-label="Notificaciones" className="rounded-[18px] bg-white px-2 py-3 shadow-card inset-ring-1 inset-ring-border sm:px-4 sm:py-4">
          {status === 'ready' ? (
            groups.map((g, gi) => (
              <div key={g.label} className={gi > 0 ? 'mt-4' : ''}>
                <h2 className="px-3 pb-1.5 font-sans text-[13px] font-medium uppercase tracking-[1px] text-ink-secondary">{g.label}</h2>
                <ul className={`flex flex-col ${pro ? '' : 'divide-y divide-border'}`}>
                  {g.items.map((r) => (
                    <li key={r.id} className="py-1">
                      <NotificationRow item={rows.get(r.id)!} onOpen={onOpen} phone={pro} />
                    </li>
                  ))}
                </ul>
              </div>
            ))
          ) : (
            <p className="px-3 py-4 text-[15px] leading-5 text-ink-secondary">
              {status === 'error' ? 'No pudimos cargar tus notificaciones.' : 'Cargando…'}
            </p>
          )}
        </section>
      )}
    </div>
  )
}
