// STU-WEB-REQ — the Estudio IA video screens behind the switches `estudioIA` and `estudioAutoVideo` (off on production). Off, or while
// they are read, the address leads to /app like any switched-off page. The routes (App.tsx):
//   /app/estudio                                   Crear (and ?propiedad=<listingId>, from a property)
//   /app/estudio/video/:requestId                  Revisamos tus fotos
//   /app/estudio/video/:requestId/opciones         Revisa tu video
//   /app/estudio/creando/:projectId/:jobId         Creando tu video (?pedido=<requestId> to come back to the options after a cancel)
import { Suspense, lazy, type ReactElement } from 'react'
import { Navigate } from 'react-router-dom'
import { PageSkeleton } from '@/app/components/ui/EmptyState'
import { useStudioVideoAccess, type VideoAccess } from './request/videoAccess'

const CrearPage = lazy(() => import('./request/CrearPage'))
const FotosPage = lazy(() => import('./request/FotosPage'))
const OpcionesPage = lazy(() => import('./request/OpcionesPage'))
const ProgresoPage = lazy(() => import('./request/ProgresoPage'))

const Waiting = () => <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 lg:px-8"><PageSkeleton rows={3} /></div>

function Gate({ page }: { page: (a: Extract<VideoAccess, { status: 'on' }>) => ReactElement }) {
  const a = useStudioVideoAccess()
  if (a.status === 'loading') return <Waiting />
  if (a.status !== 'on') return <Navigate to="/app" replace />
  return <Suspense fallback={<Waiting />}>{page(a)}</Suspense>
}

export const EstudioCrear = () => <Gate page={(a) => <CrearPage key={a.accountKey} access={a} />} />
export const EstudioFotos = () => <Gate page={(a) => <FotosPage key={a.accountKey} access={a} />} />
export const EstudioOpciones = () => <Gate page={(a) => <OpcionesPage key={a.accountKey} access={a} />} />
export const EstudioProgreso = () => <Gate page={(a) => <ProgresoPage key={a.accountKey} access={a} />} />
