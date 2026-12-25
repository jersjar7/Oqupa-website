// STU-UX-NAV — where each Estudio address sends her, so she is never lost or stuck (staging 2026-12-24, Jerson: "I couldn't come back
// to same screen where we started the generation of this job"). Pure: no network, no React.
//   - One progress screen per job: «Creando tu video» (/app/estudio/creando/:projectId/:jobId). The project page of a first video being
//     made opens it; so do «Revisamos tus fotos» and «Revisa tu video» once GENERAR started the job.
//   - A draft project (no GENERAR yet) opens its request where it stopped: the photo check, or «Revisa tu video».
import type { VideoRequest } from './studioVideoApi'
import type { ProjectDetail } from './projects/projectsApi'

export const progressPath = (projectId: string, jobId: string, requestId: string | null): string =>
  `/app/estudio/creando/${encodeURIComponent(projectId)}/${encodeURIComponent(jobId)}${requestId ? `?pedido=${encodeURIComponent(requestId)}` : ''}`
const fotosPath = (requestId: string) => `/app/estudio/video/${encodeURIComponent(requestId)}`
const videoPath = (projectId: string) => `/app/estudio/proyectos/${encodeURIComponent(projectId)}`

/** Where a request stands: its video (being made or delivered), «Revisa tu video» once she reached it, else the photo check. */
export function requestResumePath(r: VideoRequest): string {
  if (r.job?.state === 'working') return progressPath(r.job.projectId, r.job.jobId, r.requestId)
  if (r.job?.state === 'ready') return videoPath(r.job.projectId)
  const a = r.analysis
  const reachedOptions = r.state === 'ready' && !!a && (
    (a.outcome === 'weak' && (r.choice === 'improve_ai' || r.choice === 'continue')) || (a.outcome === 'proceed' && r.quoteId !== null)
  )
  return reachedOptions ? `${fotosPath(r.requestId)}/opciones` : fotosPath(r.requestId)
}

/** Where the project page sends her instead of drawing itself; null = its own page (a video, a failure, a cancel). */
export function projectRedirect(p: ProjectDetail): string | null {
  const req = p.request
  if (!req) return null
  const delivered = p.versions.some((v) => v.versionId === p.currentVersionId)
  if (!delivered && p.status === 'running' && req.jobId && req.jobState === 'working') return progressPath(p.projectId, req.jobId, req.requestId)
  if (p.status === 'draft' && req.requestId) return fotosPath(req.requestId)
  return null
}

/** The browser tab's name for an Estudio page. */
export const estudioTitle = (page: string): string => `${page} · Estudio IA - Oqupa`
