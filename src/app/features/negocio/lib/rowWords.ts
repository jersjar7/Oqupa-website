// NEG-20 / NEG-37 — how a listing row is named on the business pages
// (Propiedades, Grupos, a group's numbers): its price line and its place line.
import { getPriceSuffix } from '@/lib/formatters'
import { PROPERTY_TYPE_LABELS, type PropertyType, type RentalDurationType } from '@/types/enums'
import type { RowFacts } from '../services/negocioService'

/** "US$ 185,000" / "S/ 1,200 /mes"; "Sin precio" when none is set. */
export function priceLine(r: Pick<RowFacts, 'price' | 'operationType' | 'rentalDurationType'>): string {
  if (!r.price) return 'Sin precio'
  const symbol = r.price.currency === 'USD' ? 'US$' : 'S/.'
  const suffix = getPriceSuffix(r.operationType ?? '', (r.rentalDurationType ?? undefined) as RentalDurationType | undefined)
  return `${symbol} ${Math.round(r.price.amount).toLocaleString('en-US')}${suffix}`
}

/** The type alone: "Casa", "Terreno". */
export function typeWord(r: Pick<RowFacts, 'propertyType'>): string {
  return (r.propertyType && PROPERTY_TYPE_LABELS[r.propertyType as PropertyType]) || 'Propiedad'
}

/** "Casa · Los Ejidos, Piura". */
export function placeLine(r: Pick<RowFacts, 'propertyType' | 'urbanizacion' | 'district'>): string {
  const type = typeWord(r)
  const where = [r.urbanizacion, r.district].filter(Boolean).join(', ')
  return where ? `${type} · ${where}` : type
}
