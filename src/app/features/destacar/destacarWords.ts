// PUB-25 — the words of Destacar's review (E13, L59) and of «Destacada» (E15, L64): the property named by its type
// and the end day as Lima reads it. Pure; no React.
import { formatMoney, getPriceSuffix } from '@/lib/formatters'
import { PROPERTY_TYPE_LABELS } from '@/types/enums'
import type { Currency, RentalDurationType } from '@/types/enums'

const NOUN: Record<string, { word: string; f: boolean }> = {
  casa: { word: 'casa', f: true },
  departamento: { word: 'departamento', f: false },
  terreno: { word: 'terreno', f: false },
  oficina: { word: 'oficina', f: true },
  local: { word: 'local comercial', f: false },
  hospedaje: { word: 'alojamiento', f: false },
  habitacion: { word: 'cuarto', f: false },
}
const FALLBACK = { word: 'propiedad', f: true }
const nounOf = (type: string | null | undefined) => (type && NOUN[type]) || FALLBACK

/** «casa», «departamento» … — the word for a property type, «propiedad» when unknown. */
export const nounWord = (type: string | null | undefined): string => nounOf(type).word

/** «Destacar tu casa» */
export const reviewTitle = (type: string | null | undefined): string => `Destacar tu ${nounOf(type).word}`

/** «Tu casa está destacada» / «Tu departamento está destacado» */
export function doneTitle(type: string | null | undefined): string {
  const n = nounOf(type)
  return `Tu ${n.word} está ${n.f ? 'destacada' : 'destacado'}`
}

const limaParts = (d: Date) => {
  const f = new Intl.DateTimeFormat('es-PE', { timeZone: 'America/Lima', day: 'numeric', month: 'long', year: 'numeric' }).formatToParts(d)
  const get = (t: string) => f.find((p) => p.type === t)?.value ?? ''
  return { day: get('day'), month: get('month'), year: get('year') }
}

/** «Hasta el 7 de enero.» — the day the 30 days end, never a countdown. The year only when it is another year. */
export function untilLine(until: Date, now: Date = new Date()): string {
  const u = limaParts(until)
  const sameYear = u.year === limaParts(now).year
  return `Hasta el ${u.day} de ${u.month}${sameYear ? '' : ` de ${u.year}`}.`
}

/** «Casa en Castilla · US$ 96,000» */
export function subtitleOf(p: { propertyType?: string; distrito?: string; price: number; currency: Currency; operationType: string; rentalDurationType?: RentalDurationType }): string {
  const type = (p.propertyType && PROPERTY_TYPE_LABELS[p.propertyType as keyof typeof PROPERTY_TYPE_LABELS]) || 'Propiedad'
  const suffix = getPriceSuffix(p.operationType, p.rentalDurationType)
  return `${type}${p.distrito ? ` en ${p.distrito}` : ''} · ${formatMoney(p.price, p.currency)}${suffix ? ` ${suffix}` : ''}`
}
