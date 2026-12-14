// ASI-12 — Mi asistente on oqupa.com: the words and numbers, the same as the
// app's Hoy (ASI-06, asistente_home.dart; spec 06 §5, §16.9) so the website
// reads like the app.
import { describe, it, expect } from 'vitest'
import {
  CAP, usageDocIds, usageOf, levelOf, counterLeft, capPausedLine, statusOf, pausedUntilLine, pauseUntil,
  quietLine, reportLine, followLine, introduceLabel, hoursLine, statusTitle, statusLine, PAUSE_CHOICES, pauseButton,
} from '../mineWords'

// 14 dic 2026, 10:00 in Lima (15:00 UTC), a Monday.
const NOW = Date.parse('2026-12-14T15:00:00Z')
const NBSP = ' '

describe('the four counters of the month (spec 06 §5, §11.9)', () => {
  it('reads his Lima and UTC months, then the simulator’s', () => {
    expect(usageDocIds('u1', NOW)).toEqual(['u1_2026-12', 'u1_utc-2026-12', 'sim_u1_2026-12', 'sim_u1_utc-2026-12'])
  })
  it('on the last evening the UTC month has already turned', () => {
    // 31 dic 20:00 Lima = 1 ene 01:00 UTC.
    expect(usageDocIds('u1', Date.parse('2027-01-01T01:00:00Z'))).toEqual(['u1_2026-12', 'u1_utc-2027-01', 'sim_u1_2026-12', 'sim_u1_utc-2027-01'])
  })
})

describe('Llevas N de 950 (the larger of the two months)', () => {
  it('N is the larger of Lima and UTC; nothing counted is 0', () => {
    expect(usageOf({ lima: { count: 640 }, utc: { count: 655 } }, NOW).count).toBe(655)
    expect(usageOf({}, NOW)).toMatchObject({ count: 0, capPaused: false, test: false })
  })
  it('never above 950, never below 0, ignores a non-number', () => {
    expect(usageOf({ lima: { count: 1200 } }, NOW).count).toBe(CAP)
    expect(usageOf({ lima: { count: -3 }, utc: { count: 'x' } }, NOW).count).toBe(0)
  })
  it('resumes on the 1st of next Lima month', () => {
    expect(usageOf({}, NOW).resumesOn).toEqual({ year: 2027, month: 1 })
    expect(usageOf({}, Date.parse('2026-11-10T15:00:00Z')).resumesOn).toEqual({ year: 2026, month: 12 })
  })
  it('a reply that no longer fitted pauses below 950 (Lima pausedAt)', () => {
    expect(usageOf({ lima: { count: 946, pausedAt: { seconds: 1 } } }, NOW).capPaused).toBe(true)
  })
  it('the simulator’s counter shows only while his own month is empty', () => {
    expect(usageOf({ simLima: { count: 900 } }, NOW)).toMatchObject({ count: 900, test: true })
    expect(usageOf({ lima: { count: 3 }, simLima: { count: 900 } }, NOW)).toMatchObject({ count: 3, test: false })
  })
})

describe('the levels at 700, 900 and 950', () => {
  const at = (n: number) => levelOf(usageOf({ lima: { count: n } }, NOW))
  it('normal, yellow at 700, orange at 900, paused at 950', () => {
    expect(at(699)).toBe('normal')
    expect(at(700)).toBe('warn700')
    expect(at(899)).toBe('warn700')
    expect(at(900)).toBe('warn900')
    expect(at(949)).toBe('warn900')
    expect(at(950)).toBe('paused')
  })
  it('the lines under the counter, as the app', () => {
    expect(counterLeft(usageOf({ lima: { count: 640 } }, NOW))).toBeNull()
    expect(counterLeft(usageOf({ lima: { count: 700 } }, NOW))).toBe('Te quedan 250.')
    expect(counterLeft(usageOf({ lima: { count: 900 } }, NOW))).toBe(`Te quedan 50. Después se pausa hasta el${NBSP}1${NBSP}de${NBSP}enero.`)
    expect(capPausedLine(usageOf({ lima: { count: 950 } }, NOW))).toBe(`Llegó a 950 mensajes. Vuelve el${NBSP}1${NBSP}de${NBSP}enero.`)
    expect(capPausedLine(usageOf({ lima: { count: 946, pausedAt: 1 } }, NOW))).toBe(`Llegó al límite del mes. Vuelve el${NBSP}1${NBSP}de${NBSP}enero.`)
  })
})

const S = (state: string, extra: Record<string, unknown> = {}) => ({ state, draftsOnlyUntil: null, pausedUntil: null, introduceAs: 'la' as const, ...extra }) as never

