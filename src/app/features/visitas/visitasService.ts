// ASI-02 — Visitas on the website: the visit commands, through the same
// `runCommand` callable and envelope as Contactos (LEAD-07) and the app's
// VisitasGatewayImpl (ASI-01, platform spec 04 §3.8):
//
//   visit.agenda          → one week of his booked visits and his hours (a read).
//   visitHours.set        → the week's open hours; 30-minute visits back to back.
//   visit.offerSlots      → free times for a move: 14 days, up to 32 slots.
//   visit.move            → to a server-issued slot token, at the version read.
//   visit.cancel          → at the version read; who asked, inside the last hour.
//   visit.noticeMessage   → the moved / cancelled notice, built now (a read).
//   visit.reminderMessage → the reminder, built now (a read; LEAD-03).
//   visit.confirmHandover → he confirms a visit handed over to him (LEAD-06).
//
// Every visit command goes as the visit's own accountKey. Names, texts and
// phones are never logged here.
import { newIdempotencyKey } from '@/app/features/activity/services/undoService'
import { send, type Failure, type Slot } from '@/app/features/contactos/contactosService'

export const AGENDA_ERROR = 'No pudimos cargar tu agenda. Vuelve a intentarlo.'
export const HOURS_ERROR = 'No pudimos guardar tu horario. Vuelve a intentarlo.'
export const CHANGE_ERROR = 'No pudimos cambiar la visita. Vuelve a intentarlo.'
export const NOTICE_ERROR = 'No pudimos preparar el aviso. Vuelve a intentarlo.'
export const SLOTS_ERROR = 'No pudimos cargar los horarios. Vuelve a intentarlo.'

export type DayKey = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun'
export interface HoursRange { from: string; to: string }
export interface VisitHours {
  weekly: Record<DayKey, HoursRange[]>
  slotMinutes: number
  bufferMinutes: number
  version: number
}

export interface AgendaListing {
  title: string | null
  photo: string | null
  active: boolean
  district: string | null
  operationType: string | null
  price: number | null
  currency: string | null
  propertyType: string | null
  bedrooms: number | null
  areaM2: number | null
}

export type BookedVia = 'asesor' | 'asistente' | 'admin'

/**
 * LEAD-06 (04 §3.4): a visit handed over to him (the listing changed hands, or
 * its asesor left). "Sin confirmar" until he confirms; the 24 hours are shown.
 */
export type Handover =
  | { state: 'unconfirmed'; confirmBy: string | null; overdue: boolean; fromName: string | null }
  | { state: 'confirmed' }

export interface AgendaVisit {
  visitId: string
  version: number
  accountKey: string
  listingId: string
  leadId: string | null
  /** ISO instants. */
  start: string
  end: string
  /** Lima wall time of the start, 'YYYY-MM-DD HH:MM'. */
  local: string
  /** null = anonymous ("Persona interesada"). */
  buyerName: string | null
  bookedVia: BookedVia
  bookedAt: string | null
  reminderAt: string | null
  reminderSentAt: string | null
  /** null = never handed over. */
  handover: Handover | null
  listing: AgendaListing
}

export interface Agenda {
  hours: VisitHours | null
  visits: AgendaVisit[]
  remindersOn: boolean
  truncated: boolean
}

export type { Failure, Slot }

const DAY_KEYS: DayKey[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']
const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v : null)
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)
const int = (v: unknown): number | null => (Number.isInteger(v) ? (v as number) : null)
const iso = (v: unknown): string | null => {
  const s = str(v)
  return s && !Number.isNaN(Date.parse(s)) ? s : null
}
const LOCAL_RE = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/

/** 'YYYY-MM-DD HH:MM' in Lima (UTC-5 all year) of an ISO instant. */
export function limaLocal(isoString: string): string {
  return new Date(Date.parse(isoString) - 5 * 3_600_000).toISOString().slice(0, 16).replace('T', ' ')
}

