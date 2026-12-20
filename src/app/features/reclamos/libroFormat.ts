/**
 * PUB-05 — the bandeja's words: dates, the plazo bar and reclamo or queja.
 * Pure; the business days themselves are counted on the server (Peru's
 * holidays, lib/libro.js), which sends `daysLeft`.
 */

const SHORT = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'set', 'oct', 'nov', 'dic']
const LONG = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']

const parts = (day: string | null | undefined) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day ?? '')
  return m ? { y: m[1]!, m: Number(m[2]) - 1, d: Number(m[3]) } : null
}

/** '2026-12-31' → '31 dic'. */
export function shortDay(day: string | null | undefined): string {
  const p = parts(day)
  return p ? `${p.d} ${SHORT[p.m]}` : ''
}

/** '2026-12-08' → '8 de diciembre de 2026'. */
export function longDay(day: string | null | undefined): string {
  const p = parts(day)
  return p ? `${p.d} de ${LONG[p.m]} de ${p.y}` : ''
}

/** A Lima calendar day for an instant: 1765224360000 → '2026-12-08'. */
export function limaDay(ms: number): string {
  return new Date(ms - 5 * 3600_000).toISOString().slice(0, 10)
}

/** '18 dic, 11:20' (Lima) for an instant. */
export function limaWhen(ms: number | null | undefined): string {
  if (typeof ms !== 'number') return ''
  const iso = new Date(ms - 5 * 3600_000).toISOString()
  return `${shortDay(iso.slice(0, 10))}, ${iso.slice(11, 16)}`
}

/** The law's 15 business days (DS 011-2011-PCM art. 6). */
export const PLAZO_DAYS = 15
/** The bar turns red with this many business days left (the concept, w-ops-libro). */
export const URGENT_DAYS = 3

const dias = (n: number) => (n === 1 ? '1 día hábil' : `${n} días hábiles`)

/** The plazo bar: what it says, how full it is, and whether it is red. */
export function plazo(daysLeft: number, total = PLAZO_DAYS): { text: string; filled: number; urgent: boolean; late: boolean } {
  if (daysLeft < 0) return { text: `Vencida hace ${dias(-daysLeft)}`, filled: 1, urgent: true, late: true }
  if (daysLeft === 0) return { text: 'Vence hoy', filled: 1, urgent: true, late: false }
  const text = daysLeft === 1 ? 'Queda 1 día hábil' : `Quedan ${daysLeft} días hábiles`
  const filled = Math.min(1, Math.max(0, (total - daysLeft) / total))
  return { text, filled, urgent: daysLeft <= URGENT_DAYS, late: false }
}

/**
 * Reclamo or queja, as the team handles it, with the person's own mark when
 * it differs (art. 6: a queja about a product or service is a reclamo).
 */
export function typeOf(h: { type: string | null; handledAs: string | null }): { label: string; note: string | null } {
  const handled = h.handledAs === 'queja' ? 'queja' : 'reclamo'
  const label = handled === 'queja' ? 'Queja' : 'Reclamo'
  if (!h.type) return { label, note: 'no marcó el tipo' }
  if (h.type !== handled) return { label, note: `marcó «${h.type}»` }
  return { label, note: null }
}

/** 29.9, 'PEN' → 'S/ 29.90'; 4.99, 'USD' → 'US$ 4.99'. */
export function money(amount: number | null | undefined, currency: string | null | undefined): string {
  if (typeof amount !== 'number' || !Number.isFinite(amount)) return ''
  const n = amount.toFixed(2)
  if (currency === 'USD') return `US$ ${n}`
  if (currency === 'PEN') return `S/. ${n}`
  return n
}

/** «Respondida el 18 dic, a tiempo» / «…, fuera de plazo». */
export function answeredLine(answerDate: string | null, onTime: boolean | null): string {
  return `Respondida el ${shortDay(answerDate)}, ${onTime ? 'a tiempo' : 'fuera de plazo'}`
}

/** The bandeja's short form: «15 dic · a tiempo» / «15 dic · fuera de plazo». */
export function answeredShort(answerDate: string | null, onTime: boolean | null): string {
  return `${shortDay(answerDate)} · ${onTime ? 'a tiempo' : 'fuera de plazo'}`
}

export const REPLY_BY_LABEL: Record<string, string> = {
  email: 'por correo',
  letter: 'por carta',
  both: 'por carta y por correo',
}
