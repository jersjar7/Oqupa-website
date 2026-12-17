// LST-05 — groups and bulk actions for an inmobiliaria's Propiedades
// (concept w-props, w-x-movegroup, w-x-newgroup, w-x-assign). The server
// decides everything (oqupa/functions/lib/gateway/group-run.js, bulk-run.js);
// these only carry its answers to the screen.
//
//   group.list    names and how many listings each holds (no client reads `groups`)
//   group.create  a new group, by name
//   group.rename  a group's new name (NEG-37, concept w-x-renamegroup)
//   listing.bulk  one request, at most BULK_MAX listings, one batch:
//                 setGroup · assign · pause · undo (Deshacer of a batch)
//
// A selection larger than BULK_MAX goes as several requests. Every request
// keeps its key until it is answered, so a retry after a lost answer is the
// same request — the server replays what was done, never a second change.
import { call, type Refusal, type Result } from '@/app/features/inmobiliaria/services/membershipService'

export const BULK_MAX = 50

const ID = /^[A-Za-z0-9_-]{1,128}$/
const text = (v: unknown): string => (typeof v === 'string' ? v : '')

export interface Group {
  id: string
  name: string
  count: number
}

const account = (inmId: string) => ({ accountKey: `inm_${inmId}`, target: { kind: 'account', id: 'mine' } })

export async function listGroups(inmId: string, idempotencyKey: string): Promise<Result<{ groups: Group[] }>> {
  const out = await call({ command: 'group.list', ...account(inmId), args: {}, idempotencyKey })
  if (!out.ok) return out
  const raw = Array.isArray(out.data.groups) ? (out.data.groups as Record<string, unknown>[]) : []
  const groups: Group[] = []
  for (const g of raw) {
    const id = text(g.id)
    const name = text(g.name)
    if (!ID.test(id) || !name) continue
    groups.push({ id, name, count: typeof g.count === 'number' && g.count >= 0 ? g.count : 0 })
  }
  return { ok: true, groups }
}

export async function createGroup(inmId: string, name: string, idempotencyKey: string): Promise<Result<{ groupId: string }>> {
  const out = await call({ command: 'group.create', ...account(inmId), args: { name }, idempotencyKey })
  if (!out.ok) return out
  const groupId = text(out.data.groupId)
  if (!ID.test(groupId)) return { ok: false, thrown: true, code: 'error', reason: null, message: 'No pudimos completar esto. Vuelve a intentarlo.', extra: {} }
  return { ok: true, groupId }
}

/** A group's new name. The server says when the name is taken or unchanged. */
export async function renameGroup(inmId: string, groupId: string, name: string, idempotencyKey: string): Promise<Result<{ eventId: string }>> {
  const out = await call({ command: 'group.rename', accountKey: `inm_${inmId}`, target: { kind: 'group', id: groupId }, args: { name }, idempotencyKey })
  if (!out.ok) return out
  return { ok: true, eventId: text(out.data.eventId) }
}

/** The comparison key, as the server's: two names never differ only by case, accents or spaces. */
export function nameKey(name: string): string {
  return name.replace(/\s+/g, ' ').trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
}

export interface ItemResult {
  id: string
  applied: boolean
  /** Why it did not apply, as the server coded it ('stale': it changed meanwhile). */
  code: string | null
  /** The change's Actividad row — what Deshacer undoes. */
  eventId: string | null
  message: string | null
}

export interface BulkOutcome {
  /** Every item that got a definite answer. */
  items: ItemResult[]
  /** A request with no answer (network, timeout): retried with the same keys. */
  lost: boolean
  /** The first refusal's words (the server's Spanish), when nothing at all applied. */
  refusal: Refusal | null
}

export type BulkAction =
  | { action: 'setGroup'; groupId: string | null }
  | { action: 'assign'; asesorUid: string }
  | { action: 'pause'; expected: Record<string, { version: number; status: string }> }
  | { action: 'undo' }

function chunks<T>(list: T[]): T[][] {
  const out: T[][] = []
  for (let i = 0; i < list.length; i += BULK_MAX) out.push(list.slice(i, i + BULK_MAX))
  return out
}

function itemsFrom(raw: unknown): ItemResult[] {
  const list = Array.isArray(raw) ? (raw as Record<string, unknown>[]) : []
  return list.map((r) => {
    const refusal = (r.refusal ?? null) as Record<string, unknown> | null
    return {
      id: text(r.id),
      applied: r.status === 'applied',
      code: refusal ? text(refusal.code) || null : null,
      eventId: text(r.eventId) || null,
      message: refusal ? text(refusal.message) || null : null,
    }
  }).filter((r) => ID.test(r.id))
}

/**
 * One bulk action over `ids` (listing ids; event ids for undo), as many
 * requests as BULK_MAX needs. `keyFor(i)` is the key of the i-th request:
 * the caller keeps them until answered.
 */
export async function runBulk(inmId: string, ids: string[], what: BulkAction, keyFor: (chunk: number) => string): Promise<BulkOutcome> {
  const items: ItemResult[] = []
  let lost = false
  let refusal: Refusal | null = null
  const parts = chunks(ids)
  for (let i = 0; i < parts.length; i += 1) {
    const part = parts[i]!
    const args: Record<string, unknown> = { action: what.action }
    if (what.action === 'undo') args.eventIds = part
    else args.listingIds = part
    if (what.action === 'setGroup') args.groupId = what.groupId
    if (what.action === 'assign') args.asesorUid = what.asesorUid
    if (what.action === 'pause') args.expected = Object.fromEntries(part.map((id) => [id, what.expected[id]]))
    const out = await call({ command: 'listing.bulk', ...account(inmId), args, idempotencyKey: keyFor(i) })
    if (out.ok) {
      items.push(...itemsFrom(out.data.results))
      continue
    }
    if (out.thrown) {
      lost = true
      continue
    }
    // Refused: nothing in this request applied. Its items (when the server
    // judged them one by one) say why; a request refused whole says it once.
    const per = itemsFrom(out.extra.results)
    if (per.length > 0) items.push(...per)
    else items.push(...part.map((id) => ({ id, applied: false, code: out.code, eventId: null, message: out.message })))
    refusal ??= out
  }
  const anyApplied = items.some((r) => r.applied)
  return { items, lost, refusal: anyApplied ? null : refusal }
}

/** What a finished action tells the person: how many went through, and the first reason one did not. */
export function summary(outcome: BulkOutcome): { applied: number; refusedMessage: string | null } {
  const applied = outcome.items.filter((r) => r.applied).length
  const firstRefused = outcome.items.find((r) => !r.applied)
  return { applied, refusedMessage: firstRefused ? firstRefused.message ?? 'No pudimos completar esto. Vuelve a intentarlo.' : null }
}
