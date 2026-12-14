// ASI-12 — Asistente's pages on oqupa.com for an asesor (board AITABS,
// asesor view): Mi asistente, Conversaciones (ASI-13) and Reportes. Links, not a radio group: each is
// its own address. ASI-15: an admin of an inmobiliaria also has Equipo (first)
// and Uso (last); a plain asesor never sees them (board w-ai-agentview).
import { useEffect, useRef } from 'react'
import { NavLink } from 'react-router-dom'
import { FOCUS_RING } from '@/app/components/ui/states'
import { useTeamAccess } from '@/app/features/asistenteTeam/teamAccess'
import { COPY as TEAM } from '@/app/features/asistenteTeam/teamWords'
import { COPY } from '../mineWords'

export const MINE_PATH = '/app/asistente'
export const TEAM_PATH = '/app/asistente/equipo'
export const USAGE_PATH = '/app/asistente/uso'
/** The topbar's title on both tabs (board AIHEAD: «Asistente» above the tabs). */
export const TABS_TITLE = 'Asistente'

const TABS = [
  { to: MINE_PATH, label: COPY.tabMine, end: true },
  // ASI-13: his chats; a chat's own address keeps the tab on.
  { to: '/app/asistente/conversaciones', label: 'Conversaciones', end: false },
  { to: '/app/asistente/reportes', label: COPY.tabReports, end: true },
]

export default function AsistenteTabs({ className = '', mine = true }: { className?: string; mine?: boolean }) {
  const access = useTeamAccess()
  const admin = access !== 'loading' && access !== null && access.admin
  // An admin who does not attend buyers has no asistente of her own: only Equipo and Uso.
  // UI review r2: on a phone the open tab (Uso, last) is scrolled into view.
  const navRef = useRef<HTMLElement>(null)
  useEffect(() => {
    const nav = navRef.current
    const open = nav?.querySelector<HTMLElement>('a[aria-current="page"]')
    if (nav && open && nav.scrollWidth > nav.clientWidth) nav.scrollLeft = Math.max(0, open.offsetLeft + open.offsetWidth + 12 - nav.clientWidth)
  }, [])
  const own = mine ? TABS : []
  const tabs = admin
    ? [{ to: TEAM_PATH, label: TEAM.tabTeam, end: false }, ...own, { to: USAGE_PATH, label: TEAM.tabUsage, end: true }]
    : TABS
  return (
    <nav ref={navRef} aria-label={COPY.tabsLabel} className={`-mx-1 max-w-[calc(100%+0.5rem)] flex overflow-x-auto px-1 py-0.5 ${className}`}>
      <ul className="mr-2 inline-flex shrink-0 rounded-full bg-surface-muted p-1">
        {tabs.map((t) => (
          <li key={t.to}>
            <NavLink
              to={t.to}
              end={t.end}
              className={({ isActive }) => `flex h-10 items-center whitespace-nowrap rounded-full px-3.5 sm:px-4 font-sans text-[15px] font-medium transition-colors ${FOCUS_RING} ${
                isActive ? 'bg-white text-ink shadow-[0_1px_3px_color-mix(in_srgb,var(--color-ink)_12%,transparent)]' : 'text-ink-secondary hover:text-ink'
              }`}
            >
              {t.label}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}
