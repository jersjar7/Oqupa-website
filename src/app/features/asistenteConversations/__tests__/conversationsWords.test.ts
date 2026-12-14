// ASI-13 — Conversaciones on oqupa.com: the rules, the same as the app's
// ASI-07 (asistente_conversations.dart). Every case here mirrors one the app
// decides, so the website reads like the app.
import { describe, it, expect } from 'vitest'
import {
  buildList, convState, filterRows, latestNotice, lastWrote, maskedPhone, messageList, need, rowLine, whatsappUrl,
  windowOpen, wroteLabel, clock, chatName, COPY, filterLabel, quietPillBefore,
} from '../conversationsWords'

// Monday 14 dic 2026, 10:00 in Lima.
const NOW = Date.parse('2026-12-14T15:00:00Z')
const H = 3_600_000
const ago = (h: number) => NOW - h * H

const chat = (over: Record<string, unknown> = {}): Record<string, unknown> => ({
  asesorUid: 'me', responder: 'asistente',
  buyer: { waId: '51900000001', phone: '+51900000001', profileName: 'Rosa Díaz' },
  lastMessageAt: ago(0.1), lastBuyerMessageAt: ago(0.1), lastBuyerWroteAt: ago(0.1),
  ...over,
})

describe('the 24 hours', () => {
  it('counts from the earlier of when he wrote and when it arrived', () => {
    expect(lastWrote(chat({ lastBuyerWroteAt: ago(3), lastBuyerMessageAt: ago(2) }))).toBe(ago(3))
    expect(lastWrote(chat({ lastBuyerWroteAt: null }))).toBe(ago(0.1))
  })
  it('is open under 24 hours and closed from then', () => {
    expect(windowOpen(chat({ lastBuyerWroteAt: ago(23.9), lastBuyerMessageAt: ago(23.9) }), NOW)).toBe(true)
    expect(windowOpen(chat({ lastBuyerWroteAt: ago(24), lastBuyerMessageAt: ago(24) }), NOW)).toBe(false)
    expect(windowOpen(chat({ lastBuyerWroteAt: null, lastBuyerMessageAt: null }), NOW)).toBe(false)
  })
})

describe('the buyer', () => {
  it('names him, or «Comprador»', () => {
    expect(chatName(chat())).toBe('Rosa Díaz')
    expect(chatName(chat({ buyer: { profileName: '   ' } }))).toBe('Comprador')
  })
  it('opens his WhatsApp at the chat; never for a simulated chat', () => {
    expect(whatsappUrl(chat())).toBe('https://wa.me/51900000001')
    expect(whatsappUrl(chat({ simulated: true }))).toBeNull()
    expect(whatsappUrl(chat({ buyer: { phone: '123' } }))).toBeNull()
  })
  it('masks the number', () => {
    expect(maskedPhone(chat({ buyer: { phone: '+51945123218' } }))).toBe('+51 945 *** 218')
    expect(maskedPhone(chat({ buyer: { phone: '+12025550143' } }))).toBe('+12025 *** 143')
  })
})

describe('who answers', () => {
  it('a pending hand-off he has not written to since', () => {
    const c = chat({ responder: 'asesor', handback: { id: 'h1', kind: 'handoff', pendingSince: ago(1), seq: 1 } })
    expect(need(c)).toBe('handoff')
    expect(convState(c, { now: NOW })).toBe('needsYou')
    // He wrote from his WhatsApp after it: answered.
    expect(need({ ...c, lastAsesorEchoAt: ago(0.5) })).toBeNull()
    expect(convState({ ...c, lastAsesorEchoAt: ago(0.5) }, { now: NOW })).toBe('mine')
  })
  it('a hand-back answered by message order', () => {
    const c = chat({ responder: 'asesor', asesorSeenSeq: 1, handback: { id: 'h2', kind: 'handback', pendingSince: ago(1), seq: 2 } })
    expect(convState(c, { now: NOW })).toBe('wroteAgain')
    expect(convState({ ...c, asesorSeenSeq: 2 }, { now: NOW })).toBe('mine')
    expect(convState({ ...c, handback: { ...(c.handback as object), answeredAt: ago(0.2) } }, { now: NOW })).toBe('mine')
  })
  it('precedence: simulated, blocked, needs, left for him, his, paused, 24 h, hers', () => {
    expect(convState(chat({ simulated: true, blocked: { at: ago(1) } }), { now: NOW })).toBe('simulated')
    expect(convState(chat({ blocked: { at: ago(1) }, handback: { kind: 'handoff', pendingSince: ago(1) } }), { now: NOW })).toBe('blocked')
    expect(convState(chat({ lastBuyerWroteAt: ago(30), lastBuyerMessageAt: ago(30) }), { now: NOW, leftNotice: true })).toBe('leftForYou')
    expect(convState(chat({ responder: 'asesor' }), { now: NOW, herStopped: true })).toBe('mine')
    expect(convState(chat(), { now: NOW, herStopped: true })).toBe('herPaused')
    expect(convState(chat({ lastBuyerWroteAt: ago(30), lastBuyerMessageAt: ago(30) }), { now: NOW })).toBe('windowClosed')
    expect(convState(chat(), { now: NOW })).toBe('hers')
  })
})

