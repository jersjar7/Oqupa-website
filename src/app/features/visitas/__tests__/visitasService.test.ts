// ASI-02 — the visit commands the website sends through `runCommand`, the
// same envelopes as the app's VisitasGatewayImpl (ASI-01): visit.agenda,
// visitHours.set, visit.offerSlots (for a move: 14 days, 32 slots),
// visit.move, visit.cancel, visit.noticeMessage and visit.reminderMessage.
import { describe, it, expect, vi, beforeEach } from 'vitest'

const call = vi.hoisted(() => vi.fn())
vi.mock('firebase/functions', () => ({
  getFunctions: vi.fn(() => ({})),
  httpsCallable: vi.fn(() => call),
}))

import {
  AGENDA_ERROR, CHANGE_ERROR, HOURS_ERROR, NOTICE_ERROR, cancelVisit, confirmHandover, getAgenda, moveVisit, needsWhoAsked,
  noticeMessage, offerMoveSlots, reminderMessage, saveHours, type AgendaVisit,
} from '../visitasService'

const answer = (data: unknown) => call.mockResolvedValueOnce({ data })
const sent = (n: number) => call.mock.calls[n]![0]

const rawVisit = (over: Record<string, unknown> = {}) => ({
  visitId: 'v1', version: 2, accountKey: 'acct-1', listingId: 'l1', leadId: 'lead-1',
  start: '2026-12-14T15:00:00.000Z', end: '2026-12-14T15:30:00.000Z', local: '2026-12-14 10:00',
  status: 'booked', buyerName: 'Daniel Prueba', bookedVia: 'asistente', bookedAt: '2026-12-12T07:20:00.000Z',
  reminderAt: '2026-12-13T23:00:00.000Z', reminderSentAt: null,
  listing: { title: 'Casa en Castilla', photo: 'property-photos/p/1.webp', active: true, district: 'Castilla', operationType: 'venta', price: 333330, currency: 'PEN', propertyType: 'casa', bedrooms: 3, areaM2: 120 },
  ...over,
})

const v: AgendaVisit = {
  visitId: 'v1', version: 2, accountKey: 'acct-1', listingId: 'l1', leadId: 'lead-1',
  start: '2026-12-14T15:00:00.000Z', end: '2026-12-14T15:30:00.000Z', local: '2026-12-14 10:00',
  buyerName: 'Daniel Prueba', bookedVia: 'asesor', bookedAt: null, reminderAt: null, reminderSentAt: null, handover: null,
  listing: { title: 'Casa', photo: null, active: true, district: null, operationType: null, price: null, currency: null, propertyType: null, bedrooms: null, areaM2: null },
}

beforeEach(() => { call.mockReset() })

describe('visit.agenda', () => {
  it('asks for one week of his own agenda, as himself', async () => {
    answer({ status: 'ok', timezone: 'America/Lima', remindersOn: true, truncated: false, hours: null, visits: [] })
    await getAgenda('me', '2026-12-14')
    expect(sent(0)).toMatchObject({
      command: 'visit.agenda', accountKey: 'me', target: { kind: 'account', id: 'mine' },
      args: { fromDate: '2026-12-14', days: 7 }, client: { app: 'web' },
    })
    expect(typeof sent(0).idempotencyKey).toBe('string')
  })
  it('reads the visits (sorted by start), the hours and the reminder switch; drops a malformed visit', async () => {
    answer({
      status: 'ok', remindersOn: true, truncated: true,
      hours: { weekly: { mon: [{ from: '16:00', to: '19:00' }], tue: [], wed: [], thu: [], fri: [], sat: [], sun: [] }, slotMinutes: 30, bufferMinutes: 0, version: 4 },
      visits: [rawVisit({ visitId: 'late', start: '2026-12-15T15:00:00.000Z', end: '2026-12-15T15:30:00.000Z', local: '2026-12-15 10:00' }), rawVisit(), { visitId: 'bad' }],
    })
    const out = await getAgenda('me', '2026-12-14')
    expect(out.ok).toBe(true)
    if (!out.ok) return
    expect(out.agenda.visits.map((x) => x.visitId)).toEqual(['v1', 'late'])
    expect(out.agenda.visits[0]).toMatchObject({ bookedVia: 'asistente', buyerName: 'Daniel Prueba', reminderAt: '2026-12-13T23:00:00.000Z', listing: { district: 'Castilla', price: 333330 } })
    expect(out.agenda.hours).toMatchObject({ version: 4, weekly: { mon: [{ from: '16:00', to: '19:00' }] } })
    expect(out.agenda).toMatchObject({ remindersOn: true, truncated: true })
  })
  it('an unknown booker reads as the asesor; a missing local time is computed from the start', async () => {
    answer({ status: 'ok', hours: null, visits: [rawVisit({ bookedVia: 'robot', local: undefined })] })
    const out = await getAgenda('me', '2026-12-14')
    if (!out.ok) throw new Error('refused')
    expect(out.agenda.visits[0]).toMatchObject({ bookedVia: 'asesor', local: '2026-12-14 10:00' })
  })
  it('a refusal in the server’s words; not_available kept as its code; a lost request in ours', async () => {
    answer({ status: 'refused', refusal: { code: 'not_available', message: 'No disponible.' } })
    expect(await getAgenda('me', '2026-12-14')).toEqual({ ok: false, code: 'not_available', message: 'No disponible.' })
    call.mockRejectedValueOnce(new Error('offline'))
    expect(await getAgenda('me', '2026-12-14')).toEqual({ ok: false, code: 'error', message: AGENDA_ERROR })
  })
})

