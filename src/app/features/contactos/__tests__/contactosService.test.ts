// LEAD-07 — Contactos on the website: the three gateway commands it sends
// (lead.list, visit.offerSlots, visit.book), their envelopes and how every
// answer reads — ok, a Spanish refusal, a malformed answer, a lost request.
import { describe, it, expect, vi, beforeEach } from 'vitest'

const call = vi.hoisted(() => vi.fn())
vi.mock('firebase/functions', () => ({
  getFunctions: vi.fn(() => ({})),
  httpsCallable: vi.fn(() => call),
}))

import {
  listContacts, offerVisitSlots, bookVisit,
  LIST_ERROR, SLOTS_ERROR, BOOK_ERROR, type Contact,
} from '../contactosService'

const answer = (data: unknown) => call.mockResolvedValueOnce({ data })
const sent = (n: number) => call.mock.calls[n]![0]

const rawContact = (over: Record<string, unknown> = {}) => ({
  leadId: 'lead-1',
  listingId: 'list-1',
  accountKey: 'acct-1',
  listing: { title: 'Casa en Castilla', photo: 'property-photos/p1/1-0.webp', active: true },
  name: null,
  kinds: ['contact_gate'],
  arrival: 'facebook',
  firstAt: '2026-12-10T15:00:00.000Z',
  lastAt: '2026-12-11T15:00:00.000Z',
  status: 'nuevo',
  hasVisit: false,
  canBook: true,
  agendaElsewhere: false,
  ...over,
})

const row: Contact = {
  leadId: 'lead-1', listingId: 'list-1', accountKey: 'acct-1',
  listing: { title: 'Casa en Castilla', photo: null, active: true },
  name: null, kinds: ['contact_gate'], arrival: null,
  firstAt: '2026-12-10T15:00:00.000Z', lastAt: '2026-12-11T15:00:00.000Z',
  status: 'nuevo', hasVisit: false, canBook: true, agendaElsewhere: false,
}

beforeEach(() => call.mockReset())

