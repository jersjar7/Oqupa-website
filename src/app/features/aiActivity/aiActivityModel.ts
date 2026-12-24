// IA-32 — what «Actividad de tu IA» decides, as plain functions (no React). The rows are the server's `activity` documents (platform
// spec 05 §1): the ones an AI wrote, and the ones she wrote when she approved what an AI prepared. This works out the words, the
// filters and whether DESHACER may be offered; the server still refuses anything it cannot undo, in its own Spanish.
import type { ActivityEvent } from '@/app/features/activity/lib/activityDisplay'
import { changesOf, type FieldChange } from '@/app/features/activity/lib/activityDisplay'
import { clock, plain, type Approval } from '@/app/features/aiApprovals/approvalsModel'

const AI_NAMES: Record<string, string> = { claude: 'Claude', chatgpt: 'ChatGPT' }
export const aiNameOf = (client: string | null): string => (client && AI_NAMES[client.toLowerCase()]) || 'Tu IA'

export type FeedKind = 'publish' | 'price' | 'description' | 'delete' | 'status' | 'availability' | 'refused' | 'waiting' | 'other'
export type Filter = 'all' | 'changes' | 'refused' | 'waiting'
export type Outcome = 'done' | 'undone' | 'refused' | 'unavailable' | 'waiting'

export interface FeedItem {
  id: string
  event: ActivityEvent
  at: Date | null
  ai: string
  provider: string | null
  kind: FeedKind
  outcome: Outcome
  /** The AI prepared it and she approved it: the approval that carried it. */
  viaApproval: Approval | null
  /** A waiting request's approval (to open it). */
  waitingApproval: Approval | null
  listingId: string | null
}

/** The neutral line Oqupa answers an AI for anything not available to the account (decision #20): the row reads «No disponible». */
export const NEUTRAL_UNAVAILABLE = 'Esto no está disponible para esta cuenta.'
const isNeutral = (m: string | undefined) => (m ?? '').replace(/\s+/g, ' ').trim().startsWith('Esto no está disponible para esta cuenta')

const AI_COMMANDS = new Set(['listing.update', 'listing.setStatus', 'listing.setAvailability', 'listing.delete'])

function kindOf(e: ActivityEvent): FeedKind {
  if (e.result === 'refused') return 'refused'
  if (e.result === 'pending_approval') return 'waiting'
  const after = e.after ?? {}
  switch (e.command) {
    case 'listing.setStatus': return after.status === 'active' ? 'publish' : 'status'
    case 'listing.setAvailability': return 'availability'
    case 'listing.delete': return 'delete'
    case 'listing.update': return 'price' in after ? 'price' : 'description' in after ? 'description' : 'other'
    default: return 'other'
  }
}

/**
 * The feed: every row an AI wrote (applied, refused, waiting) plus every row of hers that carried an approved AI request. Newest
 * first. Her own undo rows are left out (the row they reversed says «Deshecho»), and so is everything that is not an AI's work.
 */
export function buildFeed(events: ActivityEvent[], approvals: Approval[], nameOfApproval?: (a: Approval) => string): FeedItem[] {
  const byResult = new Map(approvals.filter((a) => a.byAi && a.resultEventId).map((a) => [a.resultEventId!, a]))
  const byRequest = new Map(approvals.filter((a) => a.byAi && a.requestEventId).map((a) => [a.requestEventId!, a]))
  const items: FeedItem[] = []
  for (const e of events) {
    if (e.command === 'undo' || e.command.startsWith('approval.')) continue
    const viaApproval = byResult.get(e.id) ?? null
    const aiActor = e.actor.kind === 'ai'
    if (!aiActor && !viaApproval) continue
    if (aiActor && !AI_COMMANDS.has(e.command) && e.result === 'applied') continue
    const kind = kindOf(e)
    const unavailable = e.result === 'refused' && isNeutral(e.refusal?.message)
    items.push({
      id: e.id,
      event: e,
      at: e.at,
      ai: aiActor ? aiNameOf(e.actor.client) : viaApproval && nameOfApproval ? nameOfApproval(viaApproval) : 'Tu IA',
      provider: aiActor ? (e.actor.client ?? '').toLowerCase() || null : null,
      kind,
      outcome: e.result === 'refused' ? (unavailable ? 'unavailable' : 'refused') : e.result === 'pending_approval' ? 'waiting' : e.undo?.undoneByEventId ? 'undone' : 'done',
      viaApproval,
      waitingApproval: e.result === 'pending_approval' ? byRequest.get(e.id) ?? null : null,
      listingId: e.target?.kind === 'listing' ? plain(e.target.id) : null,
    })
  }
  return items.sort((a, b) => (b.at?.getTime() ?? Infinity) - (a.at?.getTime() ?? Infinity))
}

