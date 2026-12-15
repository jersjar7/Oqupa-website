// PUB-32: the words of «WhatsApp de asesores · salud» (concept M17).
import { describe, it, expect } from 'vitest'
import { altasWord, connectionWord, lastReplyWord, pausedUntil, usageOf } from '../whatsapp/healthWords'

const base = { connected: true, atRisk: false, daysSinceOwnMessage: 1, daysSinceUse: 1, disconnected: null }

describe('healthWords', () => {
  it('¿Conectado?: No (red), Sí · por desconectarse, Sí', () => {
    expect(connectionWord({ connected: false, atRisk: false })).toEqual({ tone: 'off', text: 'No' })
    expect(connectionWord({ connected: true, atRisk: true })).toEqual({ tone: 'risk', text: 'Sí · por desconectarse' })
    expect(connectionWord({ connected: true, atRisk: false })).toEqual({ tone: 'ok', text: 'Sí' })
  })

  it('his own last reply, in days', () => {
    expect(lastReplyWord({ ...base, daysSinceOwnMessage: 0 })).toBe('Hoy')
    expect(lastReplyWord({ ...base, daysSinceOwnMessage: 1 })).toBe('Ayer')
    expect(lastReplyWord({ ...base, daysSinceOwnMessage: 11 })).toBe('Hace 11 días')
    expect(lastReplyWord({ ...base, daysSinceOwnMessage: null, daysSinceUse: 4 })).toBe('Aún no escribe · conectado hace 4 días')
    expect(lastReplyWord({ ...base, daysSinceOwnMessage: null, daysSinceUse: 0 })).toBe('Aún no escribe')
  })

  it('disconnected: who let go, and when', () => {
    const off = { ...base, connected: false, daysSinceOwnMessage: null, daysSinceUse: null }
    expect(lastReplyWord({ ...off, disconnected: { by: 'meta', inactivity: true, daysAgo: 2 } })).toBe('Meta lo desconectó por falta de uso hace 2 días')
    expect(lastReplyWord({ ...off, disconnected: { by: 'meta', inactivity: false, daysAgo: 0 } })).toBe('Meta lo desconectó hoy')
    expect(lastReplyWord({ ...off, disconnected: { by: 'asesor', inactivity: false, daysAgo: 1 } })).toBe('Se desconectó él ayer')
    expect(lastReplyWord({ ...off, disconnected: null })).toBe('Meta lo desconectó')
  })

  it('messages of 950: green, amber from 900, red at the cap or paused', () => {
    expect(usageOf({ messagesThisMonth: 640, cap: 950, paused: false })).toMatchObject({ text: '640 de 950', tone: 'ok' })
    expect(usageOf({ messagesThisMonth: 918, cap: 950, paused: false })).toMatchObject({ tone: 'near' })
    expect(usageOf({ messagesThisMonth: 950, cap: 950, paused: true })).toMatchObject({ tone: 'full', fill: 1 })
    expect(usageOf({ messagesThisMonth: 12, cap: 950, paused: true })?.tone).toBe('full')
    expect(usageOf({ messagesThisMonth: null, cap: 950, paused: false })).toBeNull()
  })

  it('the pause lasts until the 1st of next month', () => {
    expect(pausedUntil('2026-12')).toBe('En pausa hasta el 1 de enero')
    expect(pausedUntil('2027-01')).toBe('En pausa hasta el 1 de febrero')
    expect(pausedUntil(null)).toBe('En pausa hasta el día 1')
  })

  it('«Altas esta semana: 4 de 10», only when the server sends it', () => {
    expect(altasWord({ newThisWeek: 4, newLimit: 10 })).toEqual({ text: 'Altas esta semana: 4 de 10', full: false })
    expect(altasWord({ newThisWeek: 10, newLimit: 10 })?.full).toBe(true)
    expect(altasWord({})).toBeNull()
  })
})
