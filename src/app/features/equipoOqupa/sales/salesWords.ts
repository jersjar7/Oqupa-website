/**
 * NEG-36 — the words of «Para contactar» (concept F11). Pure: the server states the facts, this says them.
 */
import type { EmailState, SalesList, SalesRow, SalesTab } from './salesApi'

const DAY_MS = 86_400_000
const LIMA_OFFSET_MS = 5 * 3_600_000 // Peru: UTC−5 all year

const limaDay = (ms: number) => Math.floor((ms - LIMA_OFFSET_MS) / DAY_MS)

/** «hoy», «ayer», «hace 3 días» (Lima days); '' when the date is unknown. */
export function agoWord(sinceMs: number | null | undefined, nowMs: number): string {
  if (typeof sinceMs !== 'number' || !Number.isFinite(sinceMs)) return ''
  const days = Math.max(0, limaDay(nowMs) - limaDay(sinceMs))
  if (days === 0) return 'hoy'
  if (days === 1) return 'ayer'
  return `hace ${days} días`
}

/** POR QUÉ APARECE. */
export function reasonWord(row: Pick<SalesRow, 'reason' | 'sinceMs'>, nowMs: number): string {
  const { code, n } = row.reason
  switch (code) {
    case 'opened_checkout': {
      const ago = agoWord(row.sinceMs, nowMs)
      return ago ? `Abrió la página de pago ${ago} y no pagó` : 'Abrió la página de pago y no pagó'
    }
    case 'team': return `${n ?? 2} asesores publican a su nombre`
    case 'payment_failed': return 'No pudimos cobrar su plan'
    case 'plan_ended': return 'Su plan terminó'
    default: return 'Creó su página, no activó Negocio'
  }
}

/** «Inmobiliaria · 42 propiedades». */
export function whoLine(row: Pick<SalesRow, 'listings'>): string {
  const n = row.listings
  if (typeof n !== 'number') return 'Inmobiliaria'
  if (n === 0) return 'Inmobiliaria · sin propiedades'
  return `Inmobiliaria · ${n} ${n === 1 ? 'propiedad' : 'propiedades'}`
}

export const TAB_ORDER: readonly SalesTab[] = ['new', 'lapsed', 'contacted']
const TAB_LABEL: Record<SalesTab, string> = { new: 'Nuevas', lapsed: 'Dejaron de pagar', contacted: 'Ya contactadas' }

/** «Nuevas · 4». */
export const tabLabel = (tab: SalesTab, counts: SalesList['counts'] | undefined): string =>
  `${TAB_LABEL[tab]} · ${counts?.[tab] ?? 0}`

export const emptyLine: Record<SalesTab, string> = {
  new: 'Cuando una inmobiliaria cree su página y no active Negocio, aparece aquí.',
  lapsed: 'Cuando un plan termine o no se pueda cobrar, aparece aquí.',
  contacted: 'Aquí quedan las que ya contactaste.',
}

/** The email button: its words, and whether it can be pressed. `none` has no button at all. */
export function emailButton(state: EmailState): { label: string; enabled: boolean } | null {
  switch (state) {
    case 'send': return { label: 'Enviar correo', enabled: true }
    case 'resend': return { label: 'Reenviar correo', enabled: true }
    case 'sent': return { label: 'Correo enviado', enabled: false }
    case 'opted-out': return { label: 'Pidió no recibir', enabled: false }
    case 'no-email': return { label: 'Sin correo', enabled: false }
    default: return null
  }
}

/** WhatsApp with the message ready, to the creator's celular. */
export function whatsappHref(digits: string, name: string): string {
  const text = `Hola, soy del equipo de Oqupa. Vi que creaste la página de ${name} en Oqupa. ¿Te cuento cómo Oqupa Negocio puede ayudarte?`
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`
}

export const FOOT_NOTE = 'El correo llega a quien creó la página.'
