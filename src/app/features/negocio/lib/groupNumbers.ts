// NEG-37 — the arithmetic behind Grupos and a group's numbers (concept
// w-groups W-F18, w-x-groupnums W-F20). Only sums of the group's listings'
// own nightly records (ownerListingAnalytics, LST-01) — the same records
// Propiedades' rows show and the Resumen's team numbers add up (AN-02 builds
// teamAnalytics from the same listing days). So the groups plus «Sin grupo»
// are the whole inmobiliaria, and a group's weekly bars add up to its «Las
// abrieron». Listings are sorted by their opens; people never are (no ranking
// of asesores, DIRECTION rule 9). 0 stays 0 (ADR-053/054).
import type { PeriodKey } from '@/app/features/analytics/types'
import { daysBetween } from '@/app/features/analytics/selectors'
import { shortDay } from '@/app/features/analytics/words'
import { countsFrom, periodFrom, type Counts, type PeriodCounts, type WeekBar } from './negocioNumbers'
import type { Group } from '../services/groupsService'
import type { Row } from '../services/negocioService'

export const PERIOD_KEYS: PeriodKey[] = ['7', '30', '90']
const DAY = /^\d{4}-\d{2}-\d{2}$/
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0)

export interface ListingRecord {
  id: string
  /** The night it was built ('2026-12-14': days counted up to the 13th). */
  today: string
  /** Opens per day from `start`. */
  series: { start: string; seen: number[] } | null
  periods: Partial<Record<PeriodKey, PeriodCounts & { whatsappFrom?: string }>>
}

/** ownerListingAnalytics/{id}, read carefully: no document or no build day is no record (never zeros). */
export function listingRecordFrom(id: string, raw: unknown): ListingRecord | null {
  const d = (raw ?? null) as Record<string, unknown> | null
  if (!d || typeof d.today !== 'string' || !DAY.test(d.today)) return null
  const s = (d.series ?? null) as Record<string, unknown> | null
  const series = s && typeof s.start === 'string' && DAY.test(s.start) && Array.isArray(s.seen)
    ? { start: s.start, seen: s.seen.map(num) }
    : null
  const periods: ListingRecord['periods'] = {}
  const rawPeriods = (d.periods ?? {}) as Record<string, unknown>
  for (const k of PERIOD_KEYS) {
    const p = periodFrom(rawPeriods[k])
    if (!p) continue
    const from = (rawPeriods[k] as { whatsappFrom?: unknown }).whatsappFrom
    periods[k] = typeof from === 'string' && DAY.test(from) ? { ...p, whatsappFrom: from } : p
  }
  return { id, today: d.today, series, periods }
}

/**
 * The records of the newest night only. A record from an older night covers
 * other days: added in, the bars would stop matching the cards. It counts as
 * not built yet, like a listing published today.
 */
export function oneNight(records: Array<ListingRecord | null>, teamNight?: string | null): { records: ListingRecord[]; missing: number } {
  // The inmobiliaria's own night when known (teamAnalytics.today), so every group is read on the same days.
  const night = teamNight && DAY.test(teamNight) ? teamNight : records.reduce<string>((m, r) => (r && r.today > m ? r.today : m), '')
  const kept = records.filter((r): r is ListingRecord => r !== null && r.today === night)
  return { records: kept, missing: records.length - kept.length }
}

const add = (a: Counts, b: Counts): Counts => ({
  shown: a.shown + b.shown,
  seen: a.seen + b.seen,
  saved: a.saved + b.saved,
  whatsapp: a.whatsapp === null && b.whatsapp === null ? null : (a.whatsapp ?? 0) + (b.whatsapp ?? 0),
})
const ZERO: Counts = { shown: 0, seen: 0, saved: 0, whatsapp: null }

export interface GroupBlock {
  from: string
  to: string
  totals: Counts & { contacts: number }
  previous: (Counts & { contacts: number }) | null
  whatsappFrom?: string
}

/**
 * The group's cards for one period: its listings' totals added. The period
 * before only when every listing has one (the same night has the same days,
 * so all or none). Contacts are people, not additive — never summed (0, unused).
 */
