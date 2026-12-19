// LEAD-07 — Contactos, the website's half. Three gateway commands through the
// `runCommand` callable, each answering an object, refusals included:
// {status: 'refused', refusal: {code, message}}, the message Spanish and safe
// to show. Anything unexpected (a lost request, a malformed answer) reads as
// code 'error' with this file's own sentence.
//
//   lead.list          → the person's contacts, newest first (at most 100).
//                        Refused not_available when the `leads` switch or the
//                        gateway is off: the page then shows nothing.
//   visit.offerSlots   → free slots for one contact's listing (14 days, 12 max).
//   visit.book         → books one slot by its server-issued token.
//
// A row's visit commands are sent as the row's own `accountKey` (the account
// that answers that listing), never as the signed-in uid. Names are never
// logged here.
import { getFunctions, httpsCallable } from 'firebase/functions'
import { newIdempotencyKey } from '@/app/features/activity/services/undoService'

export const LIST_ERROR = 'No pudimos cargar tus contactos. Vuelve a intentarlo.'
export const SLOTS_ERROR = 'No pudimos cargar los horarios. Vuelve a intentarlo.'
export const BOOK_ERROR = 'No pudimos agendar la visita. Vuelve a intentarlo.'

export type ContactStatus = 'nuevo' | 'en_conversacion' | 'visita' | 'cerrado' | 'descartado'

export interface Contact {
  leadId: string
  listingId: string
  /** Send this as accountKey for this row's visit.offerSlots / visit.book. */
  accountKey: string
  /** title null = the listing is gone; photo = an R2 key or a legacy https URL. */
  listing: { title: string | null; photo: string | null; active: boolean }
  /** Only when the buyer wrote on WhatsApp; null = anonymous. */
  name: string | null
  kinds: string[]
  arrival: string | null
  firstAt: string
  lastAt: string
  status: ContactStatus | string
  hasVisit: boolean
  canBook: boolean
  /** An active listing whose visits someone else agendas (its asesor): no booking here. */
  agendaElsewhere: boolean
  /** COV-01b: the booked visit the row names, Lima 'YYYY-MM-DD HH:MM'; null when none (or an older server). */
  visitLocal?: string | null
}

export interface Slot {
  token: string
  /** Lima wall time, 'YYYY-MM-DD HH:MM'. */
  local: string
}

export type Failure = { ok: false; code: string; message: string }

type Target = { kind: string; id: string }

/**
 * One gateway command. Exported for Visitas' agenda (ASI-02), which sends the
 * same envelope; `expectedVersion` only for a command that changes a record.
 */
export async function send(command: string, accountKey: string, target: Target, args: object, idempotencyKey: string, fallback: string,
  expectedVersion?: number): Promise<{ ok: true; data: Record<string, unknown> } | Failure> {
  let data: unknown
  try {
    const call = httpsCallable<unknown, unknown>(getFunctions(undefined, 'southamerica-east1'), 'runCommand')
    const envelope = { command, accountKey, target, args, idempotencyKey, client: { app: 'web' } }
    ;({ data } = await call(expectedVersion === undefined ? envelope : { ...envelope, expectedVersion }))
  } catch {
    return { ok: false, code: 'error', message: fallback }
  }
  const d = data && typeof data === 'object' ? (data as Record<string, unknown>) : null
  if (d?.status === 'ok' || d?.status === 'applied') return { ok: true, data: d }
  if (d?.status === 'refused') {
    const refusal = (d.refusal && typeof d.refusal === 'object' ? d.refusal : {}) as { code?: unknown; message?: unknown }
    const code = typeof refusal.code === 'string' ? refusal.code : 'invalid'
    const message = typeof refusal.message === 'string' && refusal.message ? refusal.message : fallback
    return { ok: false, code, message }
  }
  return { ok: false, code: 'error', message: fallback }
}

const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v : null)

