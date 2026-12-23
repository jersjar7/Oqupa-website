// STU-L2 — the small pure rules of the credit pages: the request id kept per attempt, the purchase poll, the price
// lines, and the Movimientos rows (titles, chips, signed credits, Lima dates).
import { formatApproxSoles } from '@/lib/fxRate'
import { BUCKET_LABEL, BUY, CHIPS, KIND_TITLE, type ChipKey } from './studioCreditsWords'
import type { Movement, PurchaseStatus, Outcome } from './studioCreditsService'

/**
 * One request id per attempt: the same id is handed back while the same package stays chosen and the last call has not
 * failed, so a double click reaches the server as one request (it answers with the same session).
 */
export function createRequestIds(make: () => string = () => crypto.randomUUID()) {
  let packageId: string | null = null
  let id: string | null = null
  return {
    get(pkg: string): string {
      if (id === null || packageId !== pkg) { packageId = pkg; id = make() }
      return id
    },
    /** After a failed call: the next attempt is a new one. */
    reset() { packageId = null; id = null },
  }
}

export const POLL_EVERY_MS = 3000
export const POLL_UP_TO_MS = 60000

export type PollResult = { status: 'done'; credits: number } | { status: 'failed' } | { status: 'stopped' } | { status: 'timeout' }

/**
 * Asks the server how a purchase stands every 3 s, up to 60 s. Only the server's own 'done' counts as done; a read that
 * fails is simply asked again. `wait` and `isStopped` are injected so a test needs no real time.
 */
export async function pollPurchase(
  read: () => Promise<Outcome<{ purchase: PurchaseStatus }>>,
  opts: { wait?: (ms: number) => Promise<void>; isStopped?: () => boolean; everyMs?: number; upToMs?: number } = {},
): Promise<PollResult> {
  const every = opts.everyMs ?? POLL_EVERY_MS
  const upTo = opts.upToMs ?? POLL_UP_TO_MS
  const wait = opts.wait ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)))
  let waited = 0
  for (;;) {
    if (opts.isStopped?.()) return { status: 'stopped' }
    const out = await read()
    if (opts.isStopped?.()) return { status: 'stopped' }
    if (out.ok) {
      if (out.purchase.status === 'done') return { status: 'done', credits: out.purchase.credits }
      if (out.purchase.status === 'failed') return { status: 'failed' }
    }
    if (waited >= upTo) return { status: 'timeout' }
    await wait(every)
    waited += every
  }
}

/** «US$ 4.99» from the server's cents, or «US$ —» when the server sent no price. */
export const usdLine = (cents: number | null): string => (cents === null ? BUY.priceNone : `US$ ${(cents / 100).toFixed(2)}`)
/** «aprox. S/. 18.70», or «aprox. S/ —» with no price or no usable rate. */
export const approxLine = (cents: number | null, rate: number | null | undefined): string =>
  (cents === null ? null : formatApproxSoles(cents, rate)) ?? BUY.approxNone

// ── Movimientos ─────────────────────────────────────────────────────────────

export const titleOf = (m: Movement): string => KIND_TITLE[m.kind] ?? 'Movimiento'
export const bucketOf = (m: Movement): string | null => (m.bucket ? BUCKET_LABEL[m.bucket] : null)

/** «+30» / «−5» (a real minus sign). */
export const signed = (n: number): string => (n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : '0')

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'set', 'oct', 'nov', 'dic']
const MONTHS_LONG = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'setiembre', 'octubre', 'noviembre', 'diciembre']
// Lima has no daylight saving: always UTC-5.
const lima = (ms: number) => new Date(ms - 5 * 3600000)
const two = (n: number) => String(n).padStart(2, '0')

/** «23 dic · 09:40», Lima time. */
export function whenLine(ms: number): string {
  const d = lima(ms)
  return `${d.getUTCDate()}\u00a0${MONTHS[d.getUTCMonth()]}\u00a0·\u00a0${two(d.getUTCHours())}:${two(d.getUTCMinutes())}`
}
/** «14 de enero», Lima time. */
export function renewDate(ms: number): string {
  const d = lima(ms)
  return `${d.getUTCDate()} de ${MONTHS_LONG[d.getUTCMonth()]}`
}
/** The row's second line: the server's detail, then the date. */
export const detailLine = (m: Movement): string => (m.detail ? `${m.detail} · ${whenLine(m.atMs)}` : whenLine(m.atMs))

export type ChipCounts = Record<ChipKey, number>
export function chipCounts(rows: Movement[]): ChipCounts {
  const c: ChipCounts = { all: rows.length, used: 0, released: 0, buy: 0, expired: 0 }
  for (const r of rows) c[r.filter] += 1
  return c
}
export const filterRows = (rows: Movement[], key: ChipKey): Movement[] => (key === 'all' ? rows : rows.filter((r) => r.filter === key))
export const chipLabels = CHIPS
