// STU-WEB-PROJ — /app/estudio/proyectos (Mis proyectos) and /app/estudio/proyectos/:projectId (the video page). Behind the
// switches `estudioIA` and `estudioAutoVideo` (off on production); off, the address leads to /app like any switched-off page.
import { Suspense, lazy, type ReactElement, type ReactNode } from 'react'
import { Navigate, useParams } from 'react-router-dom'
import { useProjectsAccess, type ProjectsAccess } from './useProjectsAccess'
import { ProyectosSkeleton, VideoSkeleton } from '../skeletons'
import { useEstudioTitle } from '../useEstudioTitle'

const ProyectosPage = lazy(() => import('./pages/ProyectosPage'))
const VideoPage = lazy(() => import('./pages/VideoPage'))

// STU-UX-NAV: the page's own skeleton at every waiting stage, and the page's name in the browser tab.
function Gate({ page, waiting, title }: { page: (a: Extract<ProjectsAccess, { status: 'on' }>) => ReactNode; waiting: ReactElement; title: string }) {
  useEstudioTitle(title)
  const a = useProjectsAccess()
  if (a.status === 'loading') return waiting
  if (a.status === 'off') return <Navigate to="/app" replace />
  return <Suspense fallback={waiting}>{page(a)}</Suspense>
}

export const EstudioProyectos = () => <Gate title="Mis proyectos" waiting={<ProyectosSkeleton />} page={(a) => <ProyectosPage key={a.accountKey} uid={a.uid} accountKey={a.accountKey} />} />

export function EstudioProyecto() {
  const { projectId = '' } = useParams()
  return <Gate title="Tu video" waiting={<VideoSkeleton />} page={(a) => <VideoPage key={`${a.accountKey}:${projectId}`} uid={a.uid} accountKey={a.accountKey} companyName={a.companyName} projectId={projectId} />} />
}
