// IA-30 — what Aprobaciones decides, as plain functions (no React). The server owns every state (`approvals/{id}`, platform
// spec 05 §3); this reads one carefully and works out only what the screen must say: its kind, its drawn state, its words.
import type { AiProvider } from '@/app/features/aiHelp/aiConnectionWords'
import { providerName } from '@/app/features/aiHelp/aiConnectionWords'
import type { AiConnectionState } from '@/app/features/aiHelp/aiConnectionWords'
import { changesOf, type FieldChange } from '@/app/features/activity/lib/activityDisplay'
import { DETAIL, STATE } from './aiApprovalsWords'

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const str = (v: unknown): string | null => (typeof v === 'string' && v ? v : null)
const ID = /^[A-Za-z0-9_-]{1,128}$/
/** An id that goes into an address or a command is a plain id or nothing. */
export const plain = (v: string | null): string | null => (v !== null && ID.test(v) ? v : null)

export type ApprovalKind = 'publish' | 'price' | 'description' | 'delete' | 'status' | 'availability' | 'other'
export type StoredStatus = 'pending' | 'approved' | 'rejected' | 'expired' | 'stale' | 'failed'

export interface Approval {
  id: string
  /** The account it acts on: the person's own uid, or `inm_<id>` for a company listing. */
  accountKey: string | null
  status: StoredStatus
  kind: ApprovalKind
  command: string
  listingId: string | null
  connectionId: string | null
  /** Who asked, when the stored request says an AI did. */
  byAi: boolean
  createdAtMs: number | null
  expiresAtMs: number | null
  decidedAtMs: number | null
  resultEventId: string | null
  requestEventId: string | null
  staleReason: string | null
  /** The newest status the AI wanted, for «Marcar como Vendida». */
  wantedStatus: string | null
  wantedAvailability: string | null
  changes: FieldChange[]
  /** What an AI wrote for the description, in full (the preview redacts it). */
  proposedText: string | null
}

function millis(v: unknown): number | null {
  if (typeof v === 'number' && Number.isFinite(v)) return v
  if (isObj(v) && typeof (v as { toMillis?: unknown }).toMillis === 'function') {
    const m = (v as { toMillis: () => unknown }).toMillis()
    return typeof m === 'number' && Number.isFinite(m) ? m : null
  }
  if (v instanceof Date) return v.getTime()
  return null
}

const STATUSES: readonly string[] = ['pending', 'approved', 'rejected', 'expired', 'stale', 'failed']

export function kindOf(command: string, args: Record<string, unknown>): ApprovalKind {
  if (command === 'listing.setStatus') return args.status === 'active' ? 'publish' : 'status'
  if (command === 'listing.setAvailability') return 'availability'
  if (command === 'listing.delete') return 'delete'
  if (command === 'listing.update') return 'price' in args ? 'price' : 'description' in args ? 'description' : 'other'
  return 'other'
}

/** One `approvals` document → an Approval, or null for anything that is not one (never guessed). */
export function parseApproval(id: string, data: unknown): Approval | null {
  if (!ID.test(id) || !isObj(data) || !STATUSES.includes(data.status as string)) return null
  const cmd = isObj(data.command) ? data.command : null
  if (!cmd || typeof cmd.command !== 'string') return null
  const args = isObj(cmd.args) ? cmd.args : {}
  const by = isObj(data.requestedBy) ? data.requestedBy : {}
  const preview = isObj(data.preview) ? data.preview : {}
  let changes = changesOf({
    before: isObj(preview.before) ? preview.before : null,
    after: isObj(preview.after) ? preview.after : null,
  })
  const proposedText = str(data.proposedText)
  // The preview hides a person's phone or link; an AI's own words are what she approves, so they replace it.
  if (proposedText) changes = changes.map((c) => (c.field === 'description' ? { ...c, hidden: false, after: proposedText } : c))
  const connectionId = str(by.connectionId)
  const accountKey = str(data.accountKey)
  return {
    id,
    accountKey: accountKey && ID.test(accountKey) ? accountKey : null,
    status: data.status as StoredStatus,
    kind: kindOf(cmd.command, args),
    command: cmd.command,
    listingId: plain(str(data.listingId)),
    connectionId: connectionId && ID.test(connectionId) ? connectionId : null,
    byAi: by.kind === 'ai',
    createdAtMs: millis(data.createdAt),
    expiresAtMs: millis(data.expiresAt),
    decidedAtMs: millis(data.decidedAt),
    resultEventId: str(data.resultEventId),
    requestEventId: str(data.requestEventId),
    staleReason: str(data.staleReason),
    wantedStatus: str(args.status),
    wantedAvailability: str(args.availability),
    changes,
    proposedText,
  }
}