function parseHours(raw: unknown): VisitHours | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const w = (r.weekly && typeof r.weekly === 'object' ? r.weekly : {}) as Record<string, unknown>
  const weekly = {} as Record<DayKey, HoursRange[]>
  for (const k of DAY_KEYS) {
    const list = Array.isArray(w[k]) ? (w[k] as unknown[]) : []
    weekly[k] = list.flatMap((x) => {
      const o = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>
      const from = str(o.from)
      const to = str(o.to)
      return from && to ? [{ from, to }] : []
    })
  }
  return { weekly, slotMinutes: int(r.slotMinutes) ?? 60, bufferMinutes: int(r.bufferMinutes) ?? 0, version: int(r.version) ?? 0 }
}

function parseHandover(raw: unknown): Handover | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  if (r.state === 'confirmed') return { state: 'confirmed' }
  if (r.state !== 'unconfirmed') return null
  return { state: 'unconfirmed', confirmBy: iso(r.confirmBy), overdue: r.overdue === true, fromName: str(r.fromName)?.trim() ?? null }
}

function parseVisit(raw: unknown): AgendaVisit | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const visitId = str(r.visitId)
  const accountKey = str(r.accountKey)
  const listingId = str(r.listingId)
  const start = iso(r.start)
  const end = iso(r.end)
  const version = int(r.version)
  if (!visitId || !accountKey || !listingId || !start || !end || version === null) return null
  const l = (r.listing && typeof r.listing === 'object' ? r.listing : {}) as Record<string, unknown>
  const via = r.bookedVia === 'asistente' || r.bookedVia === 'admin' ? r.bookedVia : 'asesor'
  return {
    visitId,
    version,
    accountKey,
    listingId,
    leadId: str(r.leadId),
    start,
    end,
    local: typeof r.local === 'string' && LOCAL_RE.test(r.local) ? r.local : limaLocal(start),
    buyerName: str(r.buyerName)?.trim() ?? null,
    bookedVia: via,
    bookedAt: iso(r.bookedAt),
    reminderAt: iso(r.reminderAt),
    reminderSentAt: iso(r.reminderSentAt),
    handover: parseHandover(r.handover),
    listing: {
      title: str(l.title),
      photo: str(l.photo),
      active: l.active !== false,
      district: str(l.district),
      operationType: str(l.operationType),
      price: num(l.price),
      currency: str(l.currency),
      propertyType: str(l.propertyType),
      bedrooms: int(l.bedrooms),
      areaM2: num(l.areaM2),
    },
  }
}

/** One week (or `days`) of his agenda from a Lima date, as himself. */
export async function getAgenda(uid: string, fromDate: string, days = 7): Promise<{ ok: true; agenda: Agenda } | Failure> {
  const out = await send('visit.agenda', uid, { kind: 'account', id: 'mine' }, { fromDate, days }, newIdempotencyKey(), AGENDA_ERROR)
  if (!out.ok) return out
  if (!Array.isArray(out.data.visits)) return { ok: false, code: 'error', message: AGENDA_ERROR }
  const visits = out.data.visits.map(parseVisit).filter((x): x is AgendaVisit => x !== null)
    .sort((a, b) => Date.parse(a.start) - Date.parse(b.start))
  return {
    ok: true,
    agenda: { hours: parseHours(out.data.hours), visits, remindersOn: out.data.remindersOn === true, truncated: out.data.truncated === true },
  }
}

/** Saves the week. 30-minute visits back to back (ASI-01 decision 1). */
export async function saveHours({ uid, weekly, expectedVersion, idempotencyKey }: {
  uid: string
  weekly: Partial<Record<DayKey, HoursRange[]>>
  expectedVersion: number
  idempotencyKey: string
}): Promise<{ ok: true; version: number } | Failure> {
  const out = await send('visitHours.set', uid, { kind: 'user', id: uid }, { weekly, slotMinutes: 30, bufferMinutes: 0 },
    idempotencyKey, HOURS_ERROR, expectedVersion)
  if (!out.ok) return out
  const version = int(out.data.version)
  if (out.data.status !== 'applied' || version === null) return { ok: false, code: 'error', message: HOURS_ERROR }
  return { ok: true, version }
}

