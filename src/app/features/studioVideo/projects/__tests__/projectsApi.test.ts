import { describe, it, expect, vi, beforeEach } from 'vitest'

const h = vi.hoisted(() => ({ call: vi.fn() }))
vi.mock('firebase/functions', () => ({ getFunctions: () => ({}), httpsCallable: () => (p: unknown) => h.call(p) }))

import { listProjects, readProject, restoreVersion, reviseVideo, retryVideo, httpsUrl, newReviseKeys } from '../projectsApi'

const ctx = { uid: 'u1', accountKey: 'inm_X' }
const sent = () => h.call.mock.calls.map((c) => c[0] as { command: string; accountKey: string; target: unknown; args: Record<string, unknown>; idempotencyKey: string; client: unknown })

describe('the gateway envelope', () => {
  beforeEach(() => h.call.mockReset())

  it('sends her own uid as the target, the account she acts in, and says it is the website', async () => {
    h.call.mockResolvedValue({ data: { status: 'ok', projects: [] } })
    await listProjects(ctx)
    expect(sent()[0]).toMatchObject({ command: 'studio.projects.list', accountKey: 'inm_X', target: { kind: 'user', id: 'u1' }, client: { app: 'web' } })
    expect(sent()[0]!.idempotencyKey.length).toBeGreaterThanOrEqual(16)
  })

  it('keeps only the fields a screen draws, and drops a row it cannot read', async () => {
    h.call.mockResolvedValue({ data: { status: 'ok', projects: [
      { projectId: 'p1', title: 'Casa', kind: 'video', status: 'ready', via: 'claude', property: { listingId: 'L1', secret: 'x' }, favorite: true, currentVersionId: 'v1', createdAt: 5, updatedAt: 9, r2Key: 'nope', provider: 'fal' },
      { projectId: 'p2', status: 'weird' }, { title: 'sin id', status: 'ready' },
    ] } })
    const out = await listProjects(ctx)
    expect(out).toEqual({ ok: true, projects: [{ projectId: 'p1', title: 'Casa', kind: 'video', status: 'ready', via: 'claude', listingId: 'L1', favorite: true, currentVersionId: 'v1', createdAtMs: 5, updatedAtMs: 9 }] })
  })

  it('a refusal becomes OUR words by code; an unknown code is the generic line', async () => {
    h.call.mockResolvedValue({ data: { status: 'refused', refusal: { code: 'not_found', message: 'server words' } } })
    expect(await listProjects(ctx)).toMatchObject({ ok: false, code: 'not_found', message: 'No encontramos este proyecto. Puede que lo hayan eliminado.' })
    h.call.mockResolvedValue({ data: { status: 'refused', refusal: { code: 'something_new', message: 'English words' } } })
    expect(await listProjects(ctx)).toMatchObject({ ok: false, message: 'Algo salió mal. Vuelve a intentarlo.' })
  })
})

describe('a call that throws', () => {
  it('is the generic line, code error', async () => {
    h.call.mockReset()
    h.call.mockImplementation(() => { throw new Error('network') })
    expect(await listProjects(ctx)).toMatchObject({ ok: false, code: 'error', message: 'Algo salió mal. Vuelve a intentarlo.' })
  })
})

describe('reading a project', () => {
  beforeEach(() => h.call.mockReset())
  const answer = {
    status: 'ok',
    project: {
      projectId: 'p1', title: 'Casa en Los Ejidos', kind: 'video', status: 'ready', via: 'oqupa_ia', currentVersionId: 'v2', property: { listingId: 'L1' },
      versions: [
        { versionId: 'v1', number: 1, status: 'ready', createdAt: 1, deliverables: [{ kind: 'video', status: 'ready', credits: 12, url: 'https://acct.r2.cloudflarestorage.com/a.mp4?sig=1', posterUrl: 'http://evil.example/p.jpg' }] },
        { versionId: 'v2', number: 2, parentVersionId: 'v1', status: 'ready', deliverables: [{ kind: 'video', status: 'ready', url: 'javascript:alert(1)' }] },
      ],
      video: { requestId: 'vr_1', options: { profilePhoto: true, voiceOver: 'yes' }, userLine: 'destaca la piscina', revisionsLeft: 9, revising: false, versionLines: { v1: 'destaca la piscina', v2: 5 }, quoteId: 'q9' },
    },
  }
  it('keeps https links only, clamps the free changes to 0–2 and takes only plain options', async () => {
    h.call.mockResolvedValue({ data: answer })
    const out = await readProject(ctx, 'p1')
    expect(out.ok && out.project.versions[0]!.deliverables[0]).toMatchObject({ url: 'https://acct.r2.cloudflarestorage.com/a.mp4?sig=1', posterUrl: null })
    expect(out.ok && out.project.versions[1]!.deliverables[0]!.url).toBeNull()
    expect(out.ok && out.project.video).toEqual({
      requestId: 'vr_1', mine: true, options: { profilePhoto: true, agencyLogo: false, aiLabelWholeVideo: false, voiceOver: false, showPhone: false }, userLine: 'destaca la piscina', revisionsLeft: 2, revising: false, versionLines: { v1: 'destaca la piscina' },
    })
    expect(sent()[0]).toMatchObject({ command: 'studio.project.read', args: { projectId: 'p1' } })
  })
  it('reads the presenter of a video, and only a valid one', async () => {
    const withP = (presenter: unknown) => ({ data: { ...answer, project: { ...answer.project, video: { ...answer.project.video, options: { presenter } } } } })
    h.call.mockResolvedValue(withP('man'))
    expect((await readProject(ctx, 'p1') as { ok: true; project: { video: { options: object } } }).project.video.options).toMatchObject({ presenter: 'man' })
    h.call.mockResolvedValue(withP('x'))
    expect((await readProject(ctx, 'p1') as { ok: true; project: { video: { options: object } } }).project.video.options).not.toHaveProperty('presenter')
  })
  it('httpsUrl', () => {
    expect(httpsUrl('https://x.test/a')).toBe('https://x.test/a')
    for (const bad of ['http://x.test', 'data:text/html,1', '//x.test', 'not a url', 5, null]) expect(httpsUrl(bad)).toBeNull()
  })
})