describe('lead.list', () => {
  it('agendaElsewhere: true only when the server says exactly true', async () => {
    answer({ status: 'ok', truncated: false, visitsOn: true, contacts: [
      rawContact({ canBook: false, agendaElsewhere: true }),
      rawContact({ leadId: 'lead-2', agendaElsewhere: 'true' }),
      rawContact({ leadId: 'lead-3', agendaElsewhere: undefined }),
    ] })
    const out = await listContacts('u1')
    if (!out.ok) throw new Error('expected ok')
    expect(out.contacts.map((c) => c.agendaElsewhere)).toEqual([true, false, false])
  })

  it('sends the gateway envelope for the signed-in person, with a fresh key', async () => {
    answer({ status: 'ok', truncated: false, visitsOn: true, contacts: [] })
    await listContacts('u1')
    await listContacts('u1').catch(() => undefined)
    expect(sent(0)).toMatchObject({
      command: 'lead.list', accountKey: 'u1', target: { kind: 'account', id: 'mine' }, args: {}, client: { app: 'web' },
    })
    expect(typeof sent(0).idempotencyKey).toBe('string')
    expect(sent(0).idempotencyKey).not.toBe(sent(1).idempotencyKey)
  })

  it('ok: the rows, newest first as the server gave them', async () => {
    answer({ status: 'ok', truncated: true, visitsOn: true, contacts: [rawContact(), rawContact({ leadId: 'lead-2', name: 'Persona Ficticia' })] })
    const out = await listContacts('u1')
    expect(out.ok).toBe(true)
    if (!out.ok) return
    expect(out.visitsOn).toBe(true)
    expect(out.contacts.map((c) => c.leadId)).toEqual(['lead-1', 'lead-2'])
    expect(out.contacts[0]).toEqual(rawContact())
    expect(out.contacts[1]!.name).toBe('Persona Ficticia')
  })

  it('keeps a deleted listing (title null) and an unknown arrival as null', async () => {
    answer({ status: 'ok', truncated: false, visitsOn: false, contacts: [
      rawContact({ listing: { title: null, photo: null, active: false }, arrival: 'somewhere-new', canBook: false }),
    ] })
    const out = await listContacts('u1')
    if (!out.ok) throw new Error('expected ok')
    expect(out.contacts[0]!.listing).toEqual({ title: null, photo: null, active: false })
    expect(out.contacts[0]!.arrival).toBe('somewhere-new')
    expect(out.contacts[0]!.canBook).toBe(false)
  })

  it('drops a row it cannot use and reads loose fields safely', async () => {
    answer({ status: 'ok', truncated: false, visitsOn: true, contacts: [
      rawContact({ leadId: undefined }),
      rawContact({ accountKey: 7 }),
      rawContact({ leadId: 'lead-3', name: '  ', kinds: ['contact_gate', 3, 'whatsapp_tap'], hasVisit: 'yes', canBook: 'true' }),
    ] })
    const out = await listContacts('u1')
    if (!out.ok) throw new Error('expected ok')
    expect(out.contacts).toHaveLength(1)
    expect(out.contacts[0]).toMatchObject({ leadId: 'lead-3', name: null, kinds: ['contact_gate', 'whatsapp_tap'], hasVisit: false, canBook: false })
  })

  it('refused: the server’s Spanish message and code', async () => {
    answer({ status: 'refused', refusal: { code: 'rate_limited', message: 'Espera un momento.' } })
    expect(await listContacts('u1')).toEqual({ ok: false, code: 'rate_limited', message: 'Espera un momento.' })
  })

  it('refused not_available: the code says so (the page then shows nothing)', async () => {
    answer({ status: 'refused', refusal: { code: 'not_available', message: 'No disponible.' } })
    expect(await listContacts('u1')).toMatchObject({ ok: false, code: 'not_available' })
  })

  it('a refusal without a message reads as the generic sentence', async () => {
    answer({ status: 'refused', refusal: { code: 'invalid' } })
    expect(await listContacts('u1')).toEqual({ ok: false, code: 'invalid', message: LIST_ERROR })
  })

  it('malformed answers are an error', async () => {
    answer({ status: 'ok', contacts: 'nope' })
    expect(await listContacts('u1')).toEqual({ ok: false, code: 'error', message: LIST_ERROR })
    answer(null)
    expect(await listContacts('u1')).toEqual({ ok: false, code: 'error', message: LIST_ERROR })
    answer({ status: 'weird' })
    expect(await listContacts('u1')).toEqual({ ok: false, code: 'error', message: LIST_ERROR })
  })

  it('a lost request is an error with the contract’s sentence', async () => {
    call.mockRejectedValueOnce(new Error('network'))
    expect(await listContacts('u1')).toEqual({ ok: false, code: 'error', message: LIST_ERROR })
    expect(LIST_ERROR).toBe('No pudimos cargar tus contactos. Vuelve a intentarlo.')
  })
})

