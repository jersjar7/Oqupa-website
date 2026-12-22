// Batch 4 (L78 m-w-negocio) — her inmobiliaria's business pages as a list,
// for a phone: back to Tú, who she is, one row per page (a lock where her plan
// ended). The page around it: pages/NegocioMenuPage.tsx.
import { Link } from 'react-router-dom'
import { ChartNoAxesColumn, ChevronRight, Folder, House, Inbox, LayoutDashboard, Lock, Store, Users, type LucideIcon } from 'lucide-react'
import { usePhonePro } from '@/app/components/shell/phonePro'
import type { NavItem } from '@/app/components/shell/navItems'
import Avatar from '@/app/components/ui/Avatar'
import BackLink from '@/app/components/ui/BackLink'
import { FOCUS_RING } from '@/app/components/ui/states'

const PAGE = 'mx-auto w-full max-w-xl px-4 py-5 sm:px-6 sm:py-8'
/** m-w-negocio's own glyphs, on a phone with the drawn shell. */
const DRAWN_ICONS: Record<string, LucideIcon> = {
  resumen: LayoutDashboard, propiedades: House, grupos: Folder, analitica: ChartNoAxesColumn, equipoInm: Users, oportunidades: Inbox, tuPagina: Store,
}

export default function NegocioMenuList({ name, line, logoUrl, items }: { name: string; line: string; logoUrl?: string; items: Array<Pick<NavItem, 'id' | 'label' | 'to' | 'icon' | 'locked' | 'planLock'>> }) {
  const pro = usePhonePro()
  return (
    <div className={PAGE}>
      <BackLink to="/app/profile">Tú</BackLink>
      <div className="mt-4 flex items-center gap-3.5">
        <Avatar name={name} photoUrl={logoUrl} size={52} square className="!rounded-[12px]" />
        <div className="min-w-0">
          <h2 className="break-words font-serif text-[24px] font-normal leading-tight text-ink">{name}</h2>
          <p className="text-[15px] text-ink-secondary">{line}</p>
        </div>
      </div>
      <ul aria-label={name} className="mt-4 rounded-[20px] border border-border bg-white px-3.5 shadow-light">
        {items.map((it) => {
          const Icon = (pro && DRAWN_ICONS[it.id]) || it.icon
          return (
            <li key={it.id} className="border-b border-separator last:border-b-0">
              <Link
                to={it.to}
                aria-label={it.planLock ? `${it.label} (con Oqupa Negocio)` : it.locked ? `${it.label} (en pausa)` : undefined}
                className={`-mx-1.5 flex min-h-[54px] items-center gap-3.5 rounded-[12px] px-1.5 font-sans text-[17px] text-ink hover:bg-surface-muted ${FOCUS_RING}`}
              >
                <Icon aria-hidden="true" className="h-[22px] w-[22px] shrink-0 text-ink" strokeWidth={1.75} />
                <span className="min-w-0 flex-1 truncate">{it.label}</span>
                {it.locked
                  ? <Lock aria-hidden="true" className="h-[18px] w-[18px] shrink-0 text-ink-secondary" />
                  : <ChevronRight aria-hidden="true" className="h-5 w-5 shrink-0 text-ink-secondary" />}
              </Link>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

