/**
 * NEG-34 — the words and numbers of Oportunidades' monthly allowance (LEAD-00):
 * a Negocio team has 5 a month shared by everyone in it («3 de hasta 5»); an
 * approved asesor without Negocio has 1 («0 de 1»). Pure, so the page, the phone
 * detail and the tests all say the same thing. The server decides (LEAD-04's
 * claimOpportunity); this only shows.
 */

export type AllowanceScope = 'team' | 'asesor'

export interface AllowanceInput {
  scope: AllowanceScope
  /** The inmobiliaria's name, or «Tú». */
  name: string
  /** null: not known (the read failed) — nothing is blocked and no number is shown. */
  used: number | null
  limit: number
  /** "2026-12" (Lima). */
  month: string
}

export interface Allowance extends AllowanceInput {
  who: string
  percent: number
  atLimit: boolean
  /** «¿Necesitas más? Escríbenos» — teams only (concept I72). */
  needMore: boolean
}

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']

/** The Lima calendar month, "2026-12" — the server's month for the counters (Lima is UTC-5, no daylight saving). */
export function limaMonth(now: Date = new Date()): string {
  const lima = new Date(now.getTime() - 5 * 3600_000)
  return `${lima.getUTCFullYear()}-${String(lima.getUTCMonth() + 1).padStart(2, '0')}`
}

export const monthWord = (month: string): string => MONTHS[Number(month.slice(5, 7)) - 1] ?? ''

/** «1 de enero» — the day the count starts again. */
export function nextMonthDay(month: string): string {
  const m = Number(month.slice(5, 7))
  return `1 de ${MONTHS[m % 12]}`
}

export function allowanceOf(i: AllowanceInput): Allowance {
  const used = i.used ?? 0
  return {
    ...i,
    who: `${i.name} · ${monthWord(i.month)}`,
    percent: i.used === null || i.limit <= 0 ? 0 : Math.min(100, Math.round((used / i.limit) * 100)),
    atLimit: i.used !== null && used >= i.limit,
    needMore: i.scope === 'team' && i.used !== null && used >= i.limit,
  }
}

export function counterText(a: Allowance): string {
  if (a.used === null) return `${a.limit} al mes`
  return a.scope === 'team' ? `${a.used} de hasta ${a.limit}` : `${a.used} de ${a.limit}`
}

export function atLimitSentence(a: Allowance): string {
  return a.scope === 'team'
    ? `Tu equipo usó las ${a.limit} de este mes.`
    : `Ya usaste tu oportunidad de este mes. Se renueva el ${nextMonthDay(a.month)}.`
}

/** The small line beside the button. «Tu oportunidad» only for the asesor with his single one. */
export function offerLine(a: Allowance): string {
  const base = 'Si te elige, recibes su WhatsApp.'
  return a.scope === 'asesor' ? `Es tu oportunidad de ${monthWord(a.month)}. ${base}` : base
}

export function sinceText(date: Date | undefined, now: Date = new Date()): string {
  if (!date) return ''
  const hours = Math.floor((now.getTime() - date.getTime()) / 3600_000)
  if (hours < 1) return 'hace unos minutos'
  if (hours < 24) return `hace ${hours} h`
  const days = Math.floor(hours / 24)
  return days === 1 ? 'ayer' : `hace ${days} días`
}

export function ofrecieronText(count: number, max: number): string {
  if (count <= 0) return 'Nadie ofreció todavía'
  return `${count} de ${max} ${count === 1 ? 'ofreció' : 'ofrecieron'}`
}
