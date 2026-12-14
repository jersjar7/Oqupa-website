// ASI-15 — the server half: every call is in the company's own account, and
// only the typed fields survive (a stray buyer field would never be drawn).
import { describe, it, expect, vi, beforeEach } from 'vitest'

const fx = vi.hoisted(() => ({ call: vi.fn(), offline: false }))
vi.mock('firebase/functions', () => ({
  getFunctions: () => ({}),
  httpsCallable: () => async (payload: unknown) => { if (fx.offline) throw new Error('offline'); return fx.call(payload) },
}))
vi.mock('@/app/features/activity/services/undoService', () => ({ newIdempotencyKey: () => 'key-0000000000000001' }))

import { parseTeam, parseUsage, pauseAll, readTeam, remindMember, switchMember, isGone } from '../teamService'
import { COPY, dayLabels, hoursRows, remindToast, stateLabel, titleLine, weekSub } from '../teamWords'

const MEMBER = {
  uid: 'jorge', name: 'Jorge Morales', photoKey: null, you: false, state: 'whatsapp_off', enabled: true, canSwitch: true,
  whatsapp: { state: 'disconnected', phone: '+51 900 *** 106' }, calendar: { state: 'connected' },
  week: { conversations: 9, visits: 2, visitsByAsistente: 1, waiting: 1, handedOff: 2, visitsChanged: 0 },
  hours: { mon: [{ from: '16:00', to: '19:00' }] }, remind: { kind: 'disconnected', sentToday: false },
}
const TEAM = {
  status: 'ok', inmobiliaria: { name: 'Sol del Norte' }, week: { from: '2026-12-14', to: '2026-12-20' }, paused: false,
  totals: { members: 5, withAsistente: 4, conversations: 46, visits: 16, visitsByAsistente: 12, waiting: 4 },
  members: [MEMBER], truncated: false,
}

beforeEach(() => { fx.call.mockReset(); fx.offline = false })

describe('calls', () => {
  it('reads in the company account, the inmobiliaria as the target', async () => {
    fx.call.mockResolvedValue({ data: TEAM })
    const out = await readTeam('sol01')
    expect(fx.call).toHaveBeenCalledWith(expect.objectContaining({
      command: 'asistente.team', accountKey: 'inm_sol01', target: { kind: 'inmobiliaria', id: 'sol01' }, args: {}, client: { app: 'web' },
    }))
    expect(out.ok && out.value.members[0]!.name).toBe('Jorge Morales')
  })
  it('switch, pause and remind send exactly their args; the address is never the client\'s', async () => {
    fx.call.mockResolvedValue({ data: { status: 'ok', result: 'turned_off' } })
    expect(await switchMember('sol01', 'jorge', false)).toEqual({ ok: true, value: 'turned_off' })
    expect(fx.call.mock.calls[0]![0]).toMatchObject({ command: 'asistente.teamSwitch', args: { uid: 'jorge', on: false } })
    fx.call.mockResolvedValue({ data: { status: 'ok', result: 'paused' } })
    expect(await pauseAll('sol01', true)).toEqual({ ok: true, value: 'paused' })
    expect(fx.call.mock.calls[1]![0]).toMatchObject({ command: 'asistente.teamPause', args: { paused: true } })
    fx.call.mockResolvedValue({ data: { status: 'ok', result: 'queued' } })
    expect(await remindMember('sol01', 'andrea', 'setup')).toEqual({ ok: true, value: 'queued' })
    expect(fx.call.mock.calls[2]![0]).toMatchObject({ command: 'asistente.teamRemind', args: { uid: 'andrea', kind: 'setup' } })
    expect(Object.keys((fx.call.mock.calls[2]![0] as { args: object }).args).sort()).toEqual(['kind', 'uid'])
  })
  it('a refusal comes back with its code', async () => {
    fx.call.mockResolvedValue({ data: { status: 'refused', refusal: { code: 'forbidden', message: 'No puedes.' } } })
    expect(await readTeam('sol01')).toEqual({ ok: false, code: 'forbidden', message: 'No puedes.' })
  })
  it('a network error is a plain failure', async () => {
    fx.offline = true
    const out = await pauseAll('sol01', true)
    expect(out).toEqual({ ok: false, code: 'error', message: COPY.changeFailed })
    expect(isGone('forbidden')).toBe(true)
    expect(isGone('error')).toBe(false)
  })
})

