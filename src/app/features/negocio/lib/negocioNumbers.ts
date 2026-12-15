// NEG-20 — the arithmetic behind the business Resumen and Propiedades. Only
// sums and slices of what the server built (AN-02's teamAnalytics, LST-01's
// per-listing records); nothing estimated, nothing ranked. Counts are digits
// and 0 stays 0 (ADR-053/054).

import type { ListingStatus } from '@/app/components/ui/StatusChip'
import { daysBetween } from '@/app/features/analytics/selectors'
import { shortDay } from '@/app/features/analytics/words'

/** The four counts the team page and a listing's record share (spec 04 §4.7). */
export interface Counts {
  shown: number
  seen: number
  saved: number
  /** null before WhatsApp taps were recorded — never a made-up 0. */
  whatsapp: number | null
}

export interface PeriodCounts {
  from: string
  to: string
  totals: Counts
  previous: Counts | null
}

/** teamAnalytics/{inmId}, the parts the Resumen reads. */
export interface TeamNumbers {
  inmId: string
  today: string
  dataTo: string
  countingSince: Record<string, string | null>
  activeListings: number
  period30: PeriodCounts
  series: { start: string; shown: number[]; seen: number[] } | null
}

const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0)
const text = (v: unknown): string => (typeof v === 'string' ? v : '')
const DAY = /^\d{4}-\d{2}-\d{2}$/

export function countsFrom(raw: unknown): Counts {
  const t = (raw ?? {}) as Record<string, unknown>
  return {
    shown: num(t.shown),
    seen: num(t.seen),
    saved: num(t.saved),
    whatsapp: t.whatsapp === null || t.whatsapp === undefined ? null : num(t.whatsapp),
  }
}

export function periodFrom(raw: unknown): PeriodCounts | null {
  const p = (raw ?? null) as Record<string, unknown> | null
  if (!p || !DAY.test(text(p.from)) || !DAY.test(text(p.to))) return null
  return {
    from: text(p.from),
    to: text(p.to),
    totals: countsFrom(p.totals),
    previous: p.previous ? countsFrom(p.previous) : null,
  }
}

/** The server's document, read carefully: a malformed one is no page (null), never zeros. */
export function teamNumbersFrom(inmId: string, raw: unknown): TeamNumbers | null {
  const d = (raw ?? null) as Record<string, unknown> | null
  if (!d) return null
  const periods = (d.periods ?? {}) as Record<string, unknown>
  const period30 = periodFrom(periods['30'])
  if (!period30) return null
  const s = (d.series ?? null) as Record<string, unknown> | null
  const series = s && DAY.test(text(s.start)) && Array.isArray(s.seen)
    ? { start: text(s.start), shown: Array.isArray(s.shown) ? s.shown.map(num) : [], seen: s.seen.map(num) }
    : null
  const since = (d.countingSince ?? {}) as Record<string, unknown>
  return {
    inmId,
    today: text(d.today),
    dataTo: text(d.dataTo),
    countingSince: Object.fromEntries(Object.entries(since).map(([k, v]) => [k, typeof v === 'string' ? v : null])),
    activeListings: num(d.activeListings),
    period30,
    series,
  }
}

/** The 30-day counts of one listing's record (ownerListingAnalytics), or null when it has none. */
export function listingPeriod30(raw: unknown): PeriodCounts | null {
  const d = (raw ?? null) as Record<string, unknown> | null
  if (!d) return null
  return periodFrom(((d.periods ?? {}) as Record<string, unknown>)['30'])
}

/**
 * The rows' sum — what the Resumen's totals must equal (the plan's gate).
 * WhatsApp stays null only when no row has it recorded.
 */
export function sumCounts(rows: Array<Counts | null>): Counts {
  const out: Counts = { shown: 0, seen: 0, saved: 0, whatsapp: null }
  for (const r of rows) {
    if (!r) continue
    out.shown += r.shown
    out.seen += r.seen
    out.saved += r.saved
    if (r.whatsapp !== null) out.whatsapp = (out.whatsapp ?? 0) + r.whatsapp
  }
  return out
}

export interface WeekBar {
  /** The week's first day, '2026-12-07'. */
  from: string
  to: string
  /** "7 dic" — the week's first day, as the concept labels its bars. */
  label: string
  value: number
}

/**
 * «Las abrieron, por semana»: seven-day weeks ending on the last counted day
 * (yesterday), newest last, at most `max`. A week the series does not cover
 * completely is left out, so a short first week never reads as a drop.
 */
export function weeklyOpens(series: TeamNumbers['series'], lastDay: string, max = 8): WeekBar[] {
  if (!series || !DAY.test(lastDay)) return []
  const days = daysBetween(series.start, lastDay)
  if (days.length === 0) return []
  const byDay = new Map<string, number>()
  days.forEach((day, k) => { if (k < series.seen.length) byDay.set(day, series.seen[k] ?? 0) })
  const out: WeekBar[] = []
  for (let end = days.length - 1; end - 6 >= 0 && out.length < max; end -= 7) {
    const week = days.slice(end - 6, end + 1)
    if (!week.every((d) => byDay.has(d))) break
    out.unshift({
      from: week[0]!,
      to: week[6]!,
      label: shortDay(week[0]!),
      value: week.reduce((s, d) => s + (byDay.get(d) ?? 0), 0),
    })
  }
  return out
}

// ── Listings ────────────────────────────────────────────────────────────────

/** The statuses the nightly counts (owner-analytics OWNER_STATUSES): only these are rows. */
export const ROW_STATUSES = ['active', 'deactivated', 'expired', 'sold', 'rented'] as const
export type RowStatus = (typeof ROW_STATUSES)[number]

export const isRowStatus = (s: unknown): s is RowStatus => typeof s === 'string' && (ROW_STATUSES as readonly string[]).includes(s)

/** The status word on screen (ADR-071 words: Disponible, never Activo). An old «expired» is paused. */
export function chipStatus(s: RowStatus): ListingStatus {
  switch (s) {
    case 'active': return 'available'
    case 'sold': return 'sold'
    case 'rented': return 'rented'
    default: return 'paused'
  }
}

export type StatusFilter = 'all' | 'available' | 'paused' | 'sold' | 'rented'

export function matchesStatus(s: RowStatus, f: StatusFilter): boolean {
  return f === 'all' || chipStatus(s) === f
}

export function statusCounts(statuses: RowStatus[]): Record<StatusFilter, number> {
  const out: Record<StatusFilter, number> = { all: statuses.length, available: 0, paused: 0, sold: 0, rented: 0 }
  for (const s of statuses) out[chipStatus(s) as Exclude<StatusFilter, 'all'>] += 1
  return out
}

/** "Buenos días" in Lima's hours, whatever the computer's clock zone. */
export function greeting(now: Date = new Date()): string {
  const hour = Number(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Lima', hour: 'numeric', hourCycle: 'h23' }).format(now))
  if (hour >= 5 && hour < 12) return 'Buenos días'
  if (hour >= 12 && hour < 19) return 'Buenas tardes'
  return 'Buenas noches'
}

/** "Carla Zapata" → "Carla". */
export const firstName = (name: string): string => name.trim().split(/\s+/)[0] ?? ''

/** "1 propiedad" / "3 propiedades" (0 stays 0). */
export const propiedades = (n: number): string => `${n.toLocaleString('en-US')} ${n === 1 ? 'propiedad' : 'propiedades'}`
