// IA-36 — the draft his own AI left: read / use / discard go through runCommand and never show server words.
import { describe, it, expect, vi, beforeEach } from 'vitest'

const call = vi.hoisted(() => vi.fn())
vi.mock('firebase/functions', () => ({ getFunctions: () => ({}), httpsCallable: () => (...a: unknown[]) => call(...a) }))
vi.mock('firebase/firestore', () => ({ collection: vi.fn(), doc: vi.fn(), getDoc: vi.fn(), getDocs: vi.fn(), limit: vi.fn(), orderBy: vi.fn(), query: vi.fn(), where: vi.fn() }))
vi.mock('@/lib/firebase', () => ({ db: {} }))
vi.mock('@/app/features/activity/services/undoService', () => ({ newIdempotencyKey: () => 'k' }))

import { discardAiDraft, readAiDraft, claimAiDraft } from '../conversationsService'

beforeEach(() => call.mockReset())
const sent = () => call.mock.calls[0]![0] as { command: string; target: unknown; args: unknown }

describe('readAiDraft', () => {
  it('asks asistente.aiDraftUse op read on the conversation', async () => {
    call.mockResolvedValue({ data: { status: 'ok', result: 'ok', draft: { id: 'd1', text: 'Hola', provider: 'chatgpt', mode: 'preparar' } } })
    const r = await readAiDraft('me', 'c1')
    expect(sent()).toMatchObject({ command: 'asistente.aiDraftUse', target: { kind: 'conversation', id: 'c1' }, args: { op: 'read' } })
    expect(r).toEqual({ ok: true, draft: { id: 'd1', text: 'Hola', provider: 'chatgpt', mode: 'preparar' } })
  })
  it('no draft is null; a failed call is not ok', async () => {
    call.mockResolvedValue({ data: { status: 'ok', result: 'ok', draft: null } })
    expect(await readAiDraft('me', 'c1')).toEqual({ ok: true, draft: null })
    call.mockResolvedValue({ data: { status: 'error' } })
    expect(await readAiDraft('me', 'c1')).toEqual({ ok: false })
  })
})

describe('claimAiDraft / discardAiDraft', () => {
  it('use sends draftId + op use and returns the text and url', async () => {
    call.mockResolvedValue({ data: { status: 'ok', result: 'ok', text: 'Hola', phone: '+51', whatsappUrl: 'https://wa.me/51?text=Hola' } })
    const r = await claimAiDraft('me', 'c1', 'd1')
    expect(sent().args).toEqual({ draftId: 'd1', op: 'use' })
    expect(r).toEqual({ ok: true, stale: false, text: 'Hola', whatsappUrl: 'https://wa.me/51?text=Hola' })
  })
  it('stale is reported as stale', async () => {
    call.mockResolvedValue({ data: { status: 'ok', result: 'stale' } })
    expect(await claimAiDraft('me', 'c1', 'd1')).toEqual({ ok: true, stale: true })
  })
  it('discard sends op discard', async () => {
    call.mockResolvedValue({ data: { status: 'ok', result: 'ok' } })
    expect(await discardAiDraft('me', 'c1', 'd1')).toEqual({ ok: true })
    expect(sent().args).toEqual({ draftId: 'd1', op: 'discard' })
  })
  it('a refusal is not ok', async () => {
    call.mockResolvedValue({ data: { status: 'refused', refusal: { code: 'x', message: 'server words' } } })
    expect(await claimAiDraft('me', 'c1', 'd1')).toEqual({ ok: false })
  })
})
