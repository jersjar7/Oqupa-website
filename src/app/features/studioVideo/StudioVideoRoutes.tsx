// STU-WEB-REQ — the Estudio IA video screens behind the switches `estudioIA` and `estudioAutoVideo` (off on production). Off, or while
// they are read, the address leads to /app like any switched-off page. The routes (App.tsx):
//   /app/estudio                                   Crear (and ?propiedad=<listingId>, from a property)
//   /app/estudio/video/:requestId                  Revisamos tus fotos
//   /app/estudio/video/:requestId/opciones         Revisa tu video
//   /app/estudio/creando/:projectId/:jobId         Creando tu video (?pedido=<requestId> to come back to the options after a cancel)
import { Suspense, lazy, type ReactElement } from 'react'
import { Navigate } from 'react-router-dom'
import { useStudioVideoAccess, type VideoAccess } from './request/videoAccess'
import { CrearSkeleton, FotosSkeleton, OpcionesSkeleton, ProgresoSkeleton } from './skeletons'
import { useEstudioTitle } from './useEstudioTitle'

const CrearPage = lazy(() => import('./request/CrearPage'))
const FotosPage = lazy(() => import('./request/FotosPage'))
const OpcionesPage = lazy(() => import('./request/OpcionesPage'))
const ProgresoPage = lazy(() => import('./request/ProgresoPage'))

// STU-UX-NAV: every waiting stage (switches, the page's code, then the page's own data) shows the page's own skeleton, and the
// route names the page in the browser tab.
function Gate({ page, waiting, title }: { page: (a: Extract<VideoAccess, { status: 'on' }>) => ReactElement; waiting: ReactElement; title: string }) {
  useEstudioTitle(title)
  const a = useStudioVideoAccess()
  if (a.status === 'loading') return waiting
  if (a.status !== 'on') return <Navigate to="/app" replace />
  return <Suspense fallback={waiting}>{page(a)}</Suspense>
}

export const EstudioCrear = () => <Gate title="Crear" waiting={<CrearSkeleton />} page={(a) => <CrearPage key={a.accountKey} access={a} />} />
export const EstudioFotos = () => <Gate title="Revisamos tus fotos" waiting={<FotosSkeleton />} page={(a) => <FotosPage key={a.accountKey} access={a} />} />
export const EstudioOpciones = () => <Gate title="Revisa tu video" waiting={<OpcionesSkeleton />} page={(a) => <OpcionesPage key={a.accountKey} access={a} />} />
export const EstudioProgreso = () => <Gate title="Creando tu video" waiting={<ProgresoSkeleton />} page={(a) => <ProgresoPage key={a.accountKey} access={a} />} />