describe('visit.offerSlots', () => {
  it('asks as the row’s account, for the row’s listing and lead, 14 days, 12 at most', async () => {
    answer({ status: 'ok', slots: [], timezone: 'America/Lima' })
    await offerVisitSlots(row)
    expect(sent(0)).toMatchObject({
      command: 'visit.offerSlots', accountKey: 'acct-1', target: { kind: 'listing', id: 'list-1' },
      args: { leadId: 'lead-1', days: 14, max: 12 }, client: { app: 'web' },
    })
    expect(typeof sent(0).idempotencyKey).toBe('string')
  })

  it('ok: the slots, keeping only well-formed ones', async () => {
    answer({ status: 'ok', timezone: 'America/Lima', slots: [
      { token: 't1', start: '2026-12-14T15:00:00Z', end: '2026-12-14T15:30:00Z', local: '2026-12-14 10:00' },
      { token: '', local: '2026-12-14 10:30' },
      { token: 't3', local: 'tomorrow' },
    ] })
    expect(await offerVisitSlots(row)).toEqual({ ok: true, slots: [{ token: 't1', local: '2026-12-14 10:00' }] })
  })

  it('refused: the server’s message as it is', async () => {
    answer({ status: 'refused', refusal: { code: 'invalid', message: 'Primero configura tu horario de visitas.' } })
    expect(await offerVisitSlots(row)).toEqual({ ok: false, code: 'invalid', message: 'Primero configura tu horario de visitas.' })
  })

  it('refused not_available still carries a sentence to show', async () => {
    answer({ status: 'refused', refusal: { code: 'not_available' } })
    expect(await offerVisitSlots(row)).toEqual({ ok: false, code: 'not_available', message: SLOTS_ERROR })
  })

  it('malformed or lost: the generic sentence', async () => {
    answer({ status: 'ok' })
    expect(await offerVisitSlots(row)).toEqual({ ok: false, code: 'error', message: SLOTS_ERROR })
    call.mockRejectedValueOnce(new Error('network'))
    expect(await offerVisitSlots(row)).toEqual({ ok: false, code: 'error', message: SLOTS_ERROR })
  })
})

describe('visit.book', () => {
  it('books the slot as the row’s account, with the key it is given', async () => {
    answer({ status: 'applied', visitId: 'v1', eventId: 'e1', version: 1 })
    expect(await bookVisit({ row, slotToken: 'tok', buyerName: '', idempotencyKey: 'k-1' })).toEqual({ ok: true })
    expect(sent(0)).toEqual({
      command: 'visit.book', accountKey: 'acct-1', target: { kind: 'listing', id: 'list-1' },
      args: { slotToken: 'tok' }, idempotencyKey: 'k-1', client: { app: 'web' },
    })
  })

  it('sends a typed name, trimmed, only for an anonymous row', async () => {
    answer({ status: 'applied' })
    await bookVisit({ row, slotToken: 'tok', buyerName: '  Persona Ficticia  ', idempotencyKey: 'k' })
    expect(sent(0).args).toEqual({ slotToken: 'tok', buyerName: 'Persona Ficticia' })
    answer({ status: 'applied' })
    await bookVisit({ row, slotToken: 'tok', buyerName: '   ', idempotencyKey: 'k2' })
    expect(sent(1).args).toEqual({ slotToken: 'tok' })
    answer({ status: 'applied' })
    await bookVisit({ row: { ...row, name: 'Nombre Ficticio' }, slotToken: 'tok', buyerName: 'Otro', idempotencyKey: 'k3' })
    expect(sent(2).args).toEqual({ slotToken: 'tok' })
  })

  it('refused: the server’s message, as it is', async () => {
    answer({ status: 'refused', refusal: { code: 'invalid', message: 'Ese horario ya no está disponible. Elige otro.' } })
    expect(await bookVisit({ row, slotToken: 'tok', idempotencyKey: 'k' }))
      .toEqual({ ok: false, code: 'invalid', message: 'Ese horario ya no está disponible. Elige otro.' })
    answer({ status: 'refused', refusal: { code: 'not_available' } })
    expect(await bookVisit({ row, slotToken: 'tok', idempotencyKey: 'k' }))
      .toEqual({ ok: false, code: 'not_available', message: BOOK_ERROR })
  })

  it('malformed or lost: the generic sentence, code error', async () => {
    answer({ status: 'ok' })
    expect(await bookVisit({ row, slotToken: 'tok', idempotencyKey: 'k' })).toEqual({ ok: false, code: 'error', message: BOOK_ERROR })
    call.mockRejectedValueOnce(new Error('network'))
    expect(await bookVisit({ row, slotToken: 'tok', idempotencyKey: 'k' })).toEqual({ ok: false, code: 'error', message: BOOK_ERROR })
  })
})
