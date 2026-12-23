import { describe, it, expect } from 'vitest'
import { aiDraftChip, aiDraftPointer, aiModeWord, aiProviderName, buildList, COPY } from '../conversationsWords'

describe('IA-36 words', () => {
  it('provider names', () => {
    expect(aiProviderName('chatgpt')).toBe('ChatGPT')
    expect(aiProviderName('claude')).toBe('Claude')
    expect(aiProviderName('otra')).toBe('Tu IA')
    expect(aiProviderName(undefined)).toBe('Tu IA')
  })
  it('mode word', () => {
    expect(aiModeWord('preparar')).toBe('Preparar')
    expect(aiModeWord('ejecutar')).toBe('Ejecutar')
  })
  it('card words', () => {
    expect(COPY.aiDraftTitle('chatgpt')).toBe('ChatGPT preparó un borrador')
    expect(COPY.aiDraftWarn('chatgpt')).toBe('Debes revisarlo. ChatGPT no sabe si lo aceptan.')
    expect(COPY.aiPermitTitle('preparar')).toBe('Mensajes y visitas · Preparar')
    expect(COPY.aiPermitLine('claude')).toBe('Permiso que le diste a Claude')
    expect(aiDraftChip('chatgpt')).toBe('Borrador de ChatGPT')
  })
  it('the pointer, and the list row carries it (not on a simulated chat)', () => {
    expect(aiDraftPointer({})).toBeNull()
    expect(aiDraftPointer({ aiDraft: { id: 'd', provider: 'chatgpt', at: 1 } })).toEqual({ provider: 'chatgpt' })
    const c = { asesorUid: 'me', responder: 'asistente', lastMessageAt: 5, aiDraft: { id: 'd', provider: 'chatgpt', at: 1 } }
    const rows = buildList([['a', c], ['b', { ...c, simulated: true }], ['c', { ...c, aiDraft: null }]], { now: 10 })
    expect(Object.fromEntries(rows.map((r) => [r.id, r.aiDraft ?? null]))).toEqual({ a: 'chatgpt', b: null, c: null })
  })
})