describe('parsing', () => {
  it('keeps only the typed fields', () => {
    const t = parseTeam({ ...TEAM, members: [{ ...MEMBER, buyer: { name: 'Rosa', phone: '+51911111111' }, email: 'x@y.pe' }] })!
    expect(JSON.stringify(t)).not.toMatch(/Rosa|51911111111|x@y\.pe/)
    expect(t.members[0]!.whatsapp).toEqual({ state: 'disconnected', phone: '+51 900 *** 106' })
    expect(t.members[0]!.hours!.mon).toEqual([{ from: '16:00', to: '19:00' }])
    expect(t.members[0]!.hours!.sat).toEqual([])
  })
  it('an unknown state reads as no asistente; a broken answer is null', () => {
    expect(parseTeam({ ...TEAM, members: [{ ...MEMBER, state: 'weird' }] })!.members[0]!.state).toBe('no_plan')
    expect(parseTeam({ status: 'ok' })).toBeNull()
    expect(parseUsage({ status: 'ok', month: { from: 'x' } })).toBeNull()
  })
  it('usage: a member without la asistente keeps nulls (drawn as —)', () => {
    const u = parseUsage({
      status: 'ok', month: { from: '2026-12-01', to: '2026-12-31' }, totals: { conversations: 1 },
      members: [{ uid: 'luis', name: 'Luis', hasAsistente: false, conversations: null, messages: null }],
      days: [{ date: '2026-12-15', visits: 2 }, { date: 'bad', visits: 1 }],
    })!
    expect(u.members[0]).toMatchObject({ hasAsistente: false, conversations: null, messages: null })
    expect(u.days).toEqual([{ date: '2026-12-15', visits: 2 }])
  })
})

describe('words', () => {
  it('the week line, the hours grouped, the chart labels', () => {
    expect(weekSub('Sol del Norte', '2026-12-14', '2026-12-20')).toBe('Sol del Norte · esta semana, 14 – 20 dic')
    expect(weekSub('', '2026-12-28', '2027-01-03')).toBe('Esta semana, 28 dic – 3 ene')
    const five = [{ from: '16:00', to: '19:00' }]
    expect(hoursRows({ mon: five, tue: five, wed: five, thu: five, fri: five, sat: [{ from: '09:00', to: '13:00' }], sun: [] })).toEqual([
      { days: 'Lunes a viernes', hours: '16:00 – 19:00' }, { days: 'Sábado', hours: '9:00 – 13:00' },
    ])
    expect(hoursRows({ mon: [], tue: [], wed: [], thu: [], fri: [], sat: five, sun: five })).toEqual([{ days: 'Sábado y domingo', hours: '16:00 – 19:00' }])
    expect(hoursRows(null)).toEqual([])
    expect(dayLabels(['2026-12-09', '2026-12-10', '2026-12-15'])).toEqual(['mié 9', 'jue', 'mar 15'])
  })
  it('the reminder toast says what happened', () => {
    expect(remindToast('queued', 'Andrea')).toEqual({ kind: 'done', message: 'Le enviamos un correo a Andrea.' })
    expect(remindToast('duplicate', 'Andrea').kind).toBe('done')
    expect(remindToast('no_address', 'Andrea').kind).toBe('error')
    expect(remindToast('failed', 'Andrea')).toEqual({ kind: 'error', message: COPY.remindFailed })
  })
  it('the title line and the badges', () => {
    expect(titleLine({ members: 5, withAsistente: 4 }, 4, false, false)).toBe('4 de 5 asesores con asistente')
    expect(titleLine({ members: 5, withAsistente: 4 }, 3, true, false)).toBe('3 de 4 asistentes respondiendo')
    expect(titleLine({ members: 5, withAsistente: 4 }, 0, false, true)).toBe('Todas las asistentes en pausa')
    expect(stateLabel('on').text).toBe('Activa')
    expect(stateLabel('team_paused').text).toBe('En pausa')
    expect(stateLabel('whatsapp_off')).toEqual({ text: 'Desconectada', tone: 'alert' })
    expect(stateLabel('off').text).toBe('Apagada')
  })
})
