import { describe, it, expect } from 'vitest'
import { agoWords, cardState, chipCounts, currentVideo, filterProjects, nextVersionNumber, pageState, redoPanel, readyVersions, isRedoing } from '../projectsLib'
import type { ProjectDetail, ProjectRow, Version } from '../projectsApi'

const row = (o: Partial<ProjectRow> = {}): ProjectRow => ({ projectId: 'p1', title: 'Casa en Los Ejidos', kind: 'video', status: 'ready', via: 'oqupa_ia', listingId: 'L1', favorite: false, currentVersionId: 'v1', createdAtMs: 1, updatedAtMs: 1, ...o })
const ver = (n: number, status = 'ready', o: Partial<Version> = {}): Version => ({
  versionId: `v${n}`, number: n, parentVersionId: n > 1 ? `v${n - 1}` : null, status, createdAtMs: 1000 * n, finishedAtMs: 1000 * n,
  deliverables: [{ kind: 'video', status: status === 'ready' ? 'ready' : 'failed', credits: 12, url: status === 'ready' ? `https://r2.example/v${n}.mp4` : null, posterUrl: null }], ...o,
})
const detail = (o: Partial<ProjectDetail> = {}): ProjectDetail => ({
  ...row(), versions: [ver(1)], video: { requestId: 'vr', mine: true, options: { profilePhoto: true, agencyLogo: false, aiLabelWholeVideo: false, voiceOver: false, showPhone: false }, userLine: '', revisionsLeft: 2, revising: false, versionLines: {} }, ...o,
})

describe('states', () => {
  it('partial is ready; a failed re-edit with a current video is still ready; a running one with a video is a re-edit', () => {
    expect(cardState(row({ status: 'partial' }))).toBe('ready')
    expect(cardState(row({ status: 'failed' }))).toBe('ready')
    expect(cardState(row({ status: 'failed', currentVersionId: null }))).toBe('failed')
    expect(cardState(row({ status: 'running', currentVersionId: null }))).toBe('running')
    expect(isRedoing(row({ status: 'running' }))).toBe(true)
    expect(isRedoing(row({ status: 'running', currentVersionId: null }))).toBe(false)
  })
  it('the page: delivered, working, failed, cancelled, draft; ready without a link is unavailable', () => {
    expect(pageState(detail())).toBe('delivered')
    expect(pageState(detail({ status: 'running', currentVersionId: null, versions: [ver(1, 'running')] }))).toBe('working')
    expect(pageState(detail({ status: 'failed', currentVersionId: null, versions: [ver(1, 'failed')] }))).toBe('failed')
    expect(pageState(detail({ status: 'cancelled', currentVersionId: null, versions: [] }))).toBe('cancelled')
    expect(pageState(detail({ status: 'draft', currentVersionId: null, versions: [] }))).toBe('draft')
    expect(pageState(detail({ versions: [ver(1, 'ready', { deliverables: [] })] }))).toBe('unavailable')
  })
})

describe('the list', () => {
  const rows = [row(), row({ projectId: 'p2', title: 'Departamento en Club Grau', kind: 'images', favorite: true }), row({ projectId: 'p3', status: 'running', currentVersionId: null }), row({ projectId: 'p4', status: 'draft', currentVersionId: null, title: 'Árbol' })]
  it('counts the chips', () => { expect(chipCounts(rows)).toEqual({ all: 4, video: 3, images: 1, favorites: 1, running: 1, drafts: 1 }) })
  it('filters by chip and by name without caring for accents or capitals', () => {
    expect(filterProjects(rows, 'favorites', '').map((r) => r.projectId)).toEqual(['p2'])
    expect(filterProjects(rows, 'all', 'arbol').map((r) => r.projectId)).toEqual(['p4'])
    expect(filterProjects(rows, 'video', 'CLUB')).toEqual([])
  })
})

describe('time words', () => {
  const now = 10 * 24 * 3_600_000
  it.each([[now - 5_000, 'hace un momento'], [now - 10 * 60_000, 'hace 10 minutos'], [now - 60_000, 'hace 1 minuto'], [now - 2 * 3_600_000, 'hace 2 horas'], [now - 30 * 3_600_000, 'ayer'], [now - 5 * 86_400_000, 'hace 5 días']])('%s', (ms, words) => { expect(agoWords(ms, now)).toBe(words) })
  it('says nothing when the time is unknown', () => { expect(agoWords(null, now)).toBe('') })
})

describe('versions and the video', () => {
  it('lists only versions with a video, newest first, and numbers the next one after a failed attempt too', () => {
    const p = detail({ versions: [ver(1), ver(2, 'failed'), ver(3)], currentVersionId: 'v3' })
    expect(readyVersions(p).map((v) => v.number)).toEqual([3, 1])
    expect(nextVersionNumber(p)).toBe(4)
    expect(currentVideo(p)?.url).toBe('https://r2.example/v3.mp4')
  })
})

describe('the Rehacer panel', () => {
  it('2 free, 1 free, none', () => {
    expect(redoPanel(detail())).toEqual({ kind: 'free', left: 2 })
    expect(redoPanel(detail({ video: { ...detail().video!, revisionsLeft: 1 } }))).toEqual({ kind: 'free', left: 1 })
    expect(redoPanel(detail({ video: { ...detail().video!, revisionsLeft: 0 } }))).toEqual({ kind: 'used' })
  })
  it('running wins, from the server flag or a running newer version', () => {
    expect(redoPanel(detail({ video: { ...detail().video!, revising: true } }))?.kind).toBe('running')
    expect(redoPanel(detail({ versions: [ver(1), ver(2, 'running')] }))?.kind).toBe('running')
  })
  it('a failed newer attempt shows the failure with the count untouched; once none are left it says used', () => {
    expect(redoPanel(detail({ versions: [ver(1), ver(2, 'failed')] }))).toEqual({ kind: 'failed', left: 2 })
    expect(redoPanel(detail({ versions: [ver(1), ver(2, 'failed')], video: { ...detail().video!, revisionsLeft: 0 } }))).toEqual({ kind: 'used' })
  })
  it('a video she only reads (an admin on a colleague\'s) has no panel', () => { expect(redoPanel(detail({ video: { ...detail().video!, mine: false } }))).toBeNull() })
  it('a project that is not an automatic video has no panel', () => { expect(redoPanel(detail({ video: null }))).toBeNull() })
})
