// NEG-24 — Analítica for an inmobiliaria: the arithmetic behind the Equipo tab
// and the asesor's own view. Only what AN-02's nightly build wrote
// (teamAnalytics/{inmId}, teamMemberAnalytics/{inmId}_{uid}, spec 04 §4.7),
// read carefully and added up; nothing estimated, nothing ranked.
//
// DIRECTION rule 9: people are listed by name, never by a number. No rank,
// share, percentage, score or "best" — a test pins the words on the page.
import type { PeriodKey, Series, Sources } from '@/app/features/analytics/types'
import { periodFrom, sumCounts, type Counts, type PeriodCounts } from './negocioNumbers'

export const PERIOD_KEYS: PeriodKey[] = ['7', '30', '90']

export type Periods = Partial<Record<PeriodKey, PeriodCounts>>

export interface AsesorRow {
  uid: string
  /** null when the member has no name on file — shown as «Sin nombre». */
  name: string | null
  activeListings: number
  periods: Periods
}

export interface TeamAnalytics {
  inmId: string
  today: string
  dataTo: string
  countingSince: { counts: string | null; whatsapp: string | null }
  activeListings: number
  periods: Periods
  series: Series | null
  asesores: AsesorRow[]
  /** Days with nobody in charge, or someone no longer on the team. */
  others: { activeListings: number; periods: Periods }
}

/** teamMemberAnalytics/{inmId}_{uid}: one asesor's own row, nothing about anyone else. */
export interface MemberAnalytics {
  inmId: string
  uid: string
  name: string | null
  today: string
  dataTo: string
  countingSince: { counts: string | null; whatsapp: string | null }
  activeListings: number
  periods: Periods
}

const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0)
const text = (v: unknown): string => (typeof v === 'string' ? v : '')
const DAY = /^\d{4}-\d{2}-\d{2}$/

function periodsFrom(raw: unknown): Periods {
  const p = (raw ?? {}) as Record<string, unknown>
  const out: Periods = {}
  for (const k of PERIOD_KEYS) {
    const block = periodFrom(p[k])
    if (block) out[k] = block
  }
  return out
}

function sinceFrom(raw: unknown): { counts: string | null; whatsapp: string | null } {
  const s = (raw ?? {}) as Record<string, unknown>
  return {
    counts: DAY.test(text(s.counts)) ? text(s.counts) : null,
    whatsapp: DAY.test(text(s.whatsapp)) ? text(s.whatsapp) : null,
  }
}

const nameOf = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null)

/** Spanish order, accents and case ignored — the server's order, kept even if a row arrives out of it. */
export const byName = (a: { name: string | null; uid: string }, b: { name: string | null; uid: string }): number =>
  (a.name ?? '').localeCompare(b.name ?? '', 'es', { sensitivity: 'base' }) || (a.uid < b.uid ? -1 : a.uid > b.uid ? 1 : 0)

/** The whole team page. A malformed document is no page (null), never zeros. */
export function teamAnalyticsFrom(inmId: string, raw: unknown): TeamAnalytics | null {
  const d = (raw ?? null) as Record<string, unknown> | null
  if (!d) return null
  const periods = periodsFrom(d.periods)
  if (!periods['30']) return null
  const s = (d.series ?? null) as Record<string, unknown> | null
  const series: Series | null = s && DAY.test(text(s.start)) && Array.isArray(s.seen)
    ? { start: text(s.start), shown: Array.isArray(s.shown) ? s.shown.map(num) : [], seen: s.seen.map(num), contacts: [] }
    : null
  const asesores = (Array.isArray(d.asesores) ? d.asesores : [])
    .map((r) => (r ?? {}) as Record<string, unknown>)
    .filter((r) => typeof r.uid === 'string' && r.uid)
    .map((r) => ({ uid: text(r.uid), name: nameOf(r.name), activeListings: num(r.activeListings), periods: periodsFrom(r.periods) }))
    .sort(byName)
  const o = (d.others ?? {}) as Record<string, unknown>
  return {
    inmId,
    today: text(d.today),
    dataTo: text(d.dataTo),
    countingSince: sinceFrom(d.countingSince),
    activeListings: num(d.activeListings),
    periods,
    series,
    asesores,
    others: { activeListings: num(o.activeListings), periods: periodsFrom(o.periods) },
  }
}

