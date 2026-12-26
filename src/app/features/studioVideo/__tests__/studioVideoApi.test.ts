import { beforeEach, describe, expect, it, vi } from 'vitest'

const callable = vi.fn()
vi.mock('firebase/functions', () => ({ getFunctions: () => ({}), httpsCallable: () => callable }))

import * as api from '../studioVideoApi'

const C = { accountKey: 'u1', uid: 'u1' }
beforeEach(() => callable.mockReset())

describe('studioVideoApi', () => {
  it('sends every command as her own uid on the web, with the idempotency key she gave', async () => {
    callable.mockResolvedValue({ data: { status: 'accepted', requestId: 'vr_1', projectId: 'p1' } })
    const out = await api.requestVideo(C, { listingId: 'L1' }, 'key-1-abcdefghijkl')
    expect(out).toEqual({ ok: true, requestId: 'vr_1', projectId: 'p1' })
    expect(callable).toHaveBeenCalledWith({
      command: 'studio.video.request', accountKey: 'u1', target: { kind: 'user', id: 'u1' }, args: { listingId: 'L1' }, idempotencyKey: 'key-1-abcdefghijkl', client: { app: 'web' },
    })
  })

  it('a refusal is a value with the server sentence; a thrown error is the generic one', async () => {
    callable.mockResolvedValueOnce({ data: { status: 'refused', refusal: { code: 'too_few_photos', message: 'La propiedad necesita al menos 3 fotos que se puedan usar.' } } })
    expect(await api.requestVideo(C, { listingId: 'L1' }, 'k')).toEqual({ ok: false, code: 'too_few_photos', message: 'La propiedad necesita al menos 3 fotos que se puedan usar.' })
    callable.mockRejectedValueOnce(new Error('net'))
    expect(await api.requestVideo(C, { listingId: 'L1' }, 'k')).toMatchObject({ ok: false, code: 'error', message: api.GENERIC_VIDEO_ERROR })
  })

  it('a short balance keeps the price and the shortfall', async () => {
    callable.mockResolvedValue({ data: { status: 'refused', refusal: { code: 'insufficient_credits', message: 'x' }, credits: 34, shortfall: 4 } })
    expect(await api.quoteVideo(C, 'vr_1')).toMatchObject({ ok: false, code: 'insufficient_credits', credits: 34, shortfall: 4 })
  })

  it('reads the presenter the server kept; anything else is dropped', async () => {
    const ask = async (presenter: unknown) => {
      callable.mockResolvedValue({ data: { status: 'ok', request: { requestId: 'vr_1', projectId: 'p1', listingId: 'L1', state: 'ready', options: { presenter }, photoCount: 5, analysis: { outcome: 'proceed', usable: 5 } } } })
      const out = await api.readRequest(C, 'vr_1')
      return out.ok ? out.request.options : null
    }
    expect(await ask('man')).toMatchObject({ presenter: 'man' })
    expect(await ask('woman')).toMatchObject({ presenter: 'woman' })
    expect(await ask('robot')).not.toHaveProperty('presenter')
    expect(await ask(true)).not.toHaveProperty('presenter')
  })
  it('sends options.presenter to the quote, as the contract says', async () => {
    callable.mockResolvedValue({ data: { status: 'ok', quoteId: 'q1', credits: 40, expiresAt: 5 } })
    await api.quoteVideo(C, 'vr_1', { options: { presenter: 'man' } })
    expect(callable.mock.calls[callable.mock.calls.length - 1]![0]).toMatchObject({ command: 'studio.video.quote', args: { requestId: 'vr_1', options: { presenter: 'man' } } })
  })
  it('reads a request into a safe shape (unknown option keys dropped, missing lists empty)', async () => {
    callable.mockResolvedValue({ data: { status: 'ok', request: { requestId: 'vr_1', projectId: 'p1', listingId: 'L1', state: 'ready', options: { voiceOver: true, x: 1 }, photoCount: 5, analysis: { outcome: 'proceed', usable: 5 } } } })
    const out = await api.readRequest(C, 'vr_1')
    expect(out.ok && out.request.options).toEqual({ profilePhoto: false, agencyLogo: false, aiLabelWholeVideo: false, voiceOver: true, showPhone: false })
    expect(out.ok && out.request.photoKeys).toEqual([])
    expect(out.ok && out.request.notifyBy).toEqual(['app', 'email'])
  })

  it('a quote without a price is an error, never a number made up', async () => {
    callable.mockResolvedValue({ data: { status: 'created' } })
    expect(await api.quoteVideo(C, 'vr_1')).toMatchObject({ ok: false, code: 'error' })
  })

  it('generate answers a started job, or a spend request for a member who must ask', async () => {
    callable.mockResolvedValueOnce({ data: { status: 'accepted', jobId: 'j1', projectId: 'p1', credits: 34 } })
    expect(await api.generateVideo(C, 'q1', 34, 'k')).toEqual({ ok: true, started: { jobId: 'j1', projectId: 'p1', credits: 34 } })
    callable.mockResolvedValueOnce({ data: { status: 'spend_request', expiresAt: 5, quoteId: 'q_9' } })
    expect(await api.generateVideo(C, 'q1', 34, 'k')).toEqual({ ok: true, started: { spendRequest: true, expiresAt: 5, quoteId: 'q_9' } })
    callable.mockResolvedValueOnce({ data: { status: 'spend_request', expiresAt: 5 } })
    expect(await api.generateVideo(C, 'q1', 34, 'k')).toEqual({ ok: true, started: { spendRequest: true, expiresAt: 5, quoteId: null } }) // STU-SPEND-APPROVAL: the answer may also name the request (quoteId), which the page follows
  })

  it('reads the job status with the cancel flag and the stage', async () => {
    callable.mockResolvedValue({ data: { status: 'ok', state: 'working', versionId: 'v1', canCancel: true, stage: 'preparing', credits: 34 } })
    expect(await api.videoStatus(C, 'p1', 'j1')).toEqual({ ok: true, video: { state: 'working', versionId: 'v1', canCancel: true, stage: 'preparing', credits: 34 } })
  })

  it('STU-PROGRESS: the music stage and the delayed flag are read; anything else is dropped', async () => {
    callable.mockResolvedValueOnce({ data: { status: 'ok', state: 'working', versionId: 'v1', canCancel: false, stage: 'music', delayed: true } })
    expect(await api.videoStatus(C, 'p1', 'j1')).toEqual({ ok: true, video: { state: 'working', versionId: 'v1', canCancel: false, stage: 'music', delayed: true } })
    callable.mockResolvedValueOnce({ data: { status: 'ok', state: 'working', versionId: 'v1', stage: 'checking', delayed: 'yes' } })
    expect(await api.videoStatus(C, 'p1', 'j1')).toEqual({ ok: true, video: { state: 'working', versionId: 'v1' } })
  })

  it('consent: read and set', async () => {
    callable.mockResolvedValueOnce({ data: { status: 'ok', granted: false } })
    expect(await api.readConsent(C)).toEqual({ ok: true, granted: false })
    callable.mockResolvedValueOnce({ data: { status: 'applied', granted: true } })
    expect(await api.setConsent(C, true)).toEqual({ ok: true, granted: true })
  })
})

