// IA-12 — Canales for the administradora, the server half (platform spec 06
// §23): one read, `asistente.teamChannels`, in the company's own account. Each
// seated asesor's WhatsApp Business (masked number, its state, who let it go),
// la asistente's count against 950, his failures this month (counted), the
// hours he is not told; the failures (who, when, which kind); the company's
// listings with whom a chat reaches. Never a buyer's name, number or words.
//
// Pausing the channel is AS-11's `asistente.teamPause` (teamService.pauseAll).
// Nothing here acts on another person's WhatsApp: only she disconnects her
// own (whatsappService.disconnectWhatsapp, always about the signed-in account).
import { COPY } from './teamWords'
import { STATES, call, num, obj, str, type MemberState, type Out } from './teamService'

export type ChannelWa = 'connected' | 'pending' | 'disconnected' | 'not_connected'
export type FailureKind = 'reply' | 'draft' | 'unanswered'

export interface ChannelMember {
  uid: string
  name: string
  photoKey: string | null
  you: boolean
  state: MemberState
  /** idleDays (IA-14): days without a message from his WhatsApp Business app, only from 10 on (Meta unlinks it at ~14). */
  whatsapp: { state: ChannelWa; phone: string | null; by: 'asesor' | 'meta' | null; idleDays: number | null }
  /** null: he does not hold la asistente here. */
  messages: { count: number; cap: number } | null
  /** null: no asistente, or his failures could not be read (never shown as 0). */
  failures: number | null
  quietHours: { start: string; end: string } | null
}

export interface ChannelFailure {
  uid: string
  at: Date
  kind: FailureKind
}

export interface ChannelListing {
  id: string
  propertyType: string | null
  place: string
  operationType: 'sale' | 'rent'
  price: { amount: number; currency: 'PEN' | 'USD' } | null
  photoKey: string | null
  /** member: a seated asesor here; none: «Sin asesor»; gone: names someone no longer on the team. */
  asesor: 'member' | 'none' | 'gone'
  asesorUid: string | null
  answers: boolean
}

export interface Channels {
  name: string
  month: { from: string; to: string }
  paused: boolean
  members: ChannelMember[]
  failures: ChannelFailure[]
  listings: ChannelListing[]
  truncated: boolean
  listingsTruncated: boolean
}

/** IA-14: the server's IDLE_WARN_DAYS — from here on the team page warns. */
export const IDLE_WARN_DAYS = 10
const DAY = /^\d{4}-\d{2}-\d{2}$/
const HHMM = /^\d{2}:\d{2}$/
const WA: ChannelWa[] = ['connected', 'pending', 'disconnected', 'not_connected']
const KINDS: FailureKind[] = ['reply', 'draft', 'unanswered']
const count = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : null)

function member(v: unknown): ChannelMember | null {
  const o = obj(v)
  if (!o || !str(o.uid)) return null
  const wa = obj(o.whatsapp) ?? {}
  const msg = obj(o.messages)
  const q = obj(o.quietHours)
  return {
    uid: o.uid as string,
    name: str(o.name) ?? COPY.noName,
    photoKey: str(o.photoKey),
    you: o.you === true,
    state: STATES.includes(o.state as MemberState) ? (o.state as MemberState) : 'no_plan',
    whatsapp: {
      state: WA.includes(wa.state as ChannelWa) ? (wa.state as ChannelWa) : 'not_connected',
      phone: str(wa.phone),
      by: wa.by === 'asesor' || wa.by === 'meta' ? wa.by : null,
      idleDays: wa.state === 'connected' && Number.isInteger(wa.idleDays) && (wa.idleDays as number) >= IDLE_WARN_DAYS ? (wa.idleDays as number) : null,
    },
    messages: msg ? { count: num(msg.count), cap: num(msg.cap) || 950 } : null,
    failures: count(o.failures),
    quietHours: q && typeof q.start === 'string' && HHMM.test(q.start) && typeof q.end === 'string' && HHMM.test(q.end) ? { start: q.start, end: q.end } : null,
  }
}

function listing(v: unknown): ChannelListing | null {
  const o = obj(v)
  if (!o || !str(o.id)) return null
  const p = obj(o.price)
  const amount = p ? Number(p.amount) : NaN
  const asesor = o.asesor === 'member' || o.asesor === 'gone' ? o.asesor : 'none'
  return {
    id: o.id as string,
    propertyType: str(o.propertyType),
    place: str(o.place) ?? '',
    operationType: o.operationType === 'rent' ? 'rent' : 'sale',
    price: p && Number.isFinite(amount) && amount > 0 && (p.currency === 'PEN' || p.currency === 'USD') ? { amount, currency: p.currency } : null,
    photoKey: str(o.photoKey),
    asesor,
    asesorUid: asesor === 'member' ? str(o.asesorUid) : null,
    answers: asesor === 'member' && o.answers === true,
  }
}

export function parseChannels(data: unknown): Channels | null {
  const d = obj(data)
  const m = obj(d?.month)
  if (!d || d.status !== 'ok' || !m || !DAY.test(String(m.from)) || !DAY.test(String(m.to)) || !Array.isArray(d.members)) return null
  return {
    name: str(obj(d.inmobiliaria)?.name) ?? '',
    month: { from: m.from as string, to: m.to as string },
    paused: d.paused === true,
    members: (d.members as unknown[]).map(member).filter((x): x is ChannelMember => x !== null),
    failures: (Array.isArray(d.failures) ? d.failures : []).flatMap((x) => {
      const o = obj(x)
      const at = o && typeof o.at === 'string' ? new Date(o.at) : null
      return o && str(o.uid) && at && !Number.isNaN(at.getTime()) && KINDS.includes(o.kind as FailureKind)
        ? [{ uid: o.uid as string, at, kind: o.kind as FailureKind }] : []
    }),
    listings: (Array.isArray(d.listings) ? d.listings : []).map(listing).filter((x): x is ChannelListing => x !== null),
    truncated: d.truncated === true,
    listingsTruncated: d.listingsTruncated === true,
  }
}

export async function readChannels(inmId: string): Promise<Out<Channels>> {
  const out = await call(inmId, 'asistente.teamChannels', {}, COPY.loadError)
  if (!out.ok) return out
  const c = parseChannels(out.value)
  return c ? { ok: true, value: c } : { ok: false, code: 'error', message: COPY.loadError }
}