describe('visitHours.set', () => {
  it('saves the week with 30-minute visits back to back and the version it was read at', async () => {
    answer({ status: 'applied', version: 5 })
    const weekly = { mon: [{ from: '16:00', to: '19:00' }], tue: [], wed: [], thu: [], fri: [], sat: [], sun: [] }
    const out = await saveHours({ uid: 'me', weekly, expectedVersion: 4, idempotencyKey: 'k1' })
    expect(out).toEqual({ ok: true, version: 5 })
    expect(sent(0)).toMatchObject({
      command: 'visitHours.set', accountKey: 'me', target: { kind: 'user', id: 'me' },
      args: { weekly, slotMinutes: 30, bufferMinutes: 0 }, expectedVersion: 4, idempotencyKey: 'k1',
    })
  })
  it('a stale save comes back as its code', async () => {
    answer({ status: 'refused', refusal: { code: 'stale', message: 'Cambió.' } })
    expect(await saveHours({ uid: 'me', weekly: {}, expectedVersion: 1, idempotencyKey: 'k' })).toMatchObject({ ok: false, code: 'stale' })
    answer({ status: 'applied' })
    expect(await saveHours({ uid: 'me', weekly: {}, expectedVersion: 1, idempotencyKey: 'k' })).toEqual({ ok: false, code: 'error', message: HOURS_ERROR })
  })
})

describe('moving', () => {
  it('asks the visit’s listing for 14 days and 32 slots, for the visit’s lead, in the visit’s account', async () => {
    answer({ status: 'ok', slots: [{ token: 't1', local: '2026-12-15 10:00' }, { token: '', local: 'x' }] })
    const out = await offerMoveSlots(v)
    expect(out).toEqual({ ok: true, slots: [{ token: 't1', local: '2026-12-15 10:00' }] })
    expect(sent(0)).toMatchObject({ command: 'visit.offerSlots', accountKey: 'acct-1', target: { kind: 'listing', id: 'l1' }, args: { leadId: 'lead-1', days: 14, max: 32 } })
    answer({ status: 'ok', slots: [] })
    await offerMoveSlots({ ...v, leadId: null })
    expect(sent(1).args).toEqual({ days: 14, max: 32 })
  })
  it('visit.move carries the token and the version it was read at', async () => {
    answer({ status: 'applied', version: 3 })
    expect(await moveVisit({ visit: v, slotToken: 't1', idempotencyKey: 'k' })).toEqual({ ok: true, version: 3 })
    expect(sent(0)).toMatchObject({ command: 'visit.move', accountKey: 'acct-1', target: { kind: 'visit', id: 'v1' }, args: { slotToken: 't1' }, expectedVersion: 2 })
  })
})

describe('cancelling', () => {
  it('visit.cancel with the version; who asked only when said', async () => {
    answer({ status: 'applied', version: 3 })
    expect(await cancelVisit({ visit: v, idempotencyKey: 'k' })).toEqual({ ok: true, version: 3 })
    expect(sent(0)).toMatchObject({ command: 'visit.cancel', target: { kind: 'visit', id: 'v1' }, args: {}, expectedVersion: 2 })
    answer({ status: 'applied', version: 3 })
    await cancelVisit({ visit: v, idempotencyKey: 'k2', requestedBy: 'buyer' })
    expect(sent(1).args).toEqual({ requestedBy: 'buyer' })
  })
  it('inside the last hour the server asks who wanted it', async () => {
    answer({ status: 'refused', refusal: { code: 'invalid', message: 'Falta menos de una hora: indica si la cancelación la pidió el comprador.' } })
    const out = await cancelVisit({ visit: v, idempotencyKey: 'k' })
    expect(out.ok).toBe(false)
    if (!out.ok) expect(needsWhoAsked(out.message)).toBe(true)
    expect(needsWhoAsked('Esta visita ya empezó.')).toBe(false)
    call.mockRejectedValueOnce(new Error('x'))
    expect(await cancelVisit({ visit: v, idempotencyKey: 'k' })).toEqual({ ok: false, code: 'error', message: CHANGE_ERROR })
  })
})

