// PUB-10 — one listing's numbers in the concept's look (board w-numbers):
// four totals, opens per day, Cómo llegaron. Only words and sums over what the
// server sent (ADR-058); nothing estimated. Counts read as digits, 0 stays 0
// (ADR-053/054).

import type { Block, PeriodKey, Series, Sources } from './types'
import { trendSeries } from './selectors'
import { fmt, moreDataText, pronoun, shortDay, SOURCE_LABELS, TYPE_SINGULAR } from './words'

const MONTHS_LONG = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'setiembre', 'octubre', 'noviembre', 'diciembre']

/** "Números de tu casa en Castilla". */
export function numbersTitle(propertyType: string | null | undefined, district: string | null | undefined): string {
  const word = (propertyType && TYPE_SINGULAR[propertyType]) || 'propiedad'
  return `Números de tu ${word}${district ? ` en ${district}` : ''}`
}

/** '2026-10-08' → '8 de octubre' (the year only when it is not `today`'s). */
export function longDay(day: string, today: string): string {
  const [y = 0, m = 1, d = 1] = day.split('-').map(Number)
  const thisYear = Number(today.slice(0, 4))
  return `${d} de ${MONTHS_LONG[m - 1] ?? ''}${y !== thisYear ? ` de ${y}` : ''}`
}

/**
 * The period switch. The server keeps 90 days; that period reads "Todo" only
 * while it holds everything we counted for the listing, never otherwise.
 */
export function periodOptions(longestIsAll: boolean): Array<{ value: PeriodKey; label: string }> {
  return [
    { value: '7', label: '7 días' },
    { value: '30', label: '30 días' },
    { value: '90', label: longestIsAll ? 'Todo' : '90 días' },
  ]
}

const BEFORE: Record<PeriodKey, string> = { '7': 'semana anterior', '30': 'mes anterior', '90': '90 días anteriores' }
const THE: Record<PeriodKey, string> = { '7': 'la', '30': 'el', '90': 'los' }

/**
 * A total's line under its number: "+48 vs. mes anterior". No period before
 * to compare with → when counting began, if known. Never a made-up change.
 */
export function changeLine(
  current: number | null,
  previous: number | null | undefined,
  period: PeriodKey,
  countingSince: string | null | undefined,
): { text: string; up: boolean | null } | null {
  if (current === null) return null
  if (previous === null || previous === undefined) {
    return countingSince ? { text: `Sin comparación: contamos desde el ${shortDay(countingSince)}`, up: null } : null
  }
  const diff = current - previous
  if (diff === 0) return { text: `Igual que ${THE[period]} ${BEFORE[period]}`, up: null }
  return { text: `${diff > 0 ? '+' : '−'}${fmt(Math.abs(diff))} vs. ${BEFORE[period]}`, up: diff > 0 }
}

/**
 * VAR-60: the change as a whole percent, as the phone's cards draw it
 * («+12%»). Nothing when there is no before to compare with (or it was 0).
 */
export function percentLine(current: number | null, previous: number | null | undefined): { text: string; up: boolean | null } | null {
  if (current === null || previous === null || previous === undefined || previous === 0) return null
  const pct = Math.round(((current - previous) / previous) * 100)
  if (pct === 0) return { text: '0%', up: null }
  return { text: `${pct > 0 ? '+' : '−'}${Math.abs(pct)}%`, up: pct > 0 }
}

/** One line under the four totals when the period before started before counting did. */
export function noComparisonText(period: PeriodKey, countingSince: string): string {
  return `Sin comparación con ${THE[period]} ${BEFORE[period]}: contamos desde el ${shortDay(countingSince)}.`
}

