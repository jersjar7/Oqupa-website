// STU-WEB-PROJ — /app/estudio/proyectos (Mis proyectos) and /app/estudio/proyectos/:projectId (the video page). Behind the
// switches `estudioIA` and `estudioAutoVideo` (off on production); off, the address leads to /app like any switched-off page.
import { Suspense, lazy, type ReactNode } from 'react'
import { Navigate, useParams } from 'react-router-dom'
import { PageSkeleton } from '@/app/components/ui/EmptyState'
import { useProjectsAccess, type ProjectsAccess } from './useProjectsAccess'

const ProyectosPage = lazy(() => import('./pages/ProyectosPage'))
const VideoPage = lazy(() => import('./pages/VideoPage'))

const Waiting = () => <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 lg:px-8"><PageSkeleton rows={3} /></div>

function Gate({ page }: { page: (a: Extract<ProjectsAccess, { status: 'on' }>) => ReactNode }) {
  const a = useProjectsAccess()
  if (a.status === 'loading') return <Waiting />
  if (a.status === 'off') return <Navigate to="/app" replace />
  return <Suspense fallback={<Waiting />}>{page(a)}</Suspense>
}

export const EstudioProyectos = () => <Gate page={(a) => <ProyectosPage key={a.accountKey} uid={a.uid} accountKey={a.accountKey} />} />

export function EstudioProyecto() {
  const { projectId = '' } = useParams()
  return <Gate page={(a) => <VideoPage key={`${a.accountKey}:${projectId}`} uid={a.uid} accountKey={a.accountKey} companyName={a.companyName} projectId={projectId} />} />
}