describe('Rehacer gratis', () => {
  beforeEach(() => h.call.mockReset())
  const a = { projectId: 'p1', parentVersionId: 'v1', userLine: '  más corto ' }

  it('asks for the free re-edit, then starts that exact quote with 0 credits expected; the keys are the caller\'s', async () => {
    h.call.mockResolvedValueOnce({ data: { status: 'created', quoteId: 'q7', credits: 0 } }).mockResolvedValueOnce({ data: { status: 'accepted', jobId: 'j7', projectId: 'p1', credits: 0 } })
    const keys = newReviseKeys()
    expect(await reviseVideo(ctx, a, keys)).toEqual({ ok: true, jobId: 'j7' })
    const [r, g] = sent()
    expect(r).toMatchObject({ command: 'studio.video.revise', args: { projectId: 'p1', parentVersionId: 'v1', userLine: 'más corto' }, idempotencyKey: keys.revise })
    expect(g).toMatchObject({ command: 'studio.video.generate', args: { quoteId: 'q7', expectedCredits: 0 }, idempotencyKey: keys.generate })
    expect(keys.revise).not.toBe(keys.generate)
  })

  it('an empty line sends no line at all', async () => {
    h.call.mockResolvedValue({ data: { status: 'created', quoteId: 'q7', credits: 0 } })
    await reviseVideo(ctx, { ...a, userLine: '   ' }, newReviseKeys())
    expect('userLine' in sent()[0]!.args).toBe(false)
  })

  it('never starts a quote that has a price', async () => {
    h.call.mockResolvedValue({ data: { status: 'created', quoteId: 'q7', credits: 3 } })
    expect(await reviseVideo(ctx, a, newReviseKeys())).toMatchObject({ ok: false })
    expect(sent().map((s) => s.command)).toEqual(['studio.video.revise'])
  })

  it.each([['revisions_used', 'Ya usaste los 2 cambios gratis de este video.'], ['in_progress', 'Ya hay un cambio de este video en curso.']])('refused %s', async (code, words) => {
    h.call.mockResolvedValue({ data: { status: 'refused', refusal: { code } } })
    expect(await reviseVideo(ctx, a, newReviseKeys())).toMatchObject({ ok: false, code, message: words })
  })
})

describe('restoring a version', () => {
  it('sends the project and the version', async () => {
    h.call.mockReset()
    h.call.mockResolvedValue({ data: { status: 'applied', versionId: 'v1' } })
    expect(await restoreVersion(ctx, 'p1', 'v1')).toEqual({ ok: true })
    expect(sent()[0]).toMatchObject({ command: 'studio.version.setCurrent', args: { projectId: 'p1', versionId: 'v1' } })
  })
})

describe('STU-RETRY: studio.video.retry', () => {
  beforeEach(() => h.call.mockReset())
  it('sends the request id and answers the same request', async () => {
    h.call.mockResolvedValue({ data: { status: 'ok', requestId: 'vr_1', listingId: 'L1' } })
    expect(await retryVideo(ctx, 'vr_1')).toEqual({ ok: true, requestId: 'vr_1' })
    expect(sent()[0]).toMatchObject({ command: 'studio.video.retry', args: { requestId: 'vr_1' }, target: { kind: 'user', id: 'u1' }, client: { app: 'web' } })
  })
  it('a refusal or an unreadable id is a failure (a thrown call: «a call that throws» above, same send) (the page then falls back)', async () => {
    h.call.mockResolvedValue({ data: { status: 'refused', refusal: { code: 'stale' } } })
    expect(await retryVideo(ctx, 'vr_1')).toMatchObject({ ok: false, code: 'stale' })
    h.call.mockResolvedValue({ data: { status: 'ok', requestId: '../x' } })
    expect((await retryVideo(ctx, 'vr_1')).ok).toBe(false)
  })
})
