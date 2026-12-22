import { Link, useLocation } from 'react-router-dom'
import { Building2, ChevronRight, LifeBuoy, Lock, LogOut } from 'lucide-react'
import logo from '@/assets/images/Oqupa_FullLogo_multicolor.webp'
import type { Capabilities } from './capabilities'
import { getNavGroups } from './navItems'
import BetaMark from '@/app/components/ui/BetaMark'
import AccountHeader from '@/app/components/ui/AccountHeader'
import type { AccountHeaderInfo } from '@/app/features/account/accountContext'
import { JOIN_PATH, W } from '@/app/features/negocioFree/negocioFreeWords'

type Props = {
  caps: Capabilities
  userName: string
  roleLabel: string
  onLogout: () => void
  /** NEG-13: the inmobiliaria (or the independent asesor) and the role. Not a button (ADR-086). */
  header?: AccountHeaderInfo | null
}

/**
 * Persistent left sidebar for the authenticated /app area. Role-aware:
 * dual-role users see grouped sections, single-role users see a flat list.
 * Hidden on mobile (<768px) — BottomTabs takes over there.
 */
export default function Sidebar({ caps, userName, roleLabel, onLogout, header }: Props) {
  const location = useLocation()
  const groups = getNavGroups(caps)

  // Active-path match: exact for /app, prefix for nested (e.g. /app/listings/123)
  const isActive = (to: string) =>
    to === '/app' ? location.pathname === '/app' : location.pathname === to || location.pathname.startsWith(`${to}/`)

  const initials = userName.split(' ').map((n) => n[0]).slice(0, 2).join('').toUpperCase()

  return (
    <aside
      aria-label="Navegación principal"
      className="hidden md:flex w-[220px] shrink-0 flex-col border-r border-border bg-white print:!hidden"
    >
      <div className="px-5 py-4 border-b border-border">
        <Link to="/" className="inline-flex items-center">
          <img src={logo} alt="Oqupa" className="h-10" />
        </Link>
      </div>

      {header && (
        <div className="px-3 pt-4">
          <AccountHeader name={header.name} role={header.role} logoUrl={header.logoUrl} personal={header.personal} />
        </div>
      )}

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-4">
        {groups.map((g, gi) => (
          <div key={gi}>
            {g.label && (
              <p className="px-3 pb-1.5 text-[10px] font-bold uppercase tracking-[1.2px] text-text-secondary">
                {g.label}
              </p>
            )}
            <div className="space-y-1">
              {g.items.map((item) => {
                const Icon = item.icon
                // PRO-14: a page the plan adds, greyed with its lock and not a link (w-resumen-indep).
                if (item.inert) {
                  return (
                    <div
                      key={item.id}
                      role="link"
                      aria-disabled="true"
                      aria-label={W.lockedLabel(item.label)}
                      className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-ink-tertiary"
                    >
                      <Icon aria-hidden="true" className="h-4 w-4 text-ink-tertiary" />
                      <span className="flex-1 min-w-0 truncate">{item.label}</span>
                      <Lock aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-ink-tertiary" />
                    </div>
                  )
                }
                const active = isActive(item.section ?? item.to)
                return (
                  <Link
                    key={item.id}
                    to={item.to}
                    aria-current={active ? 'page' : undefined}
                    aria-label={item.planLock ? W.lockedLabel(item.label) : item.locked ? `${item.label} (en pausa)` : item.beta ? `${item.label} (beta)` : undefined}
                    className={[
                      'w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-colors',
                      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary/40',
                      active
                        ? 'bg-background-secondary text-secondary font-medium'
                        : item.planLock ? 'text-ink-tertiary hover:bg-background-secondary/60' : 'text-text-primary hover:bg-background-secondary/60',
                    ].join(' ')}
                  >
                    <Icon className={`h-4 w-4 ${active ? 'text-secondary' : item.planLock ? 'text-ink-tertiary' : 'text-text-secondary'}`} />
                    <span className="flex flex-1 min-w-0 items-baseline"><span className="truncate">{item.label}</span>{item.beta && <BetaMark />}</span>
                    {item.locked
                      ? <Lock aria-hidden="true" className={`h-3.5 w-3.5 shrink-0 ${item.planLock && !active ? 'text-ink-tertiary' : 'text-ink-secondary'}`} />
                      : active && <ChevronRight className="h-3 w-3 text-secondary" />}
                  </Link>
                )
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="border-t border-border p-3">
        {/* PRO-14 (F45): an independent asesor asks to join an inmobiliaria — the RUC search where «Pedir entrar» lives. */}
        {caps.indepNegocio?.join && !caps.isMember && (
          <Link
            to={JOIN_PATH}
            className="mb-1 flex min-h-11 items-center gap-3 rounded-lg px-2 text-sm text-text-primary hover:bg-background-secondary"
          >
            <Building2 className="h-4 w-4 text-text-secondary" aria-hidden="true" />
            {W.join}
          </Link>
        )}
        {/* Help, as the app's SOPORTE (ADR-046 #16). */}
        <Link
          to="/app/ayuda"
          className="mb-1 flex min-h-11 items-center gap-3 rounded-lg px-2 text-sm text-text-secondary hover:bg-background-secondary hover:text-text-primary"
        >
          <LifeBuoy className="h-4 w-4" aria-hidden="true" />
          Ayuda
        </Link>
        <div className="flex items-center gap-3 rounded-lg px-2 py-2">
          <div className="h-8 w-8 rounded-full bg-secondary text-white grid place-items-center text-xs font-bold uppercase">
            {initials || '·'}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-xs font-medium truncate">{userName}</p>
            <p className="text-[11px] text-text-secondary truncate">{roleLabel}</p>
          </div>
          <button
            onClick={onLogout}
            className="grid h-11 w-11 place-items-center rounded-md hover:bg-background-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary/40"
            aria-label="Cerrar sesión"
          >
            <LogOut className="h-4 w-4 text-text-secondary" />
          </button>
        </div>
      </div>
    </aside>
  )
}
