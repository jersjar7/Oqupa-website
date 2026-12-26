// STU-DRAFT — what is saved, which copy wins when the page opens, and the saver (order, debounce, failure). No network, no React.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createDraftSaver, draftOf, startPicks, type DraftPayload, type Picks, type SendResult } from '../videoDraft'
import type { VideoRequest } from '../../studioVideoApi'

const WHO = { phoneVerified: false, company: false }
const picks = (over: Partial<Picks> = {}): Picks => ({
  options: { profilePhoto: true, agencyLogo: false, aiLabelWholeVideo: false, showPhone: false }, presenter: 'woman', shape: 'vertical', line: '', bestOf: '', notifyBy: ['app', 'email'], at: 0, ...over,
})
const OFF = { profilePhoto: false, agencyLogo: false, aiLabelWholeVideo: false, voiceOver: false, showPhone: false }
const request = (over: Partial<VideoRequest> = {}): VideoRequest => ({
  requestId: 'vr_1', projectId: 'p1', listingId: 'L1', state: 'ready', options: OFF, userLine: '', notifyBy: ['app', 'email'], draftAt: null, photoCount: 5,
  photoKeys: [], aiPhotos: null, analysis: null, choice: 'continue', quoteId: null, refusal: null, revisionsLeft: 2, job: null, ...over,
})

describe('what is saved', () => {
  it('her picks as they are on screen: the line trimmed, the phone only when verified, the logo only in a company', () => {
    const p = picks({ options: { profilePhoto: true, agencyLogo: true, aiLabelWholeVideo: true, showPhone: true }, presenter: 'man', line: '  Casa con jardín  ', notifyBy: ['email'] })
    expect(draftOf(p, WHO)).toEqual({ options: { profilePhoto: true, agencyLogo: false, aiLabelWholeVideo: true, showPhone: false, presenter: 'man' }, userLine: 'Casa con jardín', notifyBy: ['email'] })
    expect(draftOf(p, { phoneVerified: true, company: true }).options).toMatchObject({ agencyLogo: true, showPhone: true })
  })
  it('a line the server would refuse, or no channel, is left out (the server keeps the one it has); the rest still saves', () => {
    const out = draftOf(picks({ line: 'llámame al 987 654 321', notifyBy: [] }), WHO)
    expect(out).not.toHaveProperty('userLine')
    expect(out).not.toHaveProperty('notifyBy')
    expect(out.options.presenter).toBe('woman')
  })
})

describe('which copy wins when the page opens (newest choice first)', () => {
  const tab = (over: Record<string, unknown> = {}) => ({ options: { profilePhoto: false, agencyLogo: false, aiLabelWholeVideo: true, showPhone: false }, presenter: 'man', line: 'De esta pestaña', notifyBy: ['app'], at: 2000, ...over })
  const draft = (over: Partial<VideoRequest> = {}) => request({ draftAt: 1000, userLine: 'Del servidor', options: { ...OFF, profilePhoto: true, presenter: 'woman' }, notifyBy: ['email'], ...over })

  it('a new device (no tab copy) shows what the server kept, even with everything unticked', () => {
    const s = startPicks(null, draft({ options: { ...OFF, presenter: 'man' } }), WHO)
    expect(s.source).toBe('server')
    expect(s.picks).toMatchObject({ line: 'Del servidor', presenter: 'man', notifyBy: ['email'], options: { profilePhoto: false } })
  })
  it('this tab\'s copy is newer than the server\'s draft: the tab wins', () => {
    const s = startPicks(tab({ at: 2000 }), draft({ draftAt: 1000 }), WHO)
    expect(s.source).toBe('tab')
    expect(s.picks.line).toBe('De esta pestaña')
  })
  it('the server\'s draft is newer (she changed it on another device): the server wins over an older tab copy', () => {
    const s = startPicks(tab({ at: 2000 }), draft({ draftAt: 3000 }), WHO)
    expect(s.source).toBe('server')
    expect(s.picks.line).toBe('Del servidor')
  })
  it('equal times: the server\'s (they are the same save)', () => {
    expect(startPicks(tab({ at: 1000 }), draft({ draftAt: 1000 }), WHO).source).toBe('server')
  })
  it('no draft on the server: a tab copy she really changed is used, as before', () => {
    expect(startPicks(tab({ at: 2000 }), request(), WHO).source).toBe('tab')
  })
  it('an untouched tab copy (no real time) never wins over the server\'s state', () => {
    expect(startPicks(tab({ at: 0 }), request(), WHO).source).toBe('server')
    expect(startPicks(tab({ at: undefined }), request({ quoteId: 'q0', userLine: 'Del servidor' }), WHO).picks.line).toBe('Del servidor')
    expect(startPicks(tab({ at: 0 }), draft(), WHO).source).toBe('server')
  })
  it('no draft and no tab copy: what a quote kept, else the drawn defaults', () => {
    expect(startPicks(null, request({ quoteId: 'q0', options: { ...OFF, aiLabelWholeVideo: true }, userLine: 'Antes' }), WHO).picks).toMatchObject({ line: 'Antes', options: { profilePhoto: false, aiLabelWholeVideo: true } })
    expect(startPicks(null, request(), { ...WHO, company: true }).picks.options).toEqual({ profilePhoto: true, agencyLogo: true, aiLabelWholeVideo: false, showPhone: false })
  })
  it('the baseline is the server\'s own state, so a newer tab copy is seen as a change to keep', () => {
    const s = startPicks(tab(), draft(), WHO)
    expect(s.confirmed).toEqual(draftOf(startPicks(null, draft(), WHO).picks, WHO))
    expect(draftOf(s.picks, WHO)).not.toEqual(s.confirmed)
  })
  it('odd saved values are ignored field by field and never stop the page opening', () => {
    const odd = request({ draftAt: 1000, userLine: 'llama 987654321', notifyBy: [] as never, options: { ...OFF, presenter: 'robot' as never } })
    const s = startPicks(null, odd, WHO)
    expect(s.picks).toMatchObject({ line: '', notifyBy: ['app', 'email'], presenter: 'woman' })
    const t = startPicks({ options: 'x' }, request(), WHO)
    expect(t.source).toBe('server')
    const u = startPicks({ options: { profilePhoto: 'yes' }, presenter: 7, line: 12, notifyBy: ['sms', 'app'], at: 3000, voiceOver: true }, request(), WHO)
    expect(u.picks).toMatchObject({ presenter: 'woman', line: '', notifyBy: ['app'], options: { profilePhoto: false } })
    expect(startPicks('junk', request(), WHO).source).toBe('server')
  })
  it('the logo saved by another account type is not kept in a personal account', () => {
    expect(startPicks(null, draft({ options: { ...OFF, agencyLogo: true } }), WHO).picks.options.agencyLogo).toBe(false)
  })
})

