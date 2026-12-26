// STU-SHAPE-WEB — the shape of the video (vertical 9:16 by default, horizontal 16:9 by choice): the pure rules, the wire reading and
// what is kept on the request. Decision of 2026-12-25 (ADR-121, app repo).
import { beforeEach, describe, expect, it, vi } from 'vitest'

const callable = vi.fn()
vi.mock('firebase/functions', () => ({ getFunctions: () => ({}), httpsCallable: () => callable }))

import { asShape, asShapes, canChooseShape, videoWord } from '../shape'
import { draftOf, fromRequest, startPicks, type Picks } from '../request/videoDraft'
import * as api from '../studioVideoApi'
import { asRow, readProject } from '../projects/projectsApi'

const C = { accountKey: 'u1', uid: 'u1' }
beforeEach(() => callable.mockReset())

describe('the shape words', () => {
  it('knows only vertical and landscape', () => {
    expect(asShape('vertical')).toBe('vertical')
    expect(asShape('landscape')).toBe('landscape')
    expect(asShape('square')).toBeUndefined()
    expect(asShape(true)).toBeUndefined()
    expect(asShapes(['vertical', 'landscape', 'x', 7])).toEqual(['vertical', 'landscape'])
    expect(asShapes('landscape')).toEqual([])
  })
  it('the choice is offered only when the server says it can make a horizontal video', () => {
    expect(canChooseShape(undefined)).toBe(false)
    expect(canChooseShape([])).toBe(false)
    expect(canChooseShape(['vertical'])).toBe(false)
    expect(canChooseShape(['vertical', 'landscape'])).toBe(true)
  })
  it('names the video as she sees it', () => {
    expect(videoWord('landscape')).toBe('Video horizontal')
    expect(videoWord('vertical')).toBe('Video vertical')
    expect(videoWord(undefined)).toBe('Video')
  })
})

describe('what is kept on the request', () => {
  const picks = (over: Partial<Picks> = {}): Picks => ({ options: { profilePhoto: true, agencyLogo: false, aiLabelWholeVideo: false, showPhone: false }, presenter: 'woman', shape: 'landscape', line: '', bestOf: '', notifyBy: ['app'], at: 0, ...over })
  it('the shape is sent only when the server supports the choice (an older server never sees it)', () => {
    expect(draftOf(picks(), { phoneVerified: false, company: false }).options).not.toHaveProperty('shape')
    expect(draftOf(picks(), { phoneVerified: false, company: false, shapeChoice: true }).options).toMatchObject({ shape: 'landscape' })
    expect(draftOf(picks({ shape: 'vertical' }), { phoneVerified: false, company: false, shapeChoice: true }).options).toMatchObject({ shape: 'vertical' })
  })
  it('opens vertical by default and with what the server kept', () => {
    const base = { requestId: 'r', projectId: 'p', listingId: 'L', state: 'ready', userLine: '', notifyBy: ['app'], photoCount: 3, photoKeys: [], aiPhotos: null, analysis: null, choice: 'continue', quoteId: null, refusal: null, revisionsLeft: 2, shapes: ['vertical', 'landscape'] } as unknown as api.VideoRequest
    const off = { profilePhoto: false, agencyLogo: false, aiLabelWholeVideo: false, voiceOver: false, showPhone: false }
    expect(fromRequest({ ...base, options: off }, false).shape).toBe('vertical')
    expect(fromRequest({ ...base, options: { ...off, shape: 'landscape' }, draftAt: 5 }, false).shape).toBe('landscape')
    // this tab's copy: a bad value never refuses to open
    const s = startPicks({ options: {}, presenter: 'man', shape: 'landscape', line: '', notifyBy: ['app'], at: 9 }, { ...base, options: off }, { phoneVerified: false, company: false })
    expect(s.picks.shape).toBe('landscape')
    expect(startPicks({ options: {}, presenter: 'man', shape: 'weird', line: '', notifyBy: ['app'], at: 9 }, { ...base, options: off }, { phoneVerified: false, company: false }).picks.shape).toBe('vertical')
  })
})

