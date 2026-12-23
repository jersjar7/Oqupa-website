// NEG-44 — the three callables and the mapping from a check's answer to the drawn screen.
import { describe, it, expect, vi, beforeEach } from 'vitest'

const calls = vi.hoisted(() => ({ fn: vi.fn() }))
vi.mock('firebase/functions', () => ({
  getFunctions: () => ({}),
  httpsCallable: (_f: unknown, name: string) => (data: unknown) => calls.fn(name, data),
}))

import { startInmobiliariaCheck, readCheck, askForReview, screenFor, isHttpsUrl } from '../identityCheckService'
import { CONSENT_TEXT_VERSION } from '../identityWords'

beforeEach(() => { calls.fn.mockReset() })

describe('startInmobiliariaCheck', () => {
  it('sends the consent with the current wording and returns the link', async () => {
    calls.fn.mockResolvedValue({ data: { checkId: 'c1', url: 'https://verify.didit.me/s/abc' } })
    const out = await startInmobiliariaCheck({ inmId: 'inm1', fullName: 'Carla Zapata', dni: '12345678', agreed: true })
    expect(out).toEqual({ ok: true, checkId: 'c1', url: 'https://verify.didit.me/s/abc' })
    expect(calls.fn).toHaveBeenCalledWith('startIdentityCheck', {
      purpose: 'inmobiliaria_creator', subjectId: 'inm1', fullName: 'Carla Zapata', dni: '12345678', consent: true, textVersion: CONSENT_TEXT_VERSION,
    })
  })
  it('never sends consent without the tick', async () => {
    const out = await startInmobiliariaCheck({ inmId: 'i', fullName: 'Carla Zapata', dni: '12345678', agreed: false })
    expect(out.ok).toBe(false)
    expect(calls.fn).not.toHaveBeenCalled()
  })
  it('refuses a link that is not on Didit over https', async () => {
    calls.fn.mockResolvedValue({ data: { checkId: 'c1', url: 'javascript:alert(1)' } })
    expect((await startInmobiliariaCheck({ inmId: 'i', fullName: 'Carla Zapata', dni: '12345678', agreed: true })).ok).toBe(false)
    expect(isHttpsUrl('http://x.test')).toBe(false)
    expect(isHttpsUrl('https://x.test')).toBe(false)
    expect(isHttpsUrl('https://didit.me@evil.test/x')).toBe(false)
    expect(isHttpsUrl('https://evil-didit.me.test/x')).toBe(false)
    expect(isHttpsUrl('https://verify.didit.me/s/abc')).toBe(true)
  })
  it('shows only the server\'s known sentences, else the generic one', async () => {
    calls.fn.mockRejectedValue({ message: 'Ya hiciste varios intentos. Escríbenos a admin@oqupa.com.' })
    expect(await startInmobiliariaCheck({ inmId: 'i', fullName: 'Carla Zapata', dni: '12345678', agreed: true })).toMatchObject({ ok: false, message: 'Ya hiciste varios intentos. Escríbenos a admin@oqupa.com.' })
    calls.fn.mockRejectedValue({ message: 'internal stack with DNI 12345678' })
    const out = await startInmobiliariaCheck({ inmId: 'i', fullName: 'Carla Zapata', dni: '12345678', agreed: true })
    expect(out).toMatchObject({ ok: false, message: 'No pudimos completar el pedido. Intenta de nuevo.' })
  })
  it('matches the sentence the SDK sends with the HTTP status on its end', async () => {
    calls.fn.mockRejectedValue({ message: 'Tu identidad ya está confirmada. [400]' })
    expect(await startInmobiliariaCheck({ inmId: 'i', fullName: 'Carla Zapata', dni: '12345678', agreed: true })).toMatchObject({ ok: false, already: true })
  })
  it('knows when she is already confirmed', async () => {
    calls.fn.mockRejectedValue({ message: 'Tu identidad ya está confirmada.' })
    expect(await startInmobiliariaCheck({ inmId: 'i', fullName: 'Carla Zapata', dni: '12345678', agreed: true })).toMatchObject({ ok: false, already: true })
  })
})

describe('readCheck / askForReview', () => {
  it('reads codes only', async () => {
    calls.fn.mockResolvedValue({ data: { state: 'declined', final: false, outcome: null, reviewRequested: false, canRequestReview: true, reviewDeadlineMs: 5 } })
    expect(await readCheck('c1')).toEqual({ ok: true, state: 'declined', final: false, outcome: null, reviewRequested: false, canRequestReview: true })
  })
  it('an odd answer is a failure, not a screen', async () => {
    calls.fn.mockResolvedValue({ data: {} })
    expect((await readCheck('c1')).ok).toBe(false)
  })
  it('asks for a review', async () => {
    calls.fn.mockResolvedValue({ data: { status: 'requested' } })
    expect(await askForReview('c1')).toEqual({ ok: true })
    expect(calls.fn).toHaveBeenCalledWith('requestIdentityReview', { checkId: 'c1' })
  })
})

describe('screenFor', () => {
  const base = { state: 'session_open', final: false, outcome: null, reviewRequested: false, canRequestReview: false }
  it('keeps waiting while Didit works', () => expect(screenFor(base)).toBe('waiting'))
  it('approved is the Verificada screen', () => expect(screenFor({ ...base, state: 'approved', final: true, outcome: 'approved' })).toBe('ok'))
  it('declined inside the window offers the review', () => expect(screenFor({ ...base, state: 'declined', canRequestReview: true })).toBe('fail'))
  it('in review (Didit) inside the window offers the review too', () => expect(screenFor({ ...base, state: 'in_review', canRequestReview: true })).toBe('fail'))
  it('a requested review is the person-reviews screen', () => expect(screenFor({ ...base, state: 'declined', reviewRequested: true })).toBe('review'))
  it('declined for good or void: try again only', () => {
    expect(screenFor({ ...base, state: 'declined', final: true, outcome: 'declined' })).toBe('failFinal')
    expect(screenFor({ ...base, state: 'expired', final: true, outcome: 'void' })).toBe('failFinal')
  })
})
