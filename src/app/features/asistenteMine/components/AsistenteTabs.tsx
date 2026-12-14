// ASI-12 — Asistente's pages on oqupa.com for an asesor (board AITABS,
// asesor view): Mi asistente, Conversaciones (ASI-13) and Reportes. Links, not a radio group: each is
// its own address. ASI-15: an admin of an inmobiliaria also has Equipo (first)
// and Uso; a plain asesor never sees them (board w-ai-agentview). IA-12: and
// Canales, last (WhatsApp Business across the team).
import { useEffect, useRef } from 'react'
import { NavLink } from 'react-router-dom'
import { FOCUS_RING } from '@/app/components/ui/states'
import { useTeamAccess } from '@/app/features/asistenteTeam/teamAccess'
import { COPY as TEAM } from '@/app/features/asistenteTeam/teamWords'
import { CANALES_PATH, CH } from '@/app/features/asistenteTeam/canalesWords'
import { COPY } from '../mineWords'

export const MINE_PATH = '/app/asistente'
export const TEAM_PATH = '/app/asistente/equipo'
export const USAGE_PATH = '/app/asistente/uso'
/** The topbar's title on both tabs (board AIHEAD: «Asistente» above the tabs). */
export const TABS_TITLE = 'Asistente'

/**
 * The row's scrollLeft that brings the open tab wholly into view with `margin`
 * to spare, from on-screen boxes (IA-12 fix: offsetLeft is measured from the
 * nearest positioned ancestor, not the row, so the old sum left «Uso» 2 px cut
 * at 500 px). Unchanged when the tab is already inside.
 */
export function tabScrollLeft(nav: { left: number; right: number; scrollLeft: number }, tab: { left: number; right: number }, margin: number): number {
  const over = tab.right + margin - nav.right
  if (over > 0) return nav.scrollLeft + over
  const under = tab.left - margin - nav.left
  if (under < 0) return Math.max(0, nav.scrollLeft + under)
  return nav.scrollLeft
}

const TABS = [
  { to: MINE_PATH, label: COPY.tabMine, end: true },
  // ASI-13: his chats; a chat's own address keeps the tab on.
  { to: '/app/asistente/conversaciones', label: 'Conversaciones', end: false },
  { to: '/app/asistente/reportes', label: COPY.tabReports, end: true },
]

export default function AsistenteTabs({ className = '', mine = true }: { className?: string; mine?: boolean }) {
  const access = useTeamAccess()
  const admin = access !== 'loading' && access !== null && access.admin
  // An admin who does not attend buyers has no asistente of her own: only Equipo, Uso and Canales.
  // UI review r2: on a phone the open tab (Uso, last) is scrolled into view.
  const navRef = useRef<HTMLElement>(null)
  useEffect(() => {
    const align = () => {
      const nav = navRef.current
      const open = nav?.querySelector<HTMLElement>('a[aria-current="page"]')
      if (!nav || !open || nav.scrollWidth <= nav.clientWidth) return
      const n = nav.getBoundingClientRect()
      const t = open.getBoundingClientRect()
      // UI r2: when a tab follows, leave a piece of it showing so she can tell there is more.
      const more = !!open.closest('li')?.nextElementSibling
      nav.scrollLeft = tabScrollLeft({ left: n.left, right: n.right, scrollLeft: nav.scrollLeft }, { left: t.left, right: t.right }, more ? 44 : 12)
    }
    align()
    // IA-12 fix: the tabs widen when Gotham arrives; measured before that, the open tab ended a few px outside.
    let live = true
    void document.fonts?.ready.then(() => { if (live) align() })
    return () => { live = false }
  }, [admin])
  const own = mine ? TABS : []
  const tabs = admin
    ? [{ to: TEAM_PATH, label: TEAM.tabTeam, end: false }, ...own, { to: USAGE_PATH, label: TEAM.tabUsage, end: true }, { to: CANALES_PATH, label: CH.tab, end: false }]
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