// ---- the drawn state (b-ia-ap-states) ----

export type ApprovalState = 'pending' | 'approved' | 'rejected' | 'expired' | 'changed' | 'paused' | 'revoked' | 'failed'
export type Tone = 'wait' | 'good' | 'quiet' | 'bad'

export interface ConnectionFact { status: AiConnectionState; provider: AiProvider }
export type ConnectionFacts = Map<string, ConnectionFact>

/**
 * The state the row shows. A waiting request is also «En pausa» while its connection is paused and «Permiso retirado» once the
 * connection is gone; past its time it is «Venció» even before the server's sweep marks it (it cannot be approved either way).
 */
export function stateOf(a: Approval, connections: ConnectionFacts, nowMs: number): ApprovalState {
  if (a.status === 'approved') return 'approved'
  if (a.status === 'rejected') return 'rejected'
  if (a.status === 'expired') return 'expired'
  if (a.status === 'stale') return 'changed'
  if (a.status === 'failed') return 'failed'
  if (a.expiresAtMs !== null && nowMs >= a.expiresAtMs) return 'expired'
  const c = a.connectionId ? connections.get(a.connectionId) : undefined
  if (a.byAi && !c) return 'revoked'
  if (c) {
    if (c.status === 'paused') return 'paused'
    if (['revoked', 'role_changed', 'suspended', 'denied'].includes(c.status)) return 'revoked'
  }
  return 'pending'
}

/** Only a waiting request in a working connection can be approved or rejected. */
export const canDecide = (s: ApprovalState) => s === 'pending'

export const STATE_CHIP: Record<ApprovalState, { label: string; tone: Tone }> = {
  pending: { label: STATE.pending, tone: 'wait' },
  approved: { label: STATE.approved, tone: 'good' },
  rejected: { label: STATE.rejected, tone: 'quiet' },
  expired: { label: STATE.expired, tone: 'quiet' },
  changed: { label: STATE.changed, tone: 'wait' },
  paused: { label: STATE.paused, tone: 'quiet' },
  revoked: { label: STATE.revoked, tone: 'bad' },
  failed: { label: 'NO SE PUDO', tone: 'quiet' },
}

/** How many wait for her: only those she can still decide. */
export function pendingCount(items: Approval[], connections: ConnectionFacts, nowMs: number): number {
  return items.filter((a) => canDecide(stateOf(a, connections, nowMs))).length
}

// ---- IA-30b: several waiting changes, approved together (all or none) ----

/** The server's own ceiling for one «Aprobar los N cambios». */
export const MANY_MAX = 10
/** Changes asked within this long of the first one belong together. */
const TOGETHER_MS = 10 * 60 * 1000
/**
 * Only edits of a price or a description are offered together (the drawn «Aprobar los 4 cambios»). The server accepts any change
 * Deshacer can reverse, but a publication, a status or a removal is always decided on its own page, where she sees what it will be.
 */
const TOGETHER_KINDS: readonly string[] = ['price', 'description']

/**
 * A change that can be approved in a group: a price or a description, and exactly ONE change she can read in full. A request that
 * also touches something else, or whose words are hidden from her, is decided on its own page (it is never approved blind).
 */
export const bulkable = (a: Approval): boolean => TOGETHER_KINDS.includes(a.kind) && a.changes.length === 1 && !a.changes[0]!.hidden

export interface ApprovalGroup { key: string; connectionId: string; items: Approval[] }

/**
 * Decidable changes that the same connection asked for together become ONE group of at least two (and at most MANY_MAX); the rest
 * stay one by one. Never two requests on the same listing, never a removal or anything the server will not approve together.
 */