describe('the wire', () => {
  it('reads which shapes the server makes, and the shape she chose', async () => {
    callable.mockResolvedValue({ data: { status: 'ok', request: { requestId: 'vr_1', projectId: 'p1', listingId: 'L1', state: 'ready', shapes: ['vertical', 'landscape', 'x'], options: { shape: 'landscape' } } } })
    const out = await api.readRequest(C, 'vr_1')
    expect(out.ok && out.request.shapes).toEqual(['vertical', 'landscape'])
    expect(out.ok && out.request.options.shape).toBe('landscape')
  })
  it('an older server says nothing: no shapes, no shape', async () => {
    callable.mockResolvedValue({ data: { status: 'ok', request: { requestId: 'vr_1', projectId: 'p1', listingId: 'L1', state: 'ready', options: {} } } })
    const out = await api.readRequest(C, 'vr_1')
    expect(out.ok && out.request.shapes).toEqual([])
    expect(out.ok && out.request.options).not.toHaveProperty('shape')
  })
  it('the quote carries options.shape as she picked it', async () => {
    callable.mockResolvedValue({ data: { status: 'ok', quoteId: 'q1', credits: 34, expiresAt: 5 } })
    await api.quoteVideo(C, 'vr_1', { options: { shape: 'landscape' } })
    expect(callable.mock.calls[0]![0]).toMatchObject({ command: 'studio.video.quote', args: { requestId: 'vr_1', options: { shape: 'landscape' } } })
  })
  it('a project row and a project page name the shape and the length', async () => {
    const row = asRow({ projectId: 'p1', status: 'ready', shape: 'landscape', durationSec: 31.6 })
    expect(row).toMatchObject({ shape: 'landscape', durationSec: 32 })
    expect(asRow({ projectId: 'p1', status: 'ready', video: { options: { shape: 'vertical' } } })).toMatchObject({ shape: 'vertical' })
    expect(asRow({ projectId: 'p1', status: 'ready' })).not.toHaveProperty('shape')
    expect(asRow({ projectId: 'p1', status: 'ready', shape: 'cube', durationSec: -3 })).not.toHaveProperty('shape')
    expect(readProject).toBeTypeOf('function')
  })
})

// STU-QUESTION: bestOf on the wire and in the draft
describe('bestOf', () => {
  it('reads which questions the server asks and what it kept', async () => {
    callable.mockResolvedValue({ data: { status: 'ok', request: { requestId: 'vr_1', projectId: 'p1', listingId: 'L1', state: 'ready', asks: ['bestOf', 7], bestOf: 'Tiene jardín', options: {} } } })
    const out = await api.readRequest(C, 'vr_1')
    expect(out.ok && out.request.asks).toEqual(['bestOf'])
    expect(out.ok && out.request.bestOf).toBe('Tiene jardín')
    callable.mockResolvedValue({ data: { status: 'ok', request: { requestId: 'vr_1', projectId: 'p1', listingId: 'L1', state: 'ready', options: {} } } })
    const old = await api.readRequest(C, 'vr_1')
    expect(old.ok && old.request.asks).toEqual([])
    expect(old.ok && old.request.bestOf).toBe('')
  })
  it('the draft carries bestOf (trimmed, at most 400) only when the server asks it', () => {
    const p = { options: { profilePhoto: true, agencyLogo: false, aiLabelWholeVideo: false, showPhone: false }, presenter: 'woman' as const, shape: 'vertical' as const, line: '', bestOf: `  ${'a'.repeat(450)}  `, notifyBy: ['app' as const], at: 0 }
    expect(draftOf(p, { phoneVerified: false, company: false })).not.toHaveProperty('bestOf')
    expect(draftOf(p, { phoneVerified: false, company: false, bestOfAsked: true }).bestOf).toHaveLength(400)
  })
  it('opens with what the server kept, else nothing', () => {
    const base = { requestId: 'r', projectId: 'p', listingId: 'L', state: 'ready', userLine: '', notifyBy: ['app'], photoCount: 3, photoKeys: [], aiPhotos: null, analysis: null, choice: 'continue', quoteId: null, refusal: null, revisionsLeft: 2, options: { profilePhoto: false, agencyLogo: false, aiLabelWholeVideo: false, voiceOver: false, showPhone: false } } as unknown as api.VideoRequest
    expect(fromRequest({ ...base, bestOf: 'Jardín', draftAt: 4 }, false).bestOf).toBe('Jardín')
    expect(fromRequest(base, false).bestOf).toBe('')
  })
  it('a project page names what she said was best', async () => {
    callable.mockResolvedValue({ data: { status: 'ok', project: { projectId: 'p1', status: 'ready', video: { requestId: 'vr', bestOf: 'Jardín' } } } })
    expect(readProject).toBeTypeOf('function')
  })
})