/** Free times to move a visit to: 14 days, up to 32 (a whole day shows). */
export async function offerMoveSlots(visit: AgendaVisit): Promise<{ ok: true; slots: Slot[] } | Failure> {
  const args = visit.leadId ? { leadId: visit.leadId, days: 14, max: 32 } : { days: 14, max: 32 }
  const out = await send('visit.offerSlots', visit.accountKey, { kind: 'listing', id: visit.listingId }, args, newIdempotencyKey(), SLOTS_ERROR)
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

function changed(out: Awaited<ReturnType<typeof send>>): { ok: true; version: number } | Failure {
  if (!out.ok) return out
  const version = int(out.data.version)
  if (out.data.status !== 'applied' || version === null) return { ok: false, code: 'error', message: CHANGE_ERROR }
  return { ok: true, version }
}

export type RequestedBy = 'buyer' | 'asesorSide'

/** Moves a visit to a slot the server issued, at the version it was read at. */
export async function moveVisit({ visit, slotToken, idempotencyKey, requestedBy }: {
  visit: AgendaVisit
  slotToken: string
  idempotencyKey: string
  requestedBy?: RequestedBy
}): Promise<{ ok: true; version: number } | Failure> {
  const args = requestedBy ? { slotToken, requestedBy } : { slotToken }
  return changed(await send('visit.move', visit.accountKey, { kind: 'visit', id: visit.visitId }, args, idempotencyKey, CHANGE_ERROR, visit.version))
}

/** Cancels a visit at the version it was read at; who asked only when said. */
export async function cancelVisit({ visit, idempotencyKey, requestedBy }: {
  visit: AgendaVisit
  idempotencyKey: string
  requestedBy?: RequestedBy
}): Promise<{ ok: true; version: number } | Failure> {
  const args = requestedBy ? { requestedBy } : {}
  return changed(await send('visit.cancel', visit.accountKey, { kind: 'visit', id: visit.visitId }, args, idempotencyKey, CHANGE_ERROR, visit.version))
}

/** He confirms a visit handed over to him (LEAD-06), at the version read. */
export async function confirmHandover({ visit, idempotencyKey }: {
  visit: AgendaVisit
  idempotencyKey: string
}): Promise<{ ok: true; version: number } | Failure> {
  return changed(await send('visit.confirmHandover', visit.accountKey, { kind: 'visit', id: visit.visitId }, {}, idempotencyKey, CHANGE_ERROR, visit.version))
}

/** Inside the last hour the server asks who wanted the cancellation (ratings R4). */
export const needsWhoAsked = (message: string): boolean => message.includes('indica si la cancelación la pidió')

export type Message = { ok: true; text: string; phone: string | null }

async function textOf(command: string, visit: AgendaVisit, args: object): Promise<Message | Failure> {
  const out = await send(command, visit.accountKey, { kind: 'visit', id: visit.visitId }, args, newIdempotencyKey(), NOTICE_ERROR)
  if (!out.ok) return out
  const text = str(out.data.text)
  if (!text) return { ok: false, code: 'error', message: NOTICE_ERROR }
  return { ok: true, text, phone: str(out.data.phone) }
}

/** The moved / cancelled notice, built now from the visit as it stands. */
export const noticeMessage = (visit: AgendaVisit, kind: 'moved' | 'cancelled') => textOf('visit.noticeMessage', visit, { kind })

/**
 * COV-01b: the buyer's number, digits only, for the drawer's WhatsApp button
 * — given by the server only to the person running the visit (the
 * reminder's rule); null when there is none for him or the call failed.
 */
export async function buyerContact(visit: AgendaVisit): Promise<string | null> {
  const out = await send('visit.buyerContact', visit.accountKey, { kind: 'visit', id: visit.visitId }, {}, newIdempotencyKey(), NOTICE_ERROR)
  if (!out.ok) return null
  const phone = out.data.phone
  return typeof phone === 'string' && /^\d{8,15}$/.test(phone) ? phone : null
}

/** The reminder (LEAD-03), built now. */
export const reminderMessage = (visit: AgendaVisit) => textOf('visit.reminderMessage', visit, {})