export function groupApprovals(live: Approval[], connections: ConnectionFacts, nowMs: number): { groups: ApprovalGroup[]; single: Approval[] } {
  const ok = (a: Approval) => a.byAi && a.connectionId !== null && a.listingId !== null && bulkable(a) && canDecide(stateOf(a, connections, nowMs))
  const byConn = new Map<string, Approval[]>()
  const single: Approval[] = []
  for (const a of live) {
    if (!ok(a)) { single.push(a); continue }
    const list = byConn.get(a.connectionId!) ?? []
    list.push(a)
    byConn.set(a.connectionId!, list)
  }
  const groups: ApprovalGroup[] = []
  for (const [connectionId, list] of byConn) {
    list.sort((x, y) => (x.createdAtMs ?? 0) - (y.createdAtMs ?? 0) || x.id.localeCompare(y.id))
    let open: Approval[] = []
    const close = () => {
      if (open.length >= 2) groups.push({ key: open.map((a) => a.id).join(','), connectionId, items: open })
      else single.push(...open)
      open = []
    }
    for (const a of list) {
      const start = open[0]?.createdAtMs ?? null
      const sameListing = open.some((o) => o.listingId === a.listingId)
      const tooFar = start !== null && (a.createdAtMs ?? 0) - start > TOGETHER_MS
      if (open.length >= MANY_MAX || tooFar || sameListing) {
        if (sameListing && open.length < MANY_MAX && !tooFar) { single.push(a); continue }
        close()
      }
      open.push(a)
    }
    close()
  }
  return { groups, single }
}

/** «ChatGPT quiere cambiar 4 precios» when they are all alike, else «quiere hacer N cambios». */
export function manyHeading(items: Approval[], ai: string): string {
  const n = items.length
  const kind = items[0]?.kind
  if (kind && items.every((a) => a.kind === kind)) {
    if (kind === 'price') return `${ai} quiere cambiar ${n} precios`
    if (kind === 'description') return `${ai} quiere cambiar ${n} descripciones`
  }
  return `${ai} quiere hacer ${n} cambios`
}

// ---- words ----

const TZ = 'America/Lima'
const ymd = (t: number) => new Date(t).toLocaleDateString('en-CA', { timeZone: TZ })
/** «9:12», «17:20»: 24-hour, no leading zero on the hour. */
export const clock = (t: number) => {
  const p = new Intl.DateTimeFormat('en-GB', { hour: 'numeric', minute: '2-digit', hourCycle: 'h23', timeZone: TZ }).formatToParts(new Date(t))
  return `${Number(p.find((x) => x.type === 'hour')?.value ?? 0)}:${p.find((x) => x.type === 'minute')?.value ?? '00'}`
}

/** «hoy 9:12», «ayer 17:20», «mañana 8:52», «lun 11:02» (24-hour, Lima). */
export function dayTime(t: number | null, nowMs: number, long = false): string {
  if (t === null) return '—'
  const day = ymd(t)
  if (day === ymd(nowMs)) return `hoy ${clock(t)}`
  if (day === ymd(nowMs - 86_400_000)) return `ayer ${clock(t)}`
  if (day === ymd(nowMs + 86_400_000)) return `mañana ${clock(t)}`
  const wd = new Date(t).toLocaleDateString('es-PE', { weekday: long ? 'long' : 'short', timeZone: TZ }).replace('.', '')
  return `${wd} ${clock(t)}`
}

/** «hoy a las 8:52» for the page's second line. */
export const atTime = (t: number | null, nowMs: number): string => {
  const d = dayTime(t, nowMs, true)
  return d === '—' ? d : d.replace(' ', ' a las ')
}

const lower = (s: string) => (s ? s[0]!.toLowerCase() + s.slice(1) : s)

const STATUS_WORD: Record<string, string> = { paused: 'Pausada', sold: 'Vendida', rented: 'Alquilada', active: 'Activa', draft: 'Borrador' }

/** The row's title: what is asked, naming the listing («Casa en Castilla»). */
export function titleOf(a: Approval, label: string): string {
  const what = lower(label) || 'una propiedad'
  switch (a.kind) {
    case 'publish': return `Publicar ${what}`
    case 'price': return `Cambiar el precio de ${what}`
    case 'description': return `Cambiar la descripción de ${what}`
    case 'delete': return `Quitar ${what}`
    case 'status': return `Marcar ${what} como ${lower(STATUS_WORD[a.wantedStatus ?? ''] ?? 'otro estado')}`
    case 'availability': return `Marcar ${what} como ${a.wantedAvailability === 'reserved' ? 'reservada' : 'disponible'}`
    default: return `Cambiar ${what}`
  }
}

