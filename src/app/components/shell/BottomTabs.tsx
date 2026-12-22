import { Link, useLocation } from 'react-router-dom'
import { Building2, Heart, Map as MapIcon, Plus, User, type LucideIcon } from 'lucide-react'
import { setReturnUrl } from '@/lib/utils'
import type { Capabilities } from './capabilities'
import { getMobileNavItems } from './navItems'
import BetaMark from '@/app/components/ui/BetaMark'
import { usePublishDoor } from '@/app/features/publicar/publishDoor'
import { useCapabilitySwitch } from '@/lib/capabilitySwitches'
import { MAP_FIRST_SWITCH } from '@/app/features/mapFirst/mapFirst'
import { usePhoneAccount } from '@/app/features/phoneAccount/phoneAccount'

/**
 * Mobile-only bottom tab bar. Shows a curated top-5 (getMobileNavItems
 * picks role-aware priorities so admin's "Aplicaciones" and realtor's
 * "Oportunidades" always fit on dual-role). Sidebar takes over at >=768px.
 */
export default function BottomTabs({ caps }: { caps: Capabilities }) {
  const location = useLocation()
  const items = getMobileNavItems(caps)
  const isActive = (to: string) =>
    to === '/app' ? location.pathname === '/app' : location.pathname === to || location.pathname.startsWith(`${to}/`)

  return (
    <nav
      aria-label="Navegación móvil"
      data-consent-avoid
      className="md:hidden fixed bottom-0 inset-x-0 border-t border-border bg-white grid z-40 print:hidden"
      // One line per label: a long one ("Mis propiedades") takes the room it needs, the rest share what is left.
      // The tabs sit above the iPhone's home line; the bar's white runs under it.
      style={{ gridTemplateColumns: `repeat(${items.length}, minmax(min-content, 1fr))`, paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
    >
      {items.map((item) => {
        const active = isActive(item.section ?? item.to)
        const Icon = item.icon
        return (
          <Link
            key={item.id}
            to={item.to}
            aria-current={active ? 'page' : undefined}
            aria-label={item.beta ? `${item.label} (beta)` : undefined}
            className={`flex flex-col items-center justify-center whitespace-nowrap px-0.5 py-2 text-[10px] ${
              active ? 'text-secondary font-medium' : 'text-text-secondary'
            }`}
          >
            <Icon className="h-5 w-5 mb-1" />
            {item.beta
              ? <span className="whitespace-nowrap">{item.label}<BetaMark size="sm" /></span>
              : item.label}
          </Link>
        )
      })}
    </nav>
  )
}

// ---------------------------------------------------------------------------
// VAR-01 — the same bar on the public website at phone width (concept m-w-home):
// the app's own five tabs, so someone who later installs the app finds
// everything in the same place. Publicar is the raised orange circle; the last
// tab reads "Tú" signed in or not, as in the app. Behind the phoneShell switch
// (Layout decides), and never at 768 px and up.

type PublicTab = {
  id: 'mapa' | 'inmobiliarias' | 'publicar' | 'guardados' | 'tu'
  label: string
  icon: LucideIcon
  to: string
  /** Paths that light this tab. */
  match: (path: string) => boolean
}

/** Where the directory of agencies will live (DISC-31 / VAR-16, concept url oqupa.com/inmobiliarias). */
export const INMOBILIARIAS_PATH = '/inmobiliarias'

/** `tuMenu` (VAR-04, switch phoneAccount): the last tab always opens the Tú page, /tu, signed in or not. */
export function publicTabs(signedIn: boolean, mapIsHome = false, tuMenu = false): PublicTab[] {
  return [
    { id: 'mapa', label: 'Mapa', icon: MapIcon, to: '/explorar', match: (p) => p === '/explorar' || (mapIsHome && p === '/') },
    { id: 'inmobiliarias', label: 'Inmobiliarias', icon: Building2, to: INMOBILIARIAS_PATH, match: (p) => p.startsWith(INMOBILIARIAS_PATH) },
    // As the header's PUBLICAR: a visitor signs in first, with the wizard as the way back.
    { id: 'publicar', label: 'Publicar', icon: Plus, to: signedIn ? '/app/listings/new' : '/app/login', match: () => false },
    { id: 'guardados', label: 'Guardados', icon: Heart, to: '/guardados', match: (p) => p === '/guardados' },
    tuMenu
      ? { id: 'tu', label: 'Tú', icon: User, to: '/tu', match: (p) => p === '/tu' }
      : { id: 'tu', label: 'Tú', icon: User, to: signedIn ? '/app' : '/app/login', match: () => false },
  ]
}

/** The bar itself; `PublicTabBar` gives it the signed-in state. */
export function PublicBottomTabs({ signedIn, tuActive = false }: { signedIn: boolean; /** VAR-60: the dashboard's pages light Tú. */ tuActive?: boolean }) {
  const { pathname } = useLocation()
  const mapIsHome = useCapabilitySwitch(MAP_FIRST_SWITCH)
  const tabs = publicTabs(signedIn, mapIsHome, usePhoneAccount())
  // GAP-03: the publishing gate for a visitor, «Tienes un borrador» for a draft.
  const door = usePublishDoor()
  return (
    <nav
      aria-label="Navegación móvil"
      data-consent-avoid
      data-phone-tabbar=""
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-white md:hidden print:hidden"
      // The tabs sit above the iPhone's home line; the bar's white runs under it.
      style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
    >
      <ul className="grid h-[62px] grid-cols-5 px-1">
        {tabs.map((tab) => {
          const Icon = tab.icon
          const active = tab.match(pathname) || (tuActive && tab.id === 'tu')
          if (tab.id === 'publicar') {
            return (
              <li key={tab.id} className="flex justify-center">
                <Link
                  to={tab.to}
                  onClick={(e) => { if (!door(e, signedIn)) setReturnUrl('/app/listings/new') }}
                  className="group flex min-w-tap flex-col items-center gap-[3px] pt-1 font-sans text-[11px] font-medium leading-none text-ink outline-none"
                >
                  <span className="-mt-4 flex size-[46px] items-center justify-center rounded-full bg-primary text-white shadow-[0_6px_14px_rgba(244,120,67,0.4),0_0_0_4px_#fff] group-focus-visible:ring-2 group-focus-visible:ring-secondary group-focus-visible:ring-offset-4">
                    <Icon aria-hidden="true" className="h-[26px] w-[26px]" strokeWidth={2.4} />
                  </span>
                  {tab.label}
                </Link>
              </li>
            )
          }
          return (
            <li key={tab.id} className="flex justify-center">
              <Link
                to={tab.to}
                aria-current={active ? 'page' : undefined}
                className={`group flex w-full flex-col items-center gap-[3px] whitespace-nowrap pt-1 font-sans text-[11px] font-medium leading-none outline-none ${
                  active ? 'text-secondary' : 'text-ink-secondary'
                }`}
              >
                <span className={`flex h-[30px] w-[52px] items-center justify-center rounded-[15px] group-focus-visible:ring-2 group-focus-visible:ring-secondary ${active ? 'bg-green-soft' : ''}`}>
                  <Icon aria-hidden="true" className="h-[21px] w-[21px]" strokeWidth={active ? 2.1 : 1.75} fill={active && tab.id === 'guardados' ? 'currentColor' : 'none'} />
                </span>
                {tab.label}
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