describe('STU-DRAFT', () => {
  it('draftVideo sends her picks with the time of the change and a key of its own per save; answers whether it was kept', async () => {
    callable.mockResolvedValue({ data: { status: 'applied', requestId: 'vr_1', saved: true, draftAt: 5 } })
    const out = await api.draftVideo(C, 'vr_1', { userLine: 'Hola', notifyBy: ['app'] }, 1_800_000_000_123)
    expect(out).toEqual({ ok: true, saved: true })
    const sent = callable.mock.calls[0]![0]
    expect(sent).toMatchObject({ command: 'studio.video.draft', accountKey: 'u1', args: { requestId: 'vr_1', at: 1_800_000_000_123, userLine: 'Hola', notifyBy: ['app'] }, client: { app: 'web' } })
    await api.draftVideo(C, 'vr_1', { userLine: 'Hola' }, 1_800_000_000_999)
    expect(callable.mock.calls[1]![0].idempotencyKey).not.toBe(sent.idempotencyKey)
  })
  it('a refusal is a value (never a throw)', async () => {
    callable.mockResolvedValue({ data: { status: 'refused', refusal: { code: 'already_started', message: 'x' } } })
    expect(await api.draftVideo(C, 'vr_1', { userLine: 'Hola' }, 5)).toMatchObject({ ok: false, code: 'already_started' })
    callable.mockRejectedValueOnce(new Error('net'))
    expect(await api.draftVideo(C, 'vr_1', { userLine: 'Hola' }, 6)).toMatchObject({ ok: false, code: 'error' })
  })
  it('reads draftAt: a positive number, else null', async () => {
    const ask = async (draftAt: unknown) => {
      callable.mockResolvedValue({ data: { status: 'ok', request: { requestId: 'vr_1', projectId: 'p1', listingId: 'L1', state: 'ready', options: {}, draftAt, photoCount: 5, analysis: { outcome: 'proceed', usable: 5 } } } })
      const out = await api.readRequest(C, 'vr_1')
      return out.ok ? out.request.draftAt : 'failed'
    }
    expect(await ask(1_800_000_000_000)).toBe(1_800_000_000_000)
    expect(await ask(null)).toBeNull()
    expect(await ask('soon')).toBeNull()
    expect(await ask(-3)).toBeNull()
    expect(await ask(undefined)).toBeNull()
  })
})
