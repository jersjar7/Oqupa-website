// WEB-AN (ADR-102, boards w-s-an / m-w-s-an) — the words and the drawing maths of
// Analítica → General as a mosaic. Only sums and sentences over what the server
// counted: a ratio is said as «1 de cada N» and a real zero is said, never hidden.

import type { OwnerListing, PeriodKey } from './types'
import { fmt, shortDay } from './words'

const WEEKDAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']

/** '2026-11-27' → 'viernes 27 nov'. */
export function dayName(day: string): string {
  const weekday = WEEKDAYS[new Date(`${day}T00:00:00Z`).getUTCDay()] ?? ''
  return `${weekday} ${shortDay(day)}`
}

/** «Unas 14 al día; el día con más fue el viernes 27 nov, con 20.» */
export function perDayLine(points: Array<{ day: string; seen: number }>, total: number): string | null {
  if (!points.length) return null
  let best = points[0]!
  for (const p of points) if (p.seen >= best.seen) best = p
  if (best.seen <= 0) return 'Ningún día las abrieron en estos días.'
  const avg = Math.round(total / points.length)
  const lead = avg < 1 ? 'Menos de 1 al día' : `Unas ${fmt(avg)} al día`
  return `${lead}; el día con más fue el ${dayName(best.day)}, con ${fmt(best.seen)}.`
}

/** «1 de cada 14 veces que las abrieron, alguien tocó WhatsApp para escribirte.» */
export function oneInLine(opens: number, count: number, kind: 'whatsapp' | 'saved'): string {
  if (count <= 0) return kind === 'whatsapp' ? 'Nadie tocó WhatsApp en estos días.' : 'Nadie las guardó en estos días.'
  const every = Math.round(opens / count)
  if (every <= 1) {
    return `Más de la mitad de las veces que las abrieron, ${kind === 'whatsapp' ? 'alguien tocó WhatsApp para escribirte' : 'terminó en Guardados'}.`
  }
  return kind === 'whatsapp'
    ? `1 de cada ${fmt(every)} veces que las abrieron, alguien tocó WhatsApp para escribirte.`
    : `De cada ${fmt(every)} veces que las abrieron, 1 terminó en Guardados.`
}

/** The phone's two-up card: «1 de cada 7 veces que las abrieron.» (null for a zero: the long line says it). */
export function savedShort(opens: number, count: number): string | null {
  if (count <= 0) return null
  const every = Math.round(opens / count)
  return every <= 1 ? 'Más de la mitad de las veces que las abrieron.' : `1 de cada ${fmt(every)} veces que las abrieron.`
}

/**
 * «De cada 100 veces que se mostraron, las abrieron 7.» — the 7. null when nothing was
 * shown, or when there were more opens than showings (shared links): never a rate over 100.
 */
export function openedOfHundred(shown: number, seen: number): number | null {
  if (!shown || seen > shown) return null
  return Math.round((seen / shown) * 100)
}

const BEFORE_WORDS: Record<PeriodKey, string> = { '7': 'una semana anterior', '30': 'un mes anterior', '90': 'unos 90 días anteriores' }

/** The one italic line while there is no period before to compare with. */
export function noCompareLine(period: PeriodKey, countingSince: string | null | undefined): string | null {
  if (!countingSince) return null
  return `Contamos desde el ${shortDay(countingSince)}, así que aún no hay ${BEFORE_WORDS[period]} con qué comparar.`
}

/** The listing the most opened this week (the first on a tie); null when nobody opened any. */
export function weekTop(listings: OwnerListing[]): OwnerListing | null {
  let best: OwnerListing | null = null
  for (const l of listings) {
    const n = Number(l.totals?.['7']?.seen) || 0
    if (n > 0 && (!best || n > (Number(best.totals?.['7']?.seen) || 0))) best = l
  }
  return best
}

/** The listings the most opened in the period, most first; one nobody opened is not ranked. */
export function topListings(listings: OwnerListing[], period: PeriodKey, count: number): OwnerListing[] {
  const seen = (l: OwnerListing) => Number(l.totals?.[period]?.seen) || 0
  return listings.filter((l) => seen(l) > 0).sort((a, b) => seen(b) - seen(a)).slice(0, count)
}

/** «Venta · 3 hab. · 240 m²» → «3 hab. · 240 m²»: the operation is on the listing card, not here. */
export function specsLine(sub: string | null | undefined): string {
  return (sub ?? '').split(' · ').filter((p) => p && p !== 'Venta' && p !== 'Alquiler').join(' · ')
}

/** «240 m²» out of the sub line, when it has one. */
export function areaOf(sub: string | null | undefined): string | null {
  return (sub ?? '').split(' · ').find((p) => p.endsWith('m²')) ?? null
}

export interface ChartPoint { x: number; y: number }

