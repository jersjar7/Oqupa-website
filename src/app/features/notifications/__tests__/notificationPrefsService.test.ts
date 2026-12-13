// DISC-19 — Ajustes de notificaciones reads and saves the person's choices
// through `runCommand` (NOT-02, platform spec 13 §4): notificationPrefs.get
// and notificationPrefs.set, target {kind: 'user', id: uid}, as himself, with
// expectedVersion on every save.
import { describe, it, expect, vi, beforeEach } from 'vitest'

const call = vi.hoisted(() => vi.fn())
vi.mock('firebase/functions', () => ({
  getFunctions: vi.fn(() => ({})),
  httpsCallable: vi.fn(() => call),
}))

import {
  PREFS_LOAD_ERROR, PREFS_SAVE_ERROR, getNotificationPrefs, saveKindChoice, saveKindEmail, choiceOf, choicesFor, patchFor,
  CHOICE_LABELS, type KindPrefs,
} from '../notificationPrefsService'

const answer = (data: unknown) => call.mockResolvedValueOnce({ data })
const sent = (n: number) => call.mock.calls[n]![0]

const rawKind = (over: Record<string, unknown> = {}) => ({
  id: 'guardados', label: 'Guardados', hint: 'Bajó de precio', audience: 'buyer', on: true, push: true,
  frequency: 'now', frequencies: ['now', 'daily', 'weekly'], locked: false, keepsRecord: false, ...over,
})
const kind = (over: Partial<KindPrefs> = {}): KindPrefs => ({
  id: 'guardados', label: 'Guardados', hint: 'Bajó de precio', audience: 'buyer', on: true, push: true,
  frequency: 'now', frequencies: ['now', 'daily', 'weekly'], locked: false, keepsRecord: false,
  emailOffered: false, byEmail: false, ...over,
})

beforeEach(() => { call.mockReset() })

describe('notificationPrefs.get', () => {
  it('asks as himself, about himself, with no args', async () => {
    answer({ status: 'ok', version: 3, kinds: [rawKind()] })
    await getNotificationPrefs('me')
    expect(sent(0)).toMatchObject({
      command: 'notificationPrefs.get', accountKey: 'me', target: { kind: 'user', id: 'me' }, args: {},
      client: { app: 'web' },
    })
  })
  it('reads the version and every kind in the server order; drops a malformed kind', async () => {
    answer({ status: 'ok', version: 3, kinds: [rawKind(), { id: 'bad' }, rawKind({ id: 'pagos', label: 'Plan y pagos', locked: true, frequencies: ['now'], audience: 'everyone' })] })
    const out = await getNotificationPrefs('me')
    expect(out.ok).toBe(true)
    if (!out.ok) return
    expect(out.prefs.version).toBe(3)
    expect(out.prefs.kinds.map((k) => k.id)).toEqual(['guardados', 'pagos'])
    expect(out.prefs.kinds[1]).toMatchObject({ locked: true, label: 'Plan y pagos' })
  })
  it('switch off: refused not_available, passed on so the page can say so', async () => {
    answer({ status: 'refused', refusal: { code: 'not_available' } })
    const out = await getNotificationPrefs('me')
    expect(out).toEqual({ ok: false, code: 'not_available', message: PREFS_LOAD_ERROR })
  })
  it('the call fails: the Spanish load error', async () => {
    call.mockRejectedValueOnce(new Error('internal'))
    expect(await getNotificationPrefs('me')).toMatchObject({ ok: false, message: PREFS_LOAD_ERROR })
  })
})

