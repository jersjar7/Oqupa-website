// @vitest-environment jsdom
// ASI-11 — the set-up's server envelope and its reading of the answer, its
// words (the app's, ASI-05) and where it stands (the app's progress rule).
import { describe, it, expect, vi, beforeEach } from 'vitest'

const call = vi.hoisted(() => vi.fn())
vi.mock('firebase/functions', () => ({ getFunctions: vi.fn(() => ({})), httpsCallable: vi.fn(() => call) }))

import {
  finishSetup, giveConsent, isGone, parseSettings, prefsPatch, readSettings, saveSettings, LOAD_ERROR, SAVE_ERROR,
} from '../setupService'
import {
  draftsUntil, firstMessage, followSaid, maskPhone, quietSaid, readyTitle, reportSaid, storeLink, COPY,
} from '../setupWords'
import { nextStep, numberOf, progressOf, readMemory, writeMemory, CALENDAR_UNAVAILABLE, NO_MEMORY, WHATSAPP_UNAVAILABLE } from '../setupProgress'

const HASH = 'a'.repeat(64)
const settingsView = (over: Record<string, unknown> = {}) => ({
  state: 'not_set_up', draftsOnlyUntil: null, setupCompleted: false, consent: { current: false }, introduceAs: 'la',
  buyerRegister: 'de usted', preferences: { quietHours: null, morningReport: null, quietBuyerFollowUp: null }, version: 3,
  drafts: { pending: 0 },
  terms: {
    version: 'as12-2026-12-provisional', textHash: HASH, marker: 'TEXTO LEGAL PROVISIONAL', title: 'Términos de la asistente',
    intro: [{ type: 'p', text: 'Intro.' }], sections: [{ heading: '1. Partes', blocks: [{ type: 'ul', items: ['Oqupa LLC'] }] }],
    subprocessors: ['Anthropic'],
  },
  ...over,
})

beforeEach(() => { call.mockReset(); window.localStorage.clear() })

describe('setupService', () => {
  it('speaks asistente.settings through runCommand, on himself, from the web', async () => {
    call.mockResolvedValueOnce({ data: { status: 'ok', result: 'ok', settings: settingsView() } })
    const out = await readSettings('u1')
    expect(out.ok).toBe(true)
    expect(call).toHaveBeenCalledWith(expect.objectContaining({
      command: 'asistente.settings', accountKey: 'u1', target: { kind: 'user', id: 'u1' }, args: { op: 'read' }, client: { app: 'web' },
    }))
    expect(typeof call.mock.calls[0]![0].idempotencyKey).toBe('string')
    expect(call.mock.calls[0]![0]).not.toHaveProperty('expectedVersion')
  })

  it('consent sends the version and hash it showed; save sends expectedVersion; finish', async () => {
    call.mockResolvedValue({ data: { status: 'ok', result: 'accepted', settings: settingsView() } })
    await giveConsent('u1', { version: 'v1', textHash: HASH })
    expect(call.mock.calls[0]![0].args).toEqual({ op: 'consent', version: 'v1', textHash: HASH })
    await saveSettings('u1', { introduceAs: 'el' }, 7)
    expect(call.mock.calls[1]![0]).toMatchObject({ args: { op: 'save', patch: { introduceAs: 'el' } }, expectedVersion: 7 })
    await finishSetup('u1')
    expect(call.mock.calls[2]![0].args).toEqual({ op: 'finish' })
  })

  it('refusals keep the server\'s code and Spanish line; a failure is ours', async () => {
    call.mockResolvedValueOnce({ data: { status: 'refused', refusal: { code: 'plan', message: 'Tu plan no incluye la asistente.' } } })
    expect(await readSettings('u1')).toEqual({ ok: false, code: 'plan', message: 'Tu plan no incluye la asistente.' })
    call.mockRejectedValueOnce(new Error('network'))
    expect(await readSettings('u1')).toEqual({ ok: false, code: 'error', message: LOAD_ERROR })
    call.mockResolvedValueOnce({ data: { status: 'ok', settings: { nope: true } } })
    expect(await finishSetup('u1')).toEqual({ ok: false, code: 'error', message: SAVE_ERROR })
    expect(isGone('plan') && isGone('not_available') && isGone('forbidden')).toBe(true)
    expect(isGone('error') || isGone('invalid')).toBe(false)
  })

  it('reads the view as the app does, falling to the safe value', () => {
    const s = parseSettings({ settings: settingsView({
      state: 'weird', consent: { current: true }, introduceAs: 'el', setupCompleted: true, version: 9,
      draftsOnlyUntil: '2026-12-21T15:00:00.000Z',
      preferences: { quietHours: { start: '22:00', end: '07:00' }, morningReport: { enabled: true, time: '08:00' }, quietBuyerFollowUp: { enabled: false } },
    }) })!
    expect(s).toMatchObject({
      state: 'not_set_up', consentCurrent: true, introduceAs: 'el', setupCompleted: true, version: 9,
      quietHours: { start: '22:00', end: '07:00' }, morningReport: { enabled: true, time: '08:00' }, followUp: false,
    })
    expect(s.terms.marker).toBe('TEXTO LEGAL PROVISIONAL')
    expect(s.terms.sections[0]!.blocks[0]).toEqual({ type: 'ul', items: ['Oqupa LLC'] })
    expect(parseSettings({ settings: settingsView({ preferences: { quietHours: { start: '25:00', end: '07:00' } } }) })!.quietHours).toBeNull()
    expect(parseSettings({ settings: settingsView({ terms: { version: 'v' } }) })).toBeNull()
  })

  it('the three answers go in one patch, the app\'s shape', () => {
    expect(prefsPatch({ start: '22:00', end: '07:00' }, null, true)).toEqual({
      preferences: {
        quietHours: { start: '22:00', end: '07:00' },
        morningReport: { enabled: false, time: null },
        quietBuyerFollowUp: { enabled: true },
      },
    })
    expect(prefsPatch(null, '08:00', false).preferences).toMatchObject({ quietHours: null, morningReport: { enabled: true, time: '08:00' } })
  })
})