describe('the texts for WhatsApp', () => {
  it('visit.noticeMessage {kind} and visit.reminderMessage, on the visit', async () => {
    answer({ status: 'ok', text: 'Hola, Daniel.', phone: null, start: '2026-12-14T15:00:00.000Z' })
    expect(await noticeMessage(v, 'moved')).toEqual({ ok: true, text: 'Hola, Daniel.', phone: null })
    expect(sent(0)).toMatchObject({ command: 'visit.noticeMessage', accountKey: 'acct-1', target: { kind: 'visit', id: 'v1' }, args: { kind: 'moved' } })
    answer({ status: 'ok', text: 'Le recuerdo…', phone: '51900000000' })
    expect(await reminderMessage(v)).toEqual({ ok: true, text: 'Le recuerdo…', phone: '51900000000' })
    expect(sent(1)).toMatchObject({ command: 'visit.reminderMessage', args: {} })
    answer({ status: 'ok' })
    expect(await noticeMessage(v, 'cancelled')).toEqual({ ok: false, code: 'error', message: NOTICE_ERROR })
  })
})

describe('a visit handed over to him (LEAD-06)', () => {
  it('reads "sin confirmar" with its deadline and who had it; confirmed; or never handed over', async () => {
    answer({
      status: 'ok', remindersOn: false, truncated: false, hours: null,
      visits: [
        rawVisit({ visitId: 'a', handover: { state: 'unconfirmed', confirmBy: '2026-12-15T15:00:00.000Z', overdue: false, fromName: ' Jorge Paz ' } }),
        rawVisit({ visitId: 'b', start: '2026-12-14T16:00:00.000Z', end: '2026-12-14T16:30:00.000Z', local: '2026-12-14 11:00', handover: { state: 'confirmed' } }),
        rawVisit({ visitId: 'c', start: '2026-12-14T17:00:00.000Z', end: '2026-12-14T17:30:00.000Z', local: '2026-12-14 12:00', handover: { state: 'weird' } }),
      ],
    })
    const out = await getAgenda('me', '2026-12-14')
    if (!out.ok) throw new Error('expected ok')
    expect(out.agenda.visits.map((x) => x.handover)).toEqual([
      { state: 'unconfirmed', confirmBy: '2026-12-15T15:00:00.000Z', overdue: false, fromName: 'Jorge Paz' },
      { state: 'confirmed' },
      null,
    ])
  })
  it('visit.confirmHandover at the version read, no arguments', async () => {
    answer({ status: 'applied', version: 3 })
    expect(await confirmHandover({ visit: v, idempotencyKey: 'k' })).toEqual({ ok: true, version: 3 })
    expect(sent(0)).toMatchObject({ command: 'visit.confirmHandover', accountKey: 'acct-1', target: { kind: 'visit', id: 'v1' }, args: {}, expectedVersion: 2 })
    answer({ status: 'refused', refusal: { code: 'invalid', message: 'Esta visita no está esperando tu confirmación.' } })
    expect(await confirmHandover({ visit: v, idempotencyKey: 'k2' })).toMatchObject({ ok: false, message: 'Esta visita no está esperando tu confirmación.' })
  })
})


// COV-01b — the buyer's number for the visit drawer's WhatsApp button.
describe('visit.buyerContact', () => {
  it('asks for the visit as its own account, no args; digits back', async () => {
    const { buyerContact } = await import('../visitasService')
    answer({ status: 'ok', phone: '51913456227' })
    expect(await buyerContact(v)).toBe('51913456227')
    expect(sent(0)).toMatchObject({
      command: 'visit.buyerContact', accountKey: 'acct-1', target: { kind: 'visit', id: 'v1' }, args: {}, client: { app: 'web' },
    })
  })

  it('no number, a refusal, anything but digits, a lost call: null', async () => {
    const { buyerContact } = await import('../visitasService')
    answer({ status: 'ok', phone: null })
    answer({ status: 'refused', refusal: { code: 'forbidden', message: 'x' } })
    answer({ status: 'ok', phone: '+51 913' })
    call.mockRejectedValueOnce(new Error('x'))
    for (let i = 0; i < 4; i++) expect(await buyerContact(v)).toBeNull()
  })
})