/**
 * The line chart without a scale (percent of the plot): the busiest day near
 * the top, zero at the bottom, the days spread across the width. A smooth line
 * and the closed shape under it for the soft fill.
 */
export function chartGeometry(values: number[]): { points: ChartPoint[]; peak: number; line: string; area: string } {
  const max = Math.max(1, ...values)
  const top = 22
  const bottom = 96
  const last = Math.max(values.length - 1, 1)
  const points = values.map((v, i) => ({ x: (i / last) * 100, y: bottom - (v / max) * (bottom - top) }))
  let peak = 0
  values.forEach((v, i) => { if (v >= (values[peak] ?? 0)) peak = i })
  if (points.length === 1) points.push({ x: 100, y: points[0]!.y })
  // Catmull-Rom to Bezier: smooth through every day without overshooting far.
  const f = (n: number) => n.toFixed(2)
  let line = `M${f(points[0]!.x)} ${f(points[0]!.y)}`
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i - 1] ?? points[i]!
    const p1 = points[i]!
    const p2 = points[i + 1]!
    const p3 = points[i + 2] ?? p2
    const clampY = (y: number) => Math.min(bottom, Math.max(top - 6, y))
    line += ` C${f(p1.x + (p2.x - p0.x) / 6)} ${f(clampY(p1.y + (p2.y - p0.y) / 6))} ${f(p2.x - (p3.x - p1.x) / 6)} ${f(clampY(p2.y - (p3.y - p1.y) / 6))} ${f(p2.x)} ${f(p2.y)}`
  }
  const area = `${line} L${f(points[points.length - 1]!.x)} 100 L${f(points[0]!.x)} 100 Z`
  return { points, peak, line, area }
}

const DAY_MS = 86_400_000
const dayString = (ms: number) => new Date(ms).toISOString().slice(0, 10)

/** The period before a block: same number of days, ending the day before it starts. */
export function previousRange(from: string, to: string): { from: string; to: string } {
  const start = Date.parse(`${from}T00:00:00Z`)
  const n = Math.round((Date.parse(`${to}T00:00:00Z`) - start) / DAY_MS) + 1
  return { from: dayString(start - n * DAY_MS), to: dayString(start - DAY_MS) }
}

/** «+18 %» up, «−12 %» down; null when there is nothing before to compare or the change rounds to 0 %. */
export function compareChip(seen: number, previousSeen: number | undefined): { text: string; up: boolean } | null {
  if (!previousSeen || previousSeen <= 0) return null
  const pct = Math.round(((seen - previousSeen) / previousSeen) * 100)
  if (pct === 0) return null
  return { text: `${pct > 0 ? '+' : '−'}${fmt(Math.abs(pct))} %`, up: pct > 0 }
}

/** «Unas 17 al día: 75 más que en los 30 días anteriores.» */
export function compareLine(points: Array<{ day: string; seen: number }>, seen: number, previousSeen: number, period: PeriodKey): string | null {
  if (!points.length) return null
  const avg = Math.round(seen / points.length)
  const lead = avg < 1 ? 'Menos de 1 al día' : `Unas ${fmt(avg)} al día`
  const diff = seen - previousSeen
  const tail = diff === 0 ? `igual que en los ${period} días anteriores` : `${fmt(Math.abs(diff))} ${diff > 0 ? 'más' : 'menos'} que en los ${period} días anteriores`
  return `${lead}: ${tail}.`
}

/** «Antes, del 7 nov al 6 dic, las abrieron 420 veces.» */
export function beforeCaption(from: string, to: string, previousSeen: number): string {
  const r = previousRange(from, to)
  return `Antes, del ${shortDay(r.from)} al ${shortDay(r.to)}, las abrieron ${fmt(previousSeen)} ${previousSeen === 1 ? 'vez' : 'veces'}.`
}

/** How many of the owner's properties someone opened in the last 7 days. */
export function openedThisWeek(listings: OwnerListing[]): number {
  return listings.filter((l) => (Number(l.totals?.['7']?.seen) || 0) > 0).length
}

/** «6 de cada 10 llegaron desde el mapa o las listas de Oqupa; 74, por un enlace compartido.» */
export function arrivalSentence(rows: Array<{ key: string; value: number }>, total: number): string | null {
  if (total <= 0) return null
  const v = (k: string) => rows.find((r) => r.key === k)?.value ?? 0
  const tenths = Math.round((v('direct') / total) * 10)
  const shared = v('shared')
  const inside = tenths > 0 ? `${tenths} de cada 10 llegaron desde el mapa o las listas de Oqupa` : ''
  if (inside && shared > 0) return `${inside}; ${fmt(shared)}, por un enlace compartido.`
  if (inside) return `${inside}.`
  if (shared > 0) return `${fmt(shared)} llegaron por un enlace compartido.`
  return null
}