export function groupBlock(records: ListingRecord[], period: PeriodKey): GroupBlock | null {
  const blocks = records.map((r) => r.periods[period]).filter((p): p is NonNullable<typeof p> => !!p)
  if (blocks.length === 0) return null
  const first = blocks[0]!
  const totals = blocks.reduce((s, b) => add(s, b.totals), ZERO)
  const previous = blocks.every((b) => b.previous) ? blocks.reduce((s, b) => add(s, b.previous!), ZERO) : null
  return {
    from: first.from,
    to: first.to,
    totals: { ...totals, contacts: 0 },
    previous: previous ? { ...previous, contacts: 0 } : null,
    ...(first.whatsappFrom ? { whatsappFrom: first.whatsappFrom } : {}),
  }
}

/**
 * «Las abrieron, por semana» over [from, to]: seven-day weeks ending on `to`
 * (yesterday), newest last; the days left at the start (30 = 4 × 7 + 2) are a
 * shorter first bar, so every day of the period is in exactly one bar and the
 * bars add up to the cards' «Las abrieron». A full week is labelled by its first
 * day, the shorter one by its days.
 */
export function periodWeeks(records: ListingRecord[], from: string, to: string): WeekBar[] {
  if (records.length === 0 || !DAY.test(from) || !DAY.test(to)) return []
  const days = daysBetween(from, to)
  if (days.length === 0) return []
  const byDay = new Map<string, number>()
  for (const r of records) {
    if (!r.series) continue
    daysBetween(r.series.start, to).forEach((day, k) => {
      if (k < r.series!.seen.length) byDay.set(day, (byDay.get(day) ?? 0) + r.series!.seen[k]!)
    })
  }
  const out: WeekBar[] = []
  for (let end = days.length - 1; end >= 0; end -= 7) {
    const week = days.slice(Math.max(0, end - 6), end + 1)
    out.unshift({
      from: week[0]!,
      to: week[week.length - 1]!,
      label: week.length === 7 ? shortDay(week[0]!) : shortRange(week[0]!, week[week.length - 1]!),
      value: week.reduce((s, d) => s + (byDay.get(d) ?? 0), 0),
    })
  }
  return out
}

/** A shorter first week says its days, so it never reads as a drop: «17–18 nov», «30 nov–1 dic». */
function shortRange(from: string, to: string): string {
  if (from === to) return shortDay(from)
  return from.slice(0, 7) === to.slice(0, 7) ? `${Number(from.slice(8))}–${shortDay(to)}` : `${shortDay(from)}–${shortDay(to)}`
}

/** Each listing with its opens in the period, most first (listings, never people); no record = null, last. */
export function opensByListing(ids: string[], records: Map<string, ListingRecord>, period: PeriodKey): Array<{ id: string; seen: number | null }> {
  const rows = ids.map((id) => {
    const p = records.get(id)?.periods[period]
    return { id, seen: p ? p.totals.seen : null }
  })
  // Stable: equal opens keep the server's order (newest first).
  return rows
    .map((r, i) => ({ r, i }))
    .sort((a, b) => (b.r.seen ?? -1) - (a.r.seen ?? -1) || a.i - b.i)
    .map(({ r }) => r)
}

export interface GroupCard {
  id: string
  name: string
  /** Its listings on the page now (the rows of Propiedades with this group). */
  count: number
  /** Up to three, in the page's order. */
  photoKeys: string[]
  /** Its 30 days: the sum of the rows' own 30 days (Propiedades' numbers). */
  shown: number
  seen: number
}

/** Grupos: each group with its listings' 30 days, by name (as the server lists them). */
export function groupCards(groups: Group[], rows: Row[]): GroupCard[] {
  return groups.map((g) => {
    const mine = rows.filter((r) => r.groupId === g.id)
    const t = mine.reduce((s, r) => (r.numbers ? add(s, r.numbers.totals) : s), countsFrom({}))
    return {
      id: g.id,
      name: g.name,
      count: mine.length,
      photoKeys: mine.map((r) => r.photoKey).filter((k): k is string => !!k).slice(0, 3),
      shown: t.shown,
      seen: t.seen,
    }
  })
}