/** COV-01b: the booked visit's Lima wall time, only in the server's shape. */
function visitLocalOf(v: unknown): string | null {
  if (!v || typeof v !== 'object') return null
  const local = (v as Record<string, unknown>).local
  return typeof local === 'string' && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(local) ? local : null
}

function parseContact(raw: unknown): Contact | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const leadId = str(r.leadId)
  const listingId = str(r.listingId)
  const accountKey = str(r.accountKey)
  const firstAt = str(r.firstAt)
  const lastAt = str(r.lastAt)
  if (!leadId || !listingId || !accountKey || !lastAt) return null
  const l = (r.listing && typeof r.listing === 'object' ? r.listing : {}) as Record<string, unknown>
  return {
    leadId,
    listingId,
    accountKey,
    listing: { title: str(l.title), photo: str(l.photo), active: l.active === true },
    name: str(r.name),
    kinds: Array.isArray(r.kinds) ? r.kinds.filter((k): k is string => typeof k === 'string') : [],
    arrival: str(r.arrival),
    firstAt: firstAt ?? lastAt,
    lastAt,
    status: str(r.status) ?? 'nuevo',
    hasVisit: r.hasVisit === true,
    canBook: r.canBook === true,
    agendaElsewhere: r.agendaElsewhere === true,
    // Only when the server sent one, so a row reads as before without it.
    ...(visitLocalOf(r.visit) ? { visitLocal: visitLocalOf(r.visit) } : {}),
  }
}

/** The signed-in person's contacts, or why not (code 'not_available' = show nothing). */
export async function listContacts(uid: string):
  Promise<{ ok: true; contacts: Contact[]; visitsOn: boolean } | Failure> {
  const out = await send('lead.list', uid, { kind: 'account', id: 'mine' }, {}, newIdempotencyKey(), LIST_ERROR)
  if (!out.ok) return out
  if (!Array.isArray(out.data.contacts)) return { ok: false, code: 'error', message: LIST_ERROR }
  const contacts = out.data.contacts.map(parseContact).filter((c): c is Contact => c !== null)
  return { ok: true, contacts, visitsOn: out.data.visitsOn === true }
}

const LOCAL_RE = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/

/** Free slots for one contact's listing, Lima wall times. */
export async function offerVisitSlots(row: Contact): Promise<{ ok: true; slots: Slot[] } | Failure> {
  const out = await send(
    'visit.offerSlots', row.accountKey, { kind: 'listing', id: row.listingId },
    { leadId: row.leadId, days: 14, max: 12 }, newIdempotencyKey(), SLOTS_ERROR,
  )
  if (!out.ok) return out
  if (!Array.isArray(out.data.slots)) return { ok: false, code: 'error', message: SLOTS_ERROR }
  const slots: Slot[] = []
  for (const s of out.data.slots as unknown[]) {
    const o = (s && typeof s === 'object' ? s : {}) as Record<string, unknown>
    const token = str(o.token)
    const local = typeof o.local === 'string' && LOCAL_RE.test(o.local) ? o.local : null
    if (token && local) slots.push({ token, local })
  }
  return { ok: true, slots }
}

/**
 * Books one slot. The caller owns the key: the same key for a retry after a
 * lost request, a new one after any answer from the server. A name goes only
 * for an anonymous row, and only when something was typed.
 */
export async function bookVisit({ row, slotToken, buyerName, idempotencyKey }: {
  row: Contact
  slotToken: string
  buyerName?: string
  idempotencyKey: string
}): Promise<{ ok: true } | Failure> {
  const name = row.name === null ? (buyerName ?? '').trim() : ''
  const args = name ? { slotToken, buyerName: name } : { slotToken }
  const out = await send('visit.book', row.accountKey, { kind: 'listing', id: row.listingId }, args, idempotencyKey, BOOK_ERROR)
  if (!out.ok) return out
  if (out.data.status !== 'applied') return { ok: false, code: 'error', message: BOOK_ERROR }
  return { ok: true }
}
