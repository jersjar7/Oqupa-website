// NEG-20 — /app and /app/listings for an inmobiliaria's member: the business
// Resumen and Propiedades in place of Mi panel and Mis propiedades (the plan:
// "extends today's Dashboard and ListingsPage"). Everyone else, and everyone
// while the switches are off (production), gets exactly the page they had.
import type { ReactNode } from 'react'
import { PageSkeleton } from '@/app/components/ui/EmptyState'
import DashboardPage from '@/app/features/dashboard/pages/DashboardPage'
import ListingsPage from '@/app/features/listings/pages/ListingsPage'
import { useNegocioPages } from './negocioSwitches'
import ResumenPage from './pages/ResumenPage'
import PropiedadesPage from './pages/PropiedadesPage'

const Waiting = () => <div className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 lg:px-8"><PageSkeleton rows={3} /></div>

function Pick({ negocio, before }: { negocio: (n: Extract<ReturnType<typeof useNegocioPages>, { status: 'on' }>) => ReactNode | null; before: ReactNode }) {
  const n = useNegocioPages()
  if (n.status === 'loading') return <Waiting />
  if (n.status === 'off') return <>{before}</>
  return <>{negocio(n) ?? before}</>
}

/** /app: the Resumen for an admin (while team numbers are on), else Mi panel. */
export function NegocioHome() {
  return <Pick before={<DashboardPage />} negocio={(n) => (n.resumen ? <ResumenPage inmId={n.inmId} inmName={n.inmName} /> : null)} />
}

/** /app/listings: Propiedades for a member, else Mis propiedades. */
export function NegocioListings() {
  return <Pick before={<ListingsPage />} negocio={(n) => <PropiedadesPage inmId={n.inmId} inmName={n.inmName} role={n.role} />} />
}