describe('her state on the card', () => {
  const normal = usageOf({ lima: { count: 10 } }, NOW)
  const capped = usageOf({ lima: { count: 950 } }, NOW)
  it('his own pause wins over the cap; the cap over answering', () => {
    expect(statusOf(S('on'), normal)).toBe('active')
    expect(statusOf(S('drafts_only'), normal)).toBe('drafts')
    expect(statusOf(S('on'), capped)).toBe('capped')
    expect(statusOf(S('paused'), capped)).toBe('paused')
    expect(statusOf(S('vacation'), normal)).toBe('paused')
  })
  it('titles and lines', () => {
    expect(statusTitle(S('on'), 'active', normal, false)).toBe('Respondiendo en tu WhatsApp')
    expect(statusTitle(S('on'), 'active', normal, true)).toBe('Responde, sin ofrecer visitas')
    expect(statusTitle(S('on'), 'capped', capped, false)).toBe(`En pausa hasta el${NBSP}1${NBSP}de${NBSP}enero`)
    expect(statusLine(S('on'), 'capped', NOW)).toBe('Tus compradores te siguen escribiendo en tu WhatsApp Business. Respóndeles tú.')
    expect(statusTitle(S('drafts_only', { draftsOnlyUntil: '2026-12-21T15:00:00Z' }), 'drafts', normal, false)).toBe('Borradores hasta el 21 de diciembre')
    expect(statusLine(S('drafts_only'), 'drafts', NOW)).toBe('Te deja cada respuesta como borrador. Tú la revisas y la envías.')
    expect(statusTitle(S('paused'), 'paused', normal, false)).toBe('En pausa')
    expect(statusLine(S('paused', { pausedUntil: '2026-12-14T16:30:00Z' }), 'paused', NOW)).toBe('Hasta las 11:30 · Mientras, respondes tú.')
  })
})

describe('until when he paused her (as Hoy)', () => {
  it('today, tomorrow, a later day, no end', () => {
    expect(pausedUntilLine('2026-12-14T15:30:00Z', NOW, 'la')).toBe('Hasta las 10:30')
    expect(pausedUntilLine('2026-12-15T12:00:00Z', NOW, 'la')).toBe('Hasta mañana a las 7:00')
    expect(pausedUntilLine('2026-12-21T12:00:00Z', NOW, 'la')).toBe('Hasta el lunes 21 a las 7:00')
    expect(pausedUntilLine(null, NOW, 'la')).toBe('Hasta que la reanudes')
    expect(pausedUntilLine(null, NOW, 'el')).toBe('Hasta que lo reanudes')
  })
})

describe('Pausar: 1 hora, 3 horas, mañana, el lunes', () => {
  it('the four choices and their buttons', () => {
    expect(PAUSE_CHOICES.map((c) => c.title)).toEqual(['1 hora', '3 horas', 'Hasta mañana', 'Hasta el lunes'])
    expect(pauseButton('monday')).toBe('Pausar hasta el lunes')
  })
  it('«mañana» and «el lunes» end when his quiet hours end (08:00 without)', () => {
    expect(pauseUntil('hour', NOW, null)).toBe(NOW + 3_600_000)
    expect(pauseUntil('threeHours', NOW, null)).toBe(NOW + 3 * 3_600_000)
    expect(new Date(pauseUntil('tomorrow', NOW, null)).toISOString()).toBe('2026-12-15T13:00:00.000Z')
    expect(new Date(pauseUntil('tomorrow', NOW, { start: '22:00', end: '07:00' })).toISOString()).toBe('2026-12-15T12:00:00.000Z')
    // From a Monday, «el lunes» is next Monday.
    expect(new Date(pauseUntil('monday', NOW, null)).toISOString()).toBe('2026-12-21T13:00:00.000Z')
    // From a Wednesday, the coming Monday.
    expect(new Date(pauseUntil('monday', Date.parse('2026-12-16T15:00:00Z'), null)).toISOString()).toBe('2026-12-21T13:00:00.000Z')
  })
})

describe('Cómo te ayudo: the same rows as the phone', () => {
  it('values', () => {
    expect(introduceLabel('la')).toBe('la asistente')
    expect(introduceLabel('el')).toBe('el asistente')
    expect(quietLine(null)).toBe('Te escribe a cualquier hora')
    expect(quietLine({ start: '22:00', end: '07:00' })).toBe('De 22:00 a 07:00')
    expect(reportLine(null)).toBe('Sin elegir')
    expect(reportLine({ enabled: true, time: '08:00' })).toBe('Sí, a las 08:00')
    expect(reportLine({ enabled: false, time: null })).toBe('No')
    expect(followLine(null)).toBe('Sin elegir')
    expect(followLine(true)).toBe('Sí')
  })
  it('the visit hours as the days that have some', () => {
    const none = { mon: [], tue: [], wed: [], thu: [], fri: [], sat: [], sun: [] }
    expect(hoursLine(none)).toBe('Aún no tienes horario.')
    expect(hoursLine({ ...none, mon: [{ from: '16:00', to: '19:00' }], sat: [{ from: '09:00', to: '13:00' }] })).toBe('Lun · Sáb')
  })
})