/** The page's heading in the drawing's voice: «ChatGPT quiere publicar una casa» / «quería» / «publicó». */
export function headingOf(a: Approval, state: ApprovalState, ai: string): string {
  const verbs: Record<ApprovalKind, [string, string, string]> = {
    publish: ['quiere publicar una casa', 'quería publicar una casa', 'publicó una casa'],
    price: ['quiere cambiar un precio', 'quería cambiar un precio', 'cambió un precio'],
    description: ['quiere cambiar una descripción', 'quería cambiar una descripción', 'cambió la descripción'],
    delete: ['quiere quitar una casa', 'quería quitar una casa', 'quitó una casa'],
    status: ['quiere cambiar el estado de una casa', 'quería cambiar el estado de una casa', 'cambió el estado de una casa'],
    availability: ['quiere cambiar la disponibilidad', 'quería cambiar la disponibilidad', 'cambió la disponibilidad'],
    other: ['quiere hacer un cambio', 'quería hacer un cambio', 'hizo un cambio'],
  }
  const v = verbs[a.kind]
  return `${ai} ${state === 'approved' ? v[2] : state === 'pending' ? v[0] : v[1]}`
}

/** «Espera tu sí: …» (the one line saying what saying yes does). */
export function whyWaits(a: Approval): string {
  switch (a.kind) {
    case 'publish': return 'Publica algo que todos verán'
    case 'price': return 'Cambia el precio'
    case 'description': return 'Cambia el texto de la publicación'
    case 'delete': return 'Quita la publicación'
    case 'status': return 'Cambia el estado de la publicación'
    case 'availability': return 'Cambia la disponibilidad'
    default: return 'Hace un cambio'
  }
}

/** What the row's second line says, per state (b-ia-ap-states). */
export function stateLine(a: Approval, state: ApprovalState, ai: string, nowMs: number): string {
  switch (state) {
    case 'pending': return `${ai} · pedido ${clock(a.createdAtMs ?? nowMs)}`
    case 'approved': return `${ai} · aprobada ${dayTime(a.decidedAtMs, nowMs)}`
    case 'rejected': return `${ai} · rechazada ${dayTime(a.decidedAtMs, nowMs)}`
    case 'expired': return `${ai} · venció ${dayTime(a.expiresAtMs, nowMs)}`
    case 'changed': return `${ai} · la publicación cambió ${a.decidedAtMs ? clock(a.decidedAtMs) : ''}`.trim()
    case 'paused': return `${ai} · conexión en pausa`
    case 'revoked': return `${ai} · retiraste el permiso`
    default: return `${ai} · no se aplicó`
  }
}

export const providerOfApproval = (a: Approval, connections: ConnectionFacts): string => {
  const c = a.connectionId ? connections.get(a.connectionId) : undefined
  return c ? providerName(c.provider) : 'Tu IA'
}

/** «Publicaciones · Preparar» — every command an AI can queue lives in this group. */
export const permissionLine = 'Publicaciones · Preparar'

export const stateBanner = (s: ApprovalState): { title: string; line: string; tone: 'yellow' | 'grey' | 'green' | 'red' } | null => {
  switch (s) {
    case 'changed': return { title: DETAIL.staleTitle, line: DETAIL.staleLine, tone: 'yellow' }
    case 'expired': return { title: DETAIL.expiredTitle, line: DETAIL.expiredLine, tone: 'grey' }
    case 'rejected': return { title: DETAIL.rejectedTitle, line: DETAIL.rejectedLine, tone: 'grey' }
    case 'paused': return { title: DETAIL.pausedTitle, line: DETAIL.pausedLine, tone: 'grey' }
    case 'revoked': return { title: DETAIL.revokedTitle, line: DETAIL.revokedLine, tone: 'red' }
    case 'failed': return { title: DETAIL.failedTitle, line: DETAIL.failedLine, tone: 'grey' }
    default: return null
  }
}
