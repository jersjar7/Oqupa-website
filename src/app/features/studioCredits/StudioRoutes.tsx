// STU-L2 — /app/estudio/comprar and /app/estudio/movimientos. Behind the switches `estudioIA` and `estudioCredits`
// (off on production); off, or for an asesor who is not an admin, the address leads to /app like any switched-off page.
// «Tu saldo» (/app/estudio/saldo) belongs to item STU-V and is not built here; the back links point at it.
import { Suspense, lazy, type ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import { PageSkeleton } from '@/app/components/ui/EmptyState'
import { useStudioCreditsAccess } from './studioCreditsAccess'

const ComprarPage = lazy(() => import('./pages/ComprarPage'))
const MovimientosPage = lazy(() => import('./pages/MovimientosPage'))

const Waiting = () => <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 lg:px-8"><PageSkeleton rows={3} /></div>

function Gate({ page }: { page: (accountKey: string) => ReactNode }) {
  const a = useStudioCreditsAccess()
  if (a.status === 'loading') return <Waiting />
  if (a.status !== 'on') return <Navigate to="/app" replace />
  return <Suspense fallback={<Waiting />}>{page(a.accountKey)}</Suspense>
}

export const EstudioComprar = () => <Gate page={(k) => <ComprarPage key={k} accountKey={k} />} />
export const EstudioMovimientos = () => <Gate page={(k) => <MovimientosPage key={k} accountKey={k} />} />