describe('notificationPrefs.set', () => {
  it('saves one kind with the version read, and gets the new version back', async () => {
    answer({ status: 'applied', version: 4, eventId: 'e1' })
    const out = await saveKindChoice('me', 'guardados', 'daily', 3, 'key-1')
    expect(sent(0)).toMatchObject({
      command: 'notificationPrefs.set', accountKey: 'me', target: { kind: 'user', id: 'me' },
      args: { kinds: { guardados: { on: true, push: true, frequency: 'daily' } } },
      expectedVersion: 3, idempotencyKey: 'key-1',
    })
    expect(out).toEqual({ ok: true, version: 4 })
  })
  it('stale: passed on with the server code', async () => {
    answer({ status: 'refused', refusal: { code: 'stale' } })
    expect(await saveKindChoice('me', 'guardados', 'off', 3, 'k')).toMatchObject({ ok: false, code: 'stale' })
  })
  it("the server's Spanish refusal is shown as it is", async () => {
    answer({ status: 'refused', refusal: { code: 'invalid', message: 'Estos avisos no se pueden apagar.' } })
    expect(await saveKindChoice('me', 'pagos', 'off', 3, 'k')).toMatchObject({ message: 'Estos avisos no se pueden apagar.' })
  })
  it('the call fails: the Spanish save error', async () => {
    call.mockRejectedValueOnce(new Error('x'))
    expect(await saveKindChoice('me', 'guardados', 'now', 1, 'k')).toMatchObject({ message: PREFS_SAVE_ERROR })
  })
})

describe('one choice per kind', () => {
  it('the words', () => {
    expect(CHOICE_LABELS).toEqual({
      now: 'Al momento', daily: '1 vez al día', weekly: '1 vez a la semana',
      bell: 'Sin avisos al celular', off: 'Apagadas',
    })
  })
  it('reads off, bell-only, or the frequency', () => {
    expect(choiceOf(kind({ on: false }))).toBe('off')
    expect(choiceOf(kind({ push: false }))).toBe('bell')
    expect(choiceOf(kind({ frequency: 'weekly' }))).toBe('weekly')
  })
  it('offers the kind’s own frequencies, then bell-only and off', () => {
    expect(choicesFor(kind())).toEqual(['now', 'daily', 'weekly', 'bell', 'off'])
    expect(choicesFor(kind({ frequencies: ['now', 'weekly'] }))).toEqual(['now', 'weekly', 'bell', 'off'])
  })
  it('a kind that always keeps its record (la asistente, Tu IA) cannot be switched off', () => {
    expect(choicesFor(kind({ keepsRecord: true, frequencies: ['now'] }))).toEqual(['now', 'bell'])
  })
  it('a locked kind offers nothing', () => {
    expect(choicesFor(kind({ locked: true }))).toEqual([])
  })
  it('what each choice saves', () => {
    expect(patchFor('off')).toEqual({ on: false })
    expect(patchFor('bell')).toEqual({ on: true, push: false })
    expect(patchFor('weekly')).toEqual({ on: true, push: true, frequency: 'weekly' })
  })
})

describe('También por correo', () => {
  it('offered only where the server says the email is optional', async () => {
    answer({ status: 'ok', version: 3, kinds: [
      rawKind({ id: 'oportunidades', emailMode: 'optional', byEmail: true }),
      rawKind({ id: 'pagos', emailMode: 'always', byEmail: true }),
      rawKind({ id: 'guardados', emailMode: 'none', byEmail: false }),
      rawKind({ id: 'sinCampo' }),
      rawKind({ id: 'bloqueada', emailMode: 'optional', locked: true, byEmail: true }),
    ] })
    const out = await getNotificationPrefs('me')
    if (!out.ok) throw new Error('x')
    expect(out.prefs.kinds.map((k) => [k.id, k.emailOffered, k.byEmail])).toEqual([
      ['oportunidades', true, true], ['pagos', false, true], ['guardados', false, false],
      ['sinCampo', false, false], ['bloqueada', false, true],
    ])
  })
  it('saves byEmail alone, with the version read', async () => {
    answer({ status: 'applied', version: 5, eventId: 'e1' })
    const out = await saveKindEmail('me', 'oportunidades', false, 4, 'key-2')
    expect(sent(0)).toMatchObject({
      command: 'notificationPrefs.set', accountKey: 'me', target: { kind: 'user', id: 'me' },
      args: { kinds: { oportunidades: { byEmail: false } } }, expectedVersion: 4, idempotencyKey: 'key-2',
    })
    expect(out).toEqual({ ok: true, version: 5 })
  })
})