describe('the saver', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())
  const P = (line: string): DraftPayload => ({ options: { profilePhoto: true, agencyLogo: false, aiLabelWholeVideo: false, showPhone: false, presenter: 'woman' }, userLine: line })
  const ok: SendResult = { ok: true }
  const make = (send = vi.fn(async (): Promise<SendResult> => ok)) => ({ send, s: createDraftSaver(send, { delayMs: 1000 }) })

  it('waits for a pause, then sends only the newest', async () => {
    const { send, s } = make()
    s.schedule(P('a'), 10); s.schedule(P('ab'), 20); s.schedule(P('abc'), 30)
    await vi.advanceTimersByTimeAsync(999)
    expect(send).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(2)
    expect(send).toHaveBeenCalledTimes(1)
    expect(send).toHaveBeenCalledWith(P('abc'), 30)
  })
  it('sends nothing when the choices equal what the server holds (no cost for opening or toggling back)', async () => {
    const { send, s } = make()
    s.seed(P('x'))
    s.schedule(P('x'))
    await vi.advanceTimersByTimeAsync(5000)
    expect(send).not.toHaveBeenCalled()
    s.schedule(P('y'), 5); await vi.advanceTimersByTimeAsync(1100)
    s.schedule(P('y'), 6); await vi.advanceTimersByTimeAsync(1100)
    expect(send).toHaveBeenCalledTimes(1) // «y» again is not sent twice
  })
  it('toggling back to the kept value while a save is in flight still ends with the right state', async () => {
    let release: (r: SendResult) => void = () => {}
    const send = vi.fn(() => new Promise<SendResult>((res) => { release = res }))
    const s = createDraftSaver(send, { delayMs: 1000 })
    s.seed(P('a'))
    s.schedule(P('b'), 10); await vi.advanceTimersByTimeAsync(1100)
    s.schedule(P('a'), 20); await vi.advanceTimersByTimeAsync(1100) // back to «a» while «b» is on its way
    expect(send).toHaveBeenCalledTimes(1)
    release(ok); await vi.advanceTimersByTimeAsync(0)
    release(ok); await vi.advanceTimersByTimeAsync(0)
    expect(send.mock.calls.map((c) => (c as unknown as [DraftPayload])[0].userLine)).toEqual(['b', 'a'])
  })
  it('one save at a time and in order: a newer one waits for the one in flight; times only grow', async () => {
    const order: string[] = []; const ats: number[] = []
    let release: (r: SendResult) => void = () => {}
    const send = vi.fn((p: DraftPayload, at: number) => { order.push(`start ${p.userLine}`); ats.push(at); return new Promise<SendResult>((res) => { release = (r) => { order.push(`end ${p.userLine}`); res(r) } }) })
    const s = createDraftSaver(send, { delayMs: 1000 })
    s.schedule(P('1'), 100); await vi.advanceTimersByTimeAsync(1100)
    s.schedule(P('2'), 100); await vi.advanceTimersByTimeAsync(1100) // same clock reading
    expect(order).toEqual(['start 1'])
    release(ok); await vi.advanceTimersByTimeAsync(0)
    release(ok); await vi.advanceTimersByTimeAsync(0)
    expect(order).toEqual(['start 1', 'end 1', 'start 2', 'end 2'])
    expect(ats[1]!).toBeGreaterThan(ats[0]!)
  })
  it('a failure is silent, nothing is retried by itself, and the next change sends everything again', async () => {
    const send = vi.fn().mockResolvedValueOnce({ ok: false, code: 'error' }).mockResolvedValue(ok)
    const s = createDraftSaver(send, { delayMs: 1000 })
    s.schedule(P('a'), 1); await vi.advanceTimersByTimeAsync(1100)
    expect(send).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(20_000)
    expect(send).toHaveBeenCalledTimes(1)
    s.schedule(P('ab'), 2); await vi.advanceTimersByTimeAsync(1100)
    expect(send).toHaveBeenCalledTimes(2)
    expect(send.mock.calls[1]![0]).toEqual(P('ab'))
  })
  it('a throw is a failure too', async () => {
    const send = vi.fn().mockRejectedValueOnce(new Error('net')).mockResolvedValue(ok)
    const s = createDraftSaver(send, { delayMs: 1000 })
    s.schedule(P('a')); await vi.advanceTimersByTimeAsync(1100)
    s.schedule(P('b')); await vi.advanceTimersByTimeAsync(1100)
    expect(send).toHaveBeenCalledTimes(2)
  })
  it('a final refusal (the video started, the request is gone) stops all saving', async () => {
    const send = vi.fn().mockResolvedValue({ ok: false, code: 'already_started' })
    const s = createDraftSaver(send, { delayMs: 1000 })
    s.schedule(P('a')); await vi.advanceTimersByTimeAsync(1100)
    s.schedule(P('b')); await vi.advanceTimersByTimeAsync(5000)
    await s.flush()
    expect(send).toHaveBeenCalledTimes(1)
  })
  it('flush (leaving the page) sends what is waiting at once', async () => {
    const { send, s } = make()
    s.schedule(P('a'), 1)
    await s.flush()
    expect(send).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(5000)
    expect(send).toHaveBeenCalledTimes(1) // the timer did not send it again
  })
  it('hold (GENERAR): sends and waits for what is waiting, then nothing more is sent until release; close ends it for good', async () => {
    const { send, s } = make()
    s.schedule(P('a'), 1)
    await s.hold()
    expect(send).toHaveBeenCalledTimes(1)
    s.schedule(P('b'), 2); await vi.advanceTimersByTimeAsync(10_000)
    expect(send).toHaveBeenCalledTimes(1) // nothing lands after GENERAR's picks
    s.release(); await vi.advanceTimersByTimeAsync(1100)
    expect(send).toHaveBeenCalledTimes(2)
    s.schedule(P('c'), 3)
    s.close(); await vi.advanceTimersByTimeAsync(10_000); await s.flush()
    expect(send).toHaveBeenCalledTimes(2)
  })
  it('hold gives up waiting on a hung save after 3 s; once released, the latest picks are sent again after it, so a late save cannot stay on top', async () => {
    const resolvers: ((r: SendResult) => void)[] = []
    const send = vi.fn(() => new Promise<SendResult>((res) => { resolvers.push(res) }))
    const s = createDraftSaver(send, { delayMs: 1000 })
    s.schedule(P('old'), 1); await vi.advanceTimersByTimeAsync(1100)
    s.schedule(P('new'), 2)
    let held = false
    void s.hold().then(() => { held = true })
    await vi.advanceTimersByTimeAsync(2900)
    expect(held).toBe(false)
    await vi.advanceTimersByTimeAsync(200)
    expect(held).toBe(true) // GENERAR goes on: its quote sends every pick anyway
    s.release()
    resolvers[0]!(ok); await vi.advanceTimersByTimeAsync(1100)
    resolvers[1]?.(ok); await vi.advanceTimersByTimeAsync(0)
    expect(send.mock.calls.map((c) => (c as unknown as [DraftPayload])[0].userLine)).toEqual(['old', 'new'])
  })
  it('a hung save after hold, with the saver closed (the video started), is never followed by another', async () => {
    let release: (r: SendResult) => void = () => {}
    const send = vi.fn(() => new Promise<SendResult>((res) => { release = res }))
    const s = createDraftSaver(send, { delayMs: 1000 })
    s.schedule(P('old'), 1); await vi.advanceTimersByTimeAsync(1100)
    void s.hold(); await vi.advanceTimersByTimeAsync(3100)
    s.close()
    release(ok); await vi.advanceTimersByTimeAsync(5000)
    expect(send).toHaveBeenCalledTimes(1)
  })
  it('hold waits for a save already in flight', async () => {
    let release: (r: SendResult) => void = () => {}
    const send = vi.fn(() => new Promise<SendResult>((res) => { release = res }))
    const s = createDraftSaver(send, { delayMs: 1000 })
    s.schedule(P('a'), 1); await vi.advanceTimersByTimeAsync(1100)
    let held = false
    void s.hold().then(() => { held = true })
    await vi.advanceTimersByTimeAsync(0)
    expect(held).toBe(false)
    release(ok); await vi.advanceTimersByTimeAsync(0)
    expect(held).toBe(true)
  })
})