export function matches(i: FeedItem, f: Filter): boolean {
  if (f === 'all') return true
  if (f === 'changes') return i.outcome === 'done' || i.outcome === 'undone'
  if (f === 'refused') return i.outcome === 'refused' || i.outcome === 'unavailable'
  return i.outcome === 'waiting'
}

/** The row's title: «ChatGPT publicó una casa», «Claude pidió una edición que no se hizo». */
export function titleOf(i: FeedItem): string {
  const after = i.event.after ?? {}
  const ai = i.ai
  if (i.outcome === 'refused' || i.outcome === 'unavailable') {
    return i.event.command === 'listing.update' ? `${ai} pidió una edición que no se hizo` : `${ai} pidió algo que no se hizo`
  }
  if (i.outcome === 'waiting') {
    const asked: Record<string, string> = {
      'listing.setStatus': after.status === 'active' ? 'publicar una casa' : 'cambiar el estado de una casa',
      'listing.update': 'cambiar una publicación', 'listing.delete': 'quitar una casa', 'listing.setAvailability': 'cambiar la disponibilidad',
    }
    return `${ai} pidió ${asked[i.event.command] ?? 'hacer un cambio'}`
  }
  switch (i.kind) {
    case 'publish': return `${ai} publicó una casa`
    case 'price': return `${ai} cambió un precio`
    case 'description': return `${ai} cambió la descripción`
    case 'delete': return `${ai} quitó una casa`
    case 'status': return `${ai} ${after.status === 'paused' ? 'pausó una casa' : after.status === 'sold' ? 'marcó una casa como vendida' : after.status === 'rented' ? 'marcó una casa como alquilada' : 'cambió el estado de una casa'}`
    case 'availability': return `${ai} marcó una casa como ${after.availability === 'reserved' ? 'reservada' : 'disponible'}`
    default: return `${ai} hizo un cambio`
  }
}

const cap = (t: string) => (t ? t[0]!.toUpperCase() + t.slice(1) : t)

/** The row's second line: the property, and how it came about («ChatGPT lo preparó · aprobaste 9:27»). */
export function subLine(i: FeedItem, label: string): string {
  const parts: string[] = []
  if (label) parts.push(label)
  if (i.outcome === 'refused' || i.outcome === 'unavailable') {
    parts.push(i.outcome === 'unavailable' ? 'esto no está disponible para esta cuenta · no se hizo nada' : i.event.refusal?.message || 'No se hizo nada.')
    return cap(parts.join(' · '))
  }
  if (i.outcome === 'waiting') { parts.push('espera tu respuesta'); return cap(parts.join(' · ')) }
  if (i.viaApproval) {
    const ap = i.viaApproval.decidedAtMs ?? i.at?.getTime() ?? null
    parts.push(`${i.ai === 'Tu IA' ? 'Tu IA' : i.ai} lo preparó`, `aprobaste${ap ? ` ${clock(ap)}` : ''}`)
  } else if (i.event.actor.kind === 'ai') parts.push(`${i.ai} lo hizo con tu sí`)
  if (i.kind === 'delete') parts.push('está en Papelera')
  return cap(parts.join(' · '))
}

export type Icon = 'upload' | 'file' | 'tag' | 'trash' | 'shield' | 'ban' | 'repeat' | 'clock'
export function iconOf(i: FeedItem): Icon {
  if (i.outcome === 'refused') return 'shield'
  if (i.outcome === 'unavailable') return 'ban'
  if (i.outcome === 'waiting') return 'clock'
  return ({ publish: 'upload', price: 'tag', description: 'file', delete: 'trash', status: 'repeat', availability: 'repeat', other: 'file' } as Record<FeedKind, Icon>)[i.kind] ?? 'file'
}

// ---- Deshacer ----

/** What the server's `undo` can reverse (functions/lib/gateway/commands/undo.js UNDOABLE_BY_COMMAND). KEEP EQUAL. */
const UNDOABLE: Record<string, readonly string[]> = {
  'listing.update': ['description'],
  'listing.setStatus': ['status'],
  'listing.setAvailability': ['availability', 'reservedAt', 'reservedConfirmedAt'],
}

/**
 * Whether the row offers DESHACER: everything the server checks on the row itself (applied, possible, not undone, inside its window, a kind
 * it can reverse, a version to compare), in HER account. Whether someone edited the listing since is known only to the server, which
 * refuses with its own sentence — and then the page shows the drawn «Ya no se puede deshacer».
 */
