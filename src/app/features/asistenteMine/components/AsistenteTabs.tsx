// ASI-12 — Asistente's two pages on oqupa.com for an asesor (board AITABS,
// asesor view): Mi asistente and Reportes. Links, not a radio group: each is
// its own address.
import { NavLink } from 'react-router-dom'
import { FOCUS_RING } from '@/app/components/ui/states'
import { COPY } from '../mineWords'

export const MINE_PATH = '/app/asistente'
/** The topbar's title on both tabs (board AIHEAD: «Asistente» above the tabs). */
export const TABS_TITLE = 'Asistente'

const TABS = [
  { to: MINE_PATH, label: COPY.tabMine },
  { to: '/app/asistente/reportes', label: COPY.tabReports },
]

export default function AsistenteTabs({ className = '' }: { className?: string }) {
  return (
    <nav aria-label={COPY.tabsLabel} className={className}>
      <ul className="inline-flex rounded-full bg-surface-muted p-1">
        {TABS.map((t) => (
          <li key={t.to}>
            <NavLink
              to={t.to}
              end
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
