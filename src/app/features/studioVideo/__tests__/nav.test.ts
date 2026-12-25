// STU-UX-NAV — where each Estudio address sends her, so she is never lost or stuck: one progress screen per job, a request that
// already has a job opens it, a draft opens its request where it stopped.
import { describe, expect, it } from 'vitest'
import { estudioTitle, progressPath, projectRedirect, requestResumePath } from '../nav'
import type { VideoRequest } from '../studioVideoApi'
import type { ProjectDetail } from '../projects/projectsApi'

const OPTS = { profilePhoto: false, agencyLogo: false, aiLabelWholeVideo: false, voiceOver: false, showPhone: false }
const req = (o: Partial<VideoRequest> = {}): VideoRequest => ({
  requestId: 'vr_1', projectId: 'p1', listingId: 'L1', state: 'ready', options: OPTS, userLine: '', notifyBy: ['app'], photoCount: 5, photoKeys: [],
  aiPhotos: null, analysis: { outcome: 'proceed', usable: 5, correctable: 0, photos: [], weakPhotos: [], choices: [] }, choice: null, quoteId: null,
  refusal: null, revisionsLeft: 2, job: null, ...o,
})
const project = (o: Partial<ProjectDetail> = {}): ProjectDetail => ({
  projectId: 'p1', title: 'Video de la propiedad', kind: 'video', status: 'running', via: 'oqupa_ia', listingId: 'L1', favorite: false, currentVersionId: null,
  createdAtMs: 1, updatedAtMs: 1, versions: [], video: null, request: null, ...o,
})

describe('the request screens', () => {
  it('a request whose video is being made opens its progress screen (with the way back to its options)', () => {
    const r = req({ job: { projectId: 'p1', jobId: 'job_1', state: 'working' } })
    expect(requestResumePath(r)).toBe('/app/estudio/creando/p1/job_1?pedido=vr_1')
  })
  it('a request whose video is delivered opens the video page', () => {
    expect(requestResumePath(req({ job: { projectId: 'p1', jobId: 'job_1', state: 'ready' } }))).toBe('/app/estudio/proyectos/p1')
  })
  it('the photo choice made, or the options already priced: «Revisa tu video»', () => {
    expect(requestResumePath(req({ quoteId: 'q1' }))).toBe('/app/estudio/video/vr_1/opciones')
    const weak = { outcome: 'weak' as const, usable: 3, correctable: 2, photos: [], weakPhotos: [], choices: [] }
    expect(requestResumePath(req({ analysis: weak, choice: 'continue' }))).toBe('/app/estudio/video/vr_1/opciones')
    expect(requestResumePath(req({ analysis: weak, choice: 'improve_ai' }))).toBe('/app/estudio/video/vr_1/opciones')
  })
  it('otherwise the photo check (still checking, a choice to make, too few, failed or closed)', () => {
    expect(requestResumePath(req())).toBe('/app/estudio/video/vr_1')
    expect(requestResumePath(req({ state: 'analyzing', analysis: null }))).toBe('/app/estudio/video/vr_1')
    expect(requestResumePath(req({ analysis: { outcome: 'weak', usable: 3, correctable: 2, photos: [], weakPhotos: [], choices: [] } }))).toBe('/app/estudio/video/vr_1')
    expect(requestResumePath(req({ state: 'failed', quoteId: 'q1' }))).toBe('/app/estudio/video/vr_1')
    expect(requestResumePath(req({ state: 'refused', analysis: { outcome: 'too_few', usable: 1, correctable: 0, photos: [], weakPhotos: [], choices: [] } }))).toBe('/app/estudio/video/vr_1')
  })
  it('the progress address', () => {
    expect(progressPath('p1', 'job_1', 'vr_1')).toBe('/app/estudio/creando/p1/job_1?pedido=vr_1')
    expect(progressPath('p1', 'job_1', null)).toBe('/app/estudio/creando/p1/job_1')
  })
})

describe('the project page', () => {
  it('a first video being made: the one progress screen, not a second waiting page', () => {
    expect(projectRedirect(project({ request: { requestId: 'vr_1', jobId: 'job_1', jobState: 'working' } }))).toBe('/app/estudio/creando/p1/job_1?pedido=vr_1')
    // Someone else who may read it (her administradora): the same screen, without the request.
    expect(projectRedirect(project({ request: { requestId: null, jobId: 'job_1', jobState: 'working' } }))).toBe('/app/estudio/creando/p1/job_1')
  })
  it('a draft opens its request where it stopped', () => {
    expect(projectRedirect(project({ status: 'draft', request: { requestId: 'vr_1', jobId: null, jobState: null } }))).toBe('/app/estudio/video/vr_1')
  })
  it('a delivered, failed or cancelled project stays on its own page; so does one without a request', () => {
    expect(projectRedirect(project({ status: 'failed', request: { requestId: 'vr_1', jobId: null, jobState: null } }))).toBeNull()
    expect(projectRedirect(project({ status: 'cancelled', request: { requestId: 'vr_1', jobId: null, jobState: null } }))).toBeNull()
    expect(projectRedirect(project({ status: 'running', request: null }))).toBeNull()
    expect(projectRedirect(project({ status: 'draft', request: { requestId: null, jobId: null, jobState: null } }))).toBeNull()
    const ready = project({
      status: 'running', currentVersionId: 'v1', request: { requestId: 'vr_1', jobId: 'job_2', jobState: 'working' },
      versions: [{ versionId: 'v1', number: 1, parentVersionId: null, status: 'ready', createdAtMs: 1, finishedAtMs: 2, deliverables: [{ kind: 'video', status: 'ready', credits: 1, url: 'https://x/v.mp4', posterUrl: null }] }],
    })
    expect(projectRedirect(ready)).toBeNull() // a re-edit in progress: her video page with its Rehacer panel
  })
})

describe('titles', () => {
  it('every Estudio page names itself in the tab', () => {
    expect(estudioTitle('Mis proyectos')).toBe('Mis proyectos · Estudio IA - Oqupa')
  })
})
