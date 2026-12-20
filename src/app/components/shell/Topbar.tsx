import type { Capabilities } from './capabilities'
import { useViewAs } from './viewAsContext'
import ViewAsMenu from './ViewAsMenu'
import AccessListButton from './AccessListButton'
import NotificationBell from '@/app/features/notifications/components/NotificationBell'
import type { AccessArea } from '@/app/features/access/people'

type Props = {
  title: string
  subtitle?: string
  caps: Capabilities
  actions?: React.ReactNode
  /** Restricted pages pass their area to show "who can see this" by the title. */
  accessArea?: AccessArea
  /** COV-07: the phone shell is in force — a long greeting wraps at 24 px instead of ending in «…». */
  wrapTitle?: boolean
}

/**
 * Sticky page header for the authenticated /app area. Shows the decorative page title
 * (Roboto Serif in Pacific Green), optional subtitle, ViewAsMenu (admin only), and a
 * slot for page-specific actions (e.g. "Publicar" on listings).
 *
 * When an admin is in view-as mode, a warning ribbon appears at the top so they
 * can't forget they're debugging.
 */
export default function Topbar({ title, subtitle, caps, actions, accessArea, wrapTitle = false }: Props) {
  const { viewAs, setViewAs } = useViewAs()

  return (
    <header data-topbar className="sticky top-0 z-30 border-b border-border bg-cream/90 backdrop-blur-md print:hidden">
      {caps.isAdmin && viewAs !== 'self' && (
        <div
          role="status"
          aria-live="polite"
          className="bg-accent/40 text-ink text-xs px-6 py-1.5 flex flex-wrap items-center gap-2 justify-between"
        >
          <span>
            <strong>Modo debug:</strong>{' '}
            estás viendo la app como {viewAs === 'asRealtor' ? 'un Asesor' : 'un Dueño'}.
          </span>
          <button
            onClick={() => setViewAs('self')}
            className="underline font-medium hover:text-text-secondary shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8A6400]/50 rounded-sm"
          >
            Volver a mi vista
          </button>
        </div>
      )}
      <div className="flex items-center justify-between gap-4 px-4 py-4 sm:px-6">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 min-w-0">
            <h1 className={`font-serif font-normal leading-tight text-secondary ${wrapTitle ? 'text-[24px] break-words' : 'text-[28px] truncate'}`}>
              {title}
            </h1>
            {accessArea && <AccessListButton area={accessArea} />}
          </div>
          {subtitle && (
            <p className="text-sm text-text-secondary mt-0.5 truncate">{subtitle}</p>
          )}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <ViewAsMenu caps={caps} />
          {actions}
          {/* DISC-19: the bell on every signed-in page, as on the phone. */}
          <NotificationBell />
        </div>
      </div>
    </header>
  )
}