describe('the list', () => {
  const docs: [string, Record<string, unknown>][] = [
    ['a', chat({ lastMessageAt: ago(2) })],
    ['b', chat({ lastMessageAt: ago(1), responder: 'asesor', handback: { kind: 'handoff', pendingSince: ago(1) } })],
    ['c', chat({ lastMessageAt: ago(3), responder: 'asesor' })],
    ['d', chat({ lastMessageAt: ago(5), blocked: { at: ago(4) } })],
    ['e', chat({ lastMessageAt: ago(30), lastBuyerWroteAt: ago(30), lastBuyerMessageAt: ago(30) })],
    ['f', chat({ lastMessageAt: null, createdAt: null })],
    ['g', chat({ lastMessageAt: ago(0.5), simulated: true, lastBuyerWroteAt: ago(30), lastBuyerMessageAt: ago(30) })],
  ]
  it('newest first, without a chat that has no time', () => {
    expect(buildList(docs, { now: NOW }).map((r) => r.id)).toEqual(['g', 'b', 'a', 'c', 'd', 'e'])
  })
  it('a simulated chat reads as hers in the list, even past 24 h', () => {
    expect(buildList(docs, { now: NOW }).find((r) => r.id === 'g')!.state).toBe('hers')
  })
  it('Te necesitan and Respondes tú', () => {
    const rows = buildList(docs, { now: NOW })
    expect(filterRows(rows, 'needs').map((r) => r.id)).toEqual(['b'])
    expect(filterRows(rows, 'mine').map((r) => r.id)).toEqual(['c', 'e'])
    expect(filterRows(rows, 'all')).toHaveLength(6)
    expect(filterLabel('needs', 1)).toBe('Te necesitan 1')
    expect(filterLabel('mine', 2)).toBe('Respondes tú 2')
    expect(filterLabel('all', 6)).toBe('Todas')
  })
  it("the row's line: Hoy's words", () => {
    expect(rowLine('needsYou')).toBe('Quiere hablar contigo')
    expect(rowLine('wroteAgain')).toBe('Te escribió de nuevo')
    expect(rowLine('leftForYou')).toBe('Respóndele tú')
    expect(rowLine('hers')).toBe('Atiende tu asistente')
    expect(rowLine('hers', true)).toBe('Te prepara la respuesta')
    expect(rowLine('blocked')).toBe('Número bloqueado')
    expect(rowLine('windowClosed')).toBe('Respondes tú')
    expect(rowLine('herPaused')).toBe('Respondes tú')
  })
})

describe("Oqupa's copy of the chat", () => {
  it('shows only what the buyer saw, oldest first', () => {
    const list = messageList([
      ['m3', { author: 'asesor_echo', type: 'text', text: 'Te llamo', at: ago(1) }],
      ['m1', { author: 'buyer', type: 'text', text: 'Hola', at: ago(3) }],
      ['m2', { author: 'asistente', type: 'text', text: 'Hola, Rosa', at: ago(2), sendState: 'sent' }],
      ['m4', { author: 'asistente', type: 'text', text: 'cancelada', at: ago(0.9), sendState: 'cancelled' }],
      ['m5', { author: 'asistente', type: 'text', text: 'borrador', at: ago(0.8) }],
      ['m6', { author: 'system', type: 'text', text: 'x', at: ago(0.7) }],
      ['m7', { author: 'buyer', type: 'voice', transcript: 'Para comprar', at: ago(0.6) }],
      ['m8', { author: 'buyer', type: 'image', at: ago(0.5) }],
      ['m9', { author: 'buyer', type: 'text', text: '', at: ago(0.4) }],
    ])
    expect(list.map((m) => m.id)).toEqual(['m1', 'm2', 'm3', 'm7', 'm8'])
    expect(list[3]!.text).toBe('Para comprar')
    expect(list[4]!.preview).toBe('Foto')
  })
  it('the pill goes before his first WhatsApp message after any of hers', () => {
    const list = messageList([
      ['a', { author: 'buyer', type: 'text', text: 'Hola', at: ago(5) }],
      ['b', { author: 'asesor_echo', type: 'text', text: 'Yo antes', at: ago(4.5) }],
      ['c', { author: 'asistente', type: 'text', text: 'Hola', at: ago(4), sendState: 'sent' }],
      ['d', { author: 'asesor_echo', type: 'text', text: 'Yo', at: ago(3) }],
      ['e', { author: 'asesor_echo', type: 'text', text: 'Yo otra vez', at: ago(2) }],
    ])
    expect(quietPillBefore(list)).toEqual(new Set(['d']))
  })
  it('her words left for him: the newest notice, or the one a notice named', () => {
    const docs: [string, Record<string, unknown>][] = [
      ['wa1', { at: ago(5), parts: { x: { text: 'Primero', turnSeq: 1, pos: 0 } } }],
      ['wa2', { at: ago(1), parts: { y: { text: 'Segundo', turnSeq: 2, pos: 1 }, z: { text: 'Hola', turnSeq: 2, pos: 0 } } }],
      ['bad id', { at: ago(0.5) }],
    ]
    expect(latestNotice(docs)).toEqual({ id: 'wa2', at: ago(1), text: 'Hola\n\nSegundo' })
    expect(latestNotice(docs, 'wa1')!.id).toBe('wa1')
    expect(latestNotice([])).toBeNull()
  })
})

describe('times, Lima', () => {
  it('«hoy 9:20», «ayer», «lun 7 dic»', () => {
    expect(wroteLabel(Date.parse('2026-12-14T14:20:00Z'), NOW)).toBe('hoy 9:20')
    expect(wroteLabel(Date.parse('2026-12-13T20:00:00Z'), NOW)).toBe('ayer')
    expect(wroteLabel(Date.parse('2026-12-07T20:00:00Z'), NOW)).toBe('lun 7 dic')
    expect(clock(Date.parse('2026-12-14T14:05:00Z'))).toBe('9:05')
  })
})

describe('the words are the app’s', () => {
  it('no reply box, no Responder yo', () => {
    const all = JSON.stringify(COPY)
    expect(all).not.toMatch(/Responder yo/i)
    expect(COPY.hersLine).toBe('Si escribes tú en WhatsApp, ella se calla aquí')
    expect(COPY.youWroteShe).toBe('Escribiste tú · tu asistente se calla')
  })
})
