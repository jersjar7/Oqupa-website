// ASI-02 — what this browser remembers about a notice left ready after a
// move or a cancel (boards w-ai-visit-moving, w-ai-visit-cancel, b-ai-chip):
//   - moved, pending: the visit waits with "Te dejamos el aviso listo";
//   - moved, sent: "Moviendo · esperando a…" until the asesor taps YA RESPONDIÓ,
//     the visit starts, or the visit changes elsewhere (another version);
//   - cancelled: struck through on its week until the week ends, with the
//     notice while it is pending.
// The server keeps none of this (it moves and cancels at once; Oqupa never
// sends the WhatsApp message, so it cannot know it was sent or answered). It
// is a per-browser convenience: storage that is blocked or cleared forgets.
import type { AgendaVisit } from './visitasService'
import { addDays, dayKeyOfIso, limaDayStart, mondayOf } from './visitasWords'

export interface VisitNotice {
  visitId: string
  kind: 'moved' | 'cancelled'
  state: 'pending' | 'sent'
  /** The visit's version after the change. */
  version: number
  /** ISO; forgotten from then on. */
  keepUntil: string
  sentAt?: string
  /** Cancelled: whether "Avisarle" was on. */
  notify?: boolean
  /** Cancelled: the visit as it was, to draw it struck through. */
  visit?: AgendaVisit
}
export type Notices = Record<string, VisitNotice>

const keyFor = (uid: string) => `oqupa.visitas.notices.v1.${uid}`

function load(uid: string): Notices {
  try {
    const raw = localStorage.getItem(keyFor(uid))
    const parsed: unknown = raw ? JSON.parse(raw) : {}
    return parsed && typeof parsed === 'object' ? (parsed as Notices) : {}
  } catch {
    return {}
  }
}
function store(uid: string, notices: Notices): void {
  try {
    if (Object.keys(notices).length) localStorage.setItem(keyFor(uid), JSON.stringify(notices))
    else localStorage.removeItem(keyFor(uid))
  } catch {
    // Storage blocked: forgotten, nothing else changes.
  }
}

const valid = (n: unknown): n is VisitNotice => {
  const o = (n && typeof n === 'object' ? n : {}) as Record<string, unknown>
  return typeof o.visitId === 'string' && (o.kind === 'moved' || o.kind === 'cancelled')
    && (o.state === 'pending' || o.state === 'sent') && Number.isInteger(o.version)
    && typeof o.keepUntil === 'string' && !Number.isNaN(Date.parse(o.keepUntil))
    && (o.kind !== 'cancelled' || (!!o.visit && typeof o.visit === 'object'))
}

/** This person's notices still worth keeping at `now` (the rest are dropped). */
export function readNotices(uid: string, now: Date): Notices {
  const all = load(uid)
  const out: Notices = {}
  for (const [id, n] of Object.entries(all)) {
    if (valid(n) && n.visitId === id && Date.parse(n.keepUntil) > now.getTime()) out[id] = n
  }
  if (Object.keys(out).length !== Object.keys(all).length) store(uid, out)
  return out
}

export function saveNotice(uid: string, notice: VisitNotice): void {
  store(uid, { ...load(uid), [notice.visitId]: notice })
}

export function clearNotice(uid: string, visitId: string): void {
  const all = load(uid)
  delete all[visitId]
  store(uid, all)
}

/** "Moviendo · esperando a…": the notice was sent and the visit is as the move left it. */
export function movingVisit(notices: Notices, v: AgendaVisit): boolean {
  const n = notices[v.visitId]
  return !!n && n.kind === 'moved' && n.state === 'sent' && n.version === v.version
}

/** The end of the visit's Lima week (Monday 00:00 after it). */
export function cancelledKeepUntil(v: AgendaVisit): string {
  return new Date(limaDayStart(addDays(mondayOf(dayKeyOfIso(v.start)), 7))).toISOString()
}