export function canUndoAi(e: ActivityEvent, myUid: string | null | undefined, now: Date = new Date()): boolean {
  if (!myUid || e.accountKey !== myUid) return false
  const u = e.undo
  if (e.result !== 'applied' || !u || u.possible !== true || u.undoneByEventId) return false
  if (!u.until || now.getTime() > u.until.getTime()) return false
  const fields = UNDOABLE[e.command]
  if (!fields || e.target?.kind !== 'listing' || !Number.isInteger(e.after?.version)) return false
  const changed = Object.keys(e.after ?? {}).filter((f) => f !== 'version')
  return changed.length > 0 && changed.every((f) => fields.includes(f))
}

/** The confirm window's line: what comes back. */
export function undoWords(i: Pick<FeedItem, 'kind'>): string {
  return ({
    description: 'La descripción vuelve a como estaba antes de este cambio.',
    status: 'La publicación vuelve al estado que tenía antes de este cambio.',
    publish: 'La publicación vuelve al estado que tenía antes de este cambio.',
    availability: 'La disponibilidad vuelve a como estaba antes de este cambio.',
  } as Record<string, string>)[i.kind] ?? 'Lo que cambió vuelve a como estaba antes.'
}

export const undoOfRow = (events: ActivityEvent[], rowId: string): ActivityEvent | null => events.find((x) => x.undo?.undoOfEventId === rowId) ?? null

export const fieldChanges = (e: ActivityEvent): FieldChange[] => changesOf(e)

// ---- days ----

const TZ = 'America/Lima'
const ymd = (t: number) => new Date(t).toLocaleDateString('en-CA', { timeZone: TZ })
const MONTHS = ['ENERO', 'FEBRERO', 'MARZO', 'ABRIL', 'MAYO', 'JUNIO', 'JULIO', 'AGOSTO', 'SEPTIEMBRE', 'OCTUBRE', 'NOVIEMBRE', 'DICIEMBRE']

/** «HOY · 9 DE DICIEMBRE», «AYER · 8 DE DICIEMBRE», «LUN · 7 DE DICIEMBRE». */
export function dayHeading(at: Date | null, nowMs: number): string {
  if (!at) return 'HACE UN MOMENTO'
  const t = at.getTime()
  const [y, m, d] = ymd(t).split('-').map(Number)
  const date = `${d} DE ${MONTHS[(m ?? 1) - 1]}`
  void y
  if (ymd(t) === ymd(nowMs)) return `HOY · ${date}`
  if (ymd(t) === ymd(nowMs - 86_400_000)) return `AYER · ${date}`
  return `${new Date(t).toLocaleDateString('es-PE', { weekday: 'short', timeZone: TZ }).replace('.', '').toUpperCase()} · ${date}`
}

export const PERIODS = [
  { id: 'today', label: 'Hoy', days: 1 },
  { id: 'week', label: 'Últimos 7 días', days: 7 },
  { id: 'month', label: 'Últimos 30 días', days: 30 },
  { id: 'all', label: 'Todo', days: 0 },
] as const
export type PeriodId = (typeof PERIODS)[number]['id']

export function inPeriod(at: Date | null, period: PeriodId, nowMs: number): boolean {
  const p = PERIODS.find((x) => x.id === period)!
  if (p.days === 0 || !at) return true
  if (p.id === 'today') return ymd(at.getTime()) === ymd(nowMs)
  return nowMs - at.getTime() <= p.days * 86_400_000
}

export function groupByDay<T extends { at: Date | null }>(items: T[], nowMs: number): Array<{ heading: string; items: T[] }> {
  const out: Array<{ heading: string; items: T[] }> = []
  for (const i of items) {
    const h = dayHeading(i.at, nowMs)
    const last = out[out.length - 1]
    if (last && last.heading === h) last.items.push(i)
    else out.push({ heading: h, items: [i] })
  }
  return out
}

// ---- the rate limit (w-ia-ratelimit) ----

/** How long a «Demasiados pedidos seguidos» refusal keeps the connection reading as «Esperando unos minutos». */
export const RATE_WAIT_MS = 10 * 60_000

/** Whether this AI's newest refusal is the rate limit and recent: the connection page then says it is waiting a few minutes. */
export function rateLimitedNow(events: ActivityEvent[], provider: string, nowMs: number): boolean {
  const mine = events.filter((e) => e.actor.kind === 'ai' && (e.actor.client ?? '').toLowerCase() === provider && e.at)
  const newest = mine.sort((a, b) => b.at!.getTime() - a.at!.getTime())[0]
  return !!newest && newest.result === 'refused' && newest.refusal?.code === 'rate_limited' && nowMs - newest.at!.getTime() <= RATE_WAIT_MS
}