export function memberAnalyticsFrom(raw: unknown): MemberAnalytics | null {
  const d = (raw ?? null) as Record<string, unknown> | null
  if (!d || typeof d.uid !== 'string' || typeof d.inmId !== 'string') return null
  const periods = periodsFrom(d.periods)
  if (!periods['30']) return null
  return {
    inmId: d.inmId,
    uid: d.uid,
    name: nameOf(d.name),
    today: text(d.today),
    dataTo: text(d.dataTo),
    countingSince: sinceFrom(d.countingSince),
    activeListings: num(d.activeListings),
    periods,
  }
}

const ZERO: Counts = { shown: 0, seen: 0, saved: 0, whatsapp: null }

export interface EquipoLine {
  key: string
  uid: string | null
  name: string
  activeListings: number
  counts: Counts
}

export interface EquipoTable {
  rows: EquipoLine[]
  /** «Sin asesor»: days nobody on the team was in charge. Only when it holds something. */
  others: EquipoLine | null
  total: EquipoLine
  /** The rows (and Sin asesor) add up to the inmobiliaria's totals — the plan's gate. */
  addsUp: boolean
}

const same = (a: Counts, b: Counts) =>
  a.shown === b.shown && a.seen === b.seen && a.saved === b.saved && (a.whatsapp ?? 0) === (b.whatsapp ?? 0)

/**
 * The Equipo table for one period: one line per seated asesor by name, the
 * «Sin asesor» line, and the inmobiliaria's total — which is the server's own
 * total, so the page can say (and a test can check) that the lines add up.
 */
export function equipoTable(team: TeamAnalytics, period: PeriodKey, inmName: string, names: Record<string, string> = {}): EquipoTable {
  const at = (p: Periods): Counts => p[period]?.totals ?? ZERO
  // A row the nightly wrote without a name takes the team's (membership.team); the order stays by name.
  const rows = team.asesores
    .map((a) => ({ uid: a.uid, name: a.name ?? (names[a.uid]?.trim() || null), a }))
    .sort(byName)
    .map(({ uid, name, a }) => ({ key: uid, uid, name: name ?? 'Sin nombre', activeListings: a.activeListings, counts: at(a.periods) }))
  const oc = at(team.others.periods)
  const othersHold = team.others.activeListings > 0 || oc.shown + oc.seen + oc.saved + (oc.whatsapp ?? 0) > 0
  const others = othersHold
    ? { key: '_others', uid: null, name: 'Sin asesor', activeListings: team.others.activeListings, counts: oc }
    : null
  const total = { key: '_total', uid: null, name: inmName, activeListings: team.activeListings, counts: at(team.periods) }
  const sum = sumCounts([...rows.map((r) => r.counts), oc])
  return { rows, others, total, addsUp: same(sum, total.counts) }
}

/**
 * «Cómo llegaron» for the whole inmobiliaria: each listing's recorded arrivals
 * added up. Only a listing whose own record passed its threshold has parts;
 * the rest of the opens become «Sin dato» on the card (never guessed).
 */
export function sumSources(list: Array<Sources | null | undefined>): Sources {
  const parts: Record<string, number> = {}
  let n = 0
  let any = false
  for (const s of list) {
    if (!s || s.status !== 'ok' || s.kind !== 'via') continue
    any = true
    n += num(s.n)
    for (const [k, v] of Object.entries(s.parts ?? {})) parts[k] = (parts[k] ?? 0) + num(v)
  }
  return any ? { status: 'ok', kind: 'via', n, parts } : { status: 'too-few', n: 0, min: 10 }
}

/** "2026-12" — the month of claimOpportunity's counter (the server's clock is UTC). */
export function claimMonthNow(now: Date = new Date()): string {
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`
}

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
export const monthName = (ym: string): string => MONTHS[Number(ym.slice(5, 7)) - 1] ?? ''

/** Opportunities taken this month: the counter claimOpportunity keeps; 0 when it belongs to an earlier month. */
export function claimsUsed(user: { claimsThisMonth?: unknown; claimMonth?: unknown } | null | undefined, now: Date = new Date()): number {
  if (!user || user.claimMonth !== claimMonthNow(now)) return 0
  return num(user.claimsThisMonth)
}