describe('setupWords — the app\'s words', () => {
  it('the first message, la and el', () => {
    expect(firstMessage('la', 'Carla Zapata')).toBe('Hola, soy la asistente virtual de Carla Zapata. Le ayudo con datos de los inmuebles, fotos y visitas. Si prefiere hablar con Carla, escriba «asesor».')
    expect(firstMessage('el', 'Carla Zapata')).toContain('soy el asistente virtual de Carla Zapata')
    expect(firstMessage('la', '  ')).toContain('de su asesor')
  })

  it('never the whole number on screen', () => {
    expect(maskPhone('+51 900 000 104')).toBe('+51 900 *** 104')
    expect(maskPhone('+51900000104')).toBe('+51 900 *** 104')
    expect(maskPhone('123')).toBe('***')
  })

  it('read-backs, ready, drafts date on Piura\'s clock', () => {
    expect(quietSaid({ start: '22:00', end: '07:00' })).toBe('No te escribo de 22:00 a 07:00.')
    expect(quietSaid(null)).toBe('Te escribo a cualquier hora.')
    expect(reportSaid('08:00')).toBe('Te mando el resumen a las 08:00.')
    expect(reportSaid(null)).toBe('No te mando el resumen de la mañana.')
    expect(followSaid(true)).toBe('Si un comprador deja de responder, le escribo una vez más.')
    expect(readyTitle('la')).toBe('Tu asistente está lista')
    expect(readyTitle('el')).toBe('Tu asistente está listo')
    // 04:00 UTC on the 22nd is still the 21st in Piura.
    expect(draftsUntil('2026-12-22T04:00:00Z')).toBe('Borradores hasta el 21 de diciembre')
  })

  it('the consent names the three companies and has one button, no checkbox', () => {
    expect(COPY.companies.map(([n]) => n)).toEqual(['Anthropic (Claude)', 'Meta', 'OpenAI'])
    expect(COPY.accept).toBe('ACEPTO Y AUTORIZO')
  })

  it('WhatsApp Business from the right store', () => {
    expect(storeLink('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)')).toBe(COPY.iosStore)
    expect(storeLink('Mozilla/5.0 (Linux; Android 14)')).toBe(COPY.androidStore)
  })
})

describe('setupProgress — the app\'s rule', () => {
  const base = { setupCompleted: false, morningReport: null, followUp: null }
  const wa = { available: true, connected: false, phoneDisplay: null }
  const cal = { state: 'not_connected' as const, email: null }

  it('five steps when everything is offered; the first not done is next', () => {
    const p = progressOf({ settings: base, whatsapp: wa, calendar: cal, hasHours: false, hoursOffered: true, memory: NO_MEMORY })
    expect(p.steps).toEqual(['whatsapp', 'calendar', 'hours', 'prefs', 'introduce'])
    expect(nextStep(p)).toBe('whatsapp')
    expect(numberOf(p, 'hours')).toBe(3)
  })

  it('a step the server does not offer is left out and not counted', () => {
    const p = progressOf({ settings: base, whatsapp: WHATSAPP_UNAVAILABLE, calendar: CALENDAR_UNAVAILABLE, hasHours: false, hoursOffered: true, memory: NO_MEMORY })
    expect(p.steps).toEqual(['hours', 'prefs', 'introduce'])
    expect(numberOf(p, 'hours')).toBe(1)
  })

  it('done: connected, skipped, saved; SEGUIR returns to the first one left', () => {
    const p = progressOf({
      settings: { ...base, morningReport: { enabled: true, time: '08:00' }, followUp: true },
      whatsapp: { ...wa, connected: true }, calendar: cal, hasHours: true, hoursOffered: true,
      memory: { calendarSkipped: true, hoursSkipped: false },
    })
    expect(nextStep(p)).toBe('introduce')
  })

  it('the skips are remembered per account in this browser', () => {
    writeMemory('u1', { calendarSkipped: true, hoursSkipped: false })
    expect(readMemory('u1')).toEqual({ calendarSkipped: true, hoursSkipped: false })
    expect(readMemory('u2')).toEqual(NO_MEMORY)
    window.localStorage.setItem('oqupa.asistenteSetup.u3', '{bad')
    expect(readMemory('u3')).toEqual(NO_MEMORY)
  })
})
