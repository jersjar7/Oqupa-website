// ASI-12 — Asistente's pages on oqupa.com for an asesor (board AITABS,
// asesor view): Mi asistente, Conversaciones (ASI-13) and Reportes. Links, not a radio group: each is
// its own address.
import { NavLink } from 'react-router-dom'
import { FOCUS_RING } from '@/app/components/ui/states'
import { COPY } from '../mineWords'

export const MINE_PATH = '/app/asistente'
/** The topbar's title on both tabs (board AIHEAD: «Asistente» above the tabs). */
export const TABS_TITLE = 'Asistente'

const TABS = [
  { to: MINE_PATH, label: COPY.tabMine, end: true },
  // ASI-13: his chats; a chat's own address keeps the tab on.
  { to: '/app/asistente/conversaciones', label: 'Conversaciones', end: false },
  { to: '/app/asistente/reportes', label: COPY.tabReports, end: true },
]

export default function AsistenteTabs({ className = '' }: { className?: string }) {
  return (
    <nav aria-label={COPY.tabsLabel} className={className}>
      <ul className="inline-flex rounded-full bg-surface-muted p-1">
        {TABS.map((t) => (
          <li key={t.to}>
            <NavLink
              to={t.to}
              end={t.end}
              className={({ isActive }) => `flex h-10 items-center rounded-full px-4 font-sans text-[15px] font-medium transition-colors ${FOCUS_RING} ${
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