const addDays = (day: string, n: number) => {
  const d = new Date(`${day}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

/** The first day of the period before: as many days as this one, right before it. */
export function previousFrom(block: Pick<Block, 'from' | 'to'>): string {
  const len = Math.round((Date.parse(`${block.to}T00:00:00Z`) - Date.parse(`${block.from}T00:00:00Z`)) / 86_400_000) + 1
  return addDays(block.from, -len)
}

/**
 * Whether the four totals may show a change, and the one line said instead
 * when not (review 1 #2): never under "Todo"; never against days the listing
 * was not yet published (its 0s would read as growth); never against a period
 * before counting began.
 */
export function comparison(
  block: Pick<Block, 'from' | 'to' | 'previous'>,
  period: PeriodKey,
  opts: { isAll: boolean; publishedDay: string | null | undefined; countingSince: string | null | undefined; propertyType?: string | null },
): { compare: boolean; note: string | null } {
  if (opts.isAll) return { compare: false, note: null }
  if (!block.previous) return { compare: false, note: opts.countingSince ? noComparisonText(period, opts.countingSince) : null }
  if (opts.publishedDay && opts.publishedDay > previousFrom(block)) {
    return { compare: false, note: `Sin comparación con ${THE[period]} ${BEFORE[period]}: ${pronoun(opts.propertyType)} publicaste el ${shortDay(opts.publishedDay)}.` }
  }
  return { compare: true, note: null }
}

/**
 * The first day of the period the listing was live (review 2 #5, 3 #1): its
 * publication day, unless the series shows it on screen earlier (a listing
 * turned back on gets a new publication day, but its earlier days still count
 * in the totals). Never later than the period's last day.
 */
export function liveFrom(series: Series | undefined, block: Pick<Block, 'from' | 'to'>, publishedDay: string | null | undefined): string {
  if (!publishedDay || publishedDay <= block.from) return block.from
  const firstActive = trendSeries(series, block).find((p) => p.shown > 0 || p.seen > 0)?.day
  const start = firstActive && firstActive < publishedDay ? firstActive : publishedDay
  return start > block.to ? block.to : start
}

/** "El día con más: 24 nov, 5 veces." — a tie names the latest day. */
export function busiestDayText(points: Array<{ day: string; seen: number }>, propertyType?: string | null): string | null {
  if (!points.length) return null
  let best: { day: string; seen: number } | null = null
  for (const p of points) if (!best || p.seen >= best.seen) best = p
  if (!best || best.seen <= 0) return `Ningún día ${pronoun(propertyType)} abrieron: 0 veces en estos días.`
  return `El día con más: ${shortDay(best.day)}, ${fmt(best.seen)} ${best.seen === 1 ? 'vez' : 'veces'}.`
}

export interface ArrivalRow {
  key: string
  label: string
  value: number
  /** Enlaces compartidos: which link, by name (AN-03). */
  detail?: string
}

export type Arrivals =
  | { kind: 'thin'; text: string }
  | { kind: 'rows'; rows: ArrivalRow[]; total: number; addsUp: boolean }
  | { kind: 'platform'; rows: ArrivalRow[]; total: number }

/** Every arrival that is a link someone passed on, in the order the share kit lists them. */
// 'facebook' is not here: the website files Instagram visits and Meta ad clicks under it too (review 2 #3).
const SHARED = ['whatsapp', 'whatsapp_estado', 'instagram_story', 'ficha_qr', 'owner_report', 'share']
const SHARED_DETAIL: Record<string, string> = { share: 'Otro enlace' }

/**
 * Cómo llegaron. The server records how a person arrived (ADR-058 R1) as:
 * inside Oqupa (the map, a list, saved homes — not told apart yet), a shared
 * link, a Google search, or nothing to tell (typed, or an app that sends no
 * referrer). Opens without a recorded arrival (before it was recorded, older
 * apps) get their own "Sin dato" row so the rows add up to the opens without
 * guessing.
 */
export function arrivalRows(sources: Sources | undefined, opens: number): Arrivals {
  const s: Sources = sources ?? { status: 'too-few', n: 0, min: 10 }
  if (s.status !== 'ok') return { kind: 'thin', text: moreDataText('sources', s) }
  const parts = s.parts ?? {}
  const n = (k: string) => Number(parts[k]) || 0

  if (s.kind === 'platform') {
    // The server files the Apple TV app with the phone apps (ADR-059).
    const rows: ArrivalRow[] = [
      { key: 'app', label: 'En las apps (celular o TV)', value: n('app') },
      { key: 'web', label: 'En la web', value: n('web') },
    ]
    const recorded = rows.reduce((t, r) => t + r.value, 0)
    if (opens > recorded) rows.push({ key: 'unknown', label: 'Sin dato', value: opens - recorded })
    return { kind: 'platform', rows, total: Math.max(recorded, opens) }
  }

  const shared = SHARED.filter((k) => n(k) > 0)
  const known = new Set(['direct', 'google', 'facebook', ...SHARED])
  const others = n('other') + Object.keys(parts).filter((k) => !known.has(k) && k !== 'other').reduce((t, k) => t + n(k), 0)
  const rows: ArrivalRow[] = [
    { key: 'direct', label: 'Dentro de Oqupa', value: n('direct') },
    {
      key: 'shared',
      label: 'Enlaces compartidos',
      value: shared.reduce((t, k) => t + n(k), 0),
      ...(shared.length ? { detail: shared.map((k) => `${SHARED_DETAIL[k] ?? SOURCE_LABELS[k] ?? k} ${fmt(n(k))}`).join(' · ') } : {}),
    },
    ...(n('facebook') > 0 ? [{ key: 'facebook', label: 'Facebook o Instagram', value: n('facebook') }] : []),
    ...(n('google') > 0 ? [{ key: 'google', label: 'Búsqueda en Google', value: n('google') }] : []),
    { key: 'other', label: 'Directo u otros', value: others },
  ]
  const recorded = rows.reduce((t, r) => t + r.value, 0)
  const missing = opens - recorded
  if (missing > 0) rows.push({ key: 'unknown', label: 'Sin dato', value: missing })
  return { kind: 'rows', rows, total: Math.max(recorded, opens), addsUp: missing >= 0 }
}
