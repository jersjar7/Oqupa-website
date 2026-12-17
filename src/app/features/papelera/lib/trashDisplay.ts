// F-06 on the website — reading a Papelera entry and the words around it.
//
// An entry (`trash/{propertyId}_{n}`, oqupa/functions/lib/gateway/commands/
// papelera.js trashEntryForDelete) holds the listing and property as they were
// when removed. Restoring is possible while it is `kept`, `restorable` and
// before `purgeAt` (the server's checkRestorable; the server decides, this only
// keeps the list honest). Words are the concept's (report/web.html
// w-x-delete, w-ia-act-trash, w-ia-act-trash-restore).
import { PROPERTY_TYPE_LABELS } from '@/types/enums'
import type { PropertyType } from '@/types/enums'
import { isMasculineType } from '@/lib/countWords'

export interface TrashEntry {
  /** The Papelera id: what listing.restore targets. */
  id: string
  state: string | null
  restorable: boolean
  deletedAt: Date | null
  purgeAt: Date | null
  removedByMe: boolean
  /**
   * IA-28: for an approved Quitar, who asked (the server records it from the
   * approval, lib/gateway/papelera-run.js approvedRequester). Null otherwise.
   */
  requestedBy: { kind: 'ai'; provider: 'claude' | 'chatgpt' | null } | { kind: 'asistente' } | null
  propertyType: PropertyType | null
  distrito: string | null
  /** R2 key or legacy URL of the first photo. */
  photo: string | null
  price: { amount: number; currency: string } | null
}

/**
 * The line under Restaurar's question (w-ia-act-trash-restore), agreeing with
 * the type (IA-29): "desactivada … publicarla" for a casa, "desactivado …
 * publicarlo" for a departamento or terreno. Restore never publishes (05 §2.0).
 */
export function restoreLine(e: Pick<TrashEntry, 'propertyType'>): string {
  return isMasculineType(e.propertyType)
    ? 'Vuelve a Mis propiedades desactivado; tú decides cuándo publicarlo de nuevo.'
    : 'Vuelve a Mis propiedades desactivada; tú decides cuándo publicarla de nuevo.'
}

/** The toast after Restaurar or Deshacer, agreeing with the type (IA-29). */
export function restoredToast(propertyType?: string | null): string {
  return `Volvió a Mis propiedades, ${isMasculineType(propertyType) ? 'desactivado' : 'desactivada'}.`
}
/** Papelera's one line (w-ia-act-trash). */
export const TRASH_LINE = 'Lo que se quitó se puede recuperar durante 30 días.'
/** ALN-05 (w-papelera-empty): the empty state's line. */
export const TRASH_EMPTY_LINE = 'Lo que quites de Mis propiedades se puede recuperar aquí durante 30 días.'

function dateOf(v: unknown): Date | null {
  if (v instanceof Date) return v
  if (v && typeof (v as { toMillis?: unknown }).toMillis === 'function') return new Date((v as { toMillis: () => number }).toMillis())
  return null
}

function obj(v: unknown): Record<string, unknown> | null {
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null
}

function firstString(v: unknown): string | null {
  return Array.isArray(v) && typeof v[0] === 'string' && v[0] ? v[0] : null
}

export function trashFromDoc(id: string, data: unknown, myUid?: string | null): TrashEntry | null {
  const d = obj(data)
  if (!d) return null
  const property = obj(d.property)
  const listing = obj(d.listing)
  const location = obj(property?.location)
  const media = obj(property?.media) ?? obj(listing?.media)
  const type = typeof property?.propertyType === 'string' && property.propertyType in PROPERTY_TYPE_LABELS
    ? (property.propertyType as PropertyType)
    : null
  const price = obj(listing?.price)
  const by = obj(d.deletedBy)
  const me = myUid ?? (typeof d.accountKey === 'string' ? d.accountKey : null)
  return {
    id,
    state: typeof d.state === 'string' ? d.state : null,
    restorable: d.restorable === true,
    deletedAt: dateOf(d.deletedAt),
    purgeAt: dateOf(d.purgeAt),
    removedByMe: !!me && by?.uid === me,
    requestedBy: requesterOf(by),
    propertyType: type,
    distrito: typeof location?.distrito === 'string' && location.distrito ? location.distrito : null,
    photo: firstString(media?.photoKeys) ?? firstString(media?.propertyPhotoUrls),
    price: price && typeof price.amount === 'number' && typeof price.currency === 'string'
      ? { amount: price.amount, currency: price.currency }
      : null,
  }
}

/** Only with its approval, and only the kinds the server writes. */
function requesterOf(by: Record<string, unknown> | null): TrashEntry['requestedBy'] {
  const r = obj(by?.requestedBy)
  if (!r || typeof by?.confirmationRef !== 'string' || !by.confirmationRef) return null
  if (r.kind === 'asistente') return { kind: 'asistente' }
  if (r.kind !== 'ai') return null
  return { kind: 'ai', provider: r.provider === 'claude' || r.provider === 'chatgpt' ? r.provider : null }
}

const AI_NAMES = { claude: 'Claude', chatgpt: 'ChatGPT' } as const

/** Shown with Restaurar: kept, restorable, inside its 30 days. */
export function isRestorableNow(e: TrashEntry, now: Date = new Date()): boolean {
  return e.state === 'kept' && e.restorable && !!e.purgeAt && now.getTime() < e.purgeAt.getTime()
}

/** "Casa en Castilla". */
export function trashTitle(e: TrashEntry): string {
  if (!e.propertyType) return 'Publicación'
  const type = PROPERTY_TYPE_LABELS[e.propertyType]
  return e.distrito ? `${type} en ${e.distrito}` : type
}

/** "¿Restaurar la casa en Castilla?" */
export function restoreQuestion(e: TrashEntry): string {
  if (!e.propertyType) return '¿Restaurar esta publicación?'
  const article = isMasculineType(e.propertyType) ? 'el' : 'la'
  const what = `${article} ${PROPERTY_TYPE_LABELS[e.propertyType].toLowerCase()}`
  return e.distrito ? `¿Restaurar ${what} en ${e.distrito}?` : `¿Restaurar ${what}?`
}

/**
 * "Quitada por ti" / "Quitado por ti", and for an approved Quitar "Quitada por
 * ChatGPT · lo aprobaste tú" (w-ia-act-trash).
 */
export function removedLine(e: TrashEntry): string {
  const word = isMasculineType(e.propertyType) ? 'Quitado' : 'Quitada'
  const r = e.requestedBy
  if (r) {
    const who = r.kind === 'asistente' ? 'tu asistente' : (r.provider ? AI_NAMES[r.provider] : 'una IA conectada')
    return e.removedByMe ? `${word} por ${who} · lo aprobaste tú` : `${word} por ${who}`
  }
  return e.removedByMe ? `${word} por ti` : word
}

const DAY_MONTH = new Intl.DateTimeFormat('es-PE', { day: 'numeric', month: 'short', timeZone: 'America/Lima' })

/** "11 dic", Lima's calendar. */
export function dayMonth(d: Date): string {
  return DAY_MONTH.format(d).replace('.', '').replace(/\s+/g, ' ').trim()
}

/** "Hasta el 10 ene" (concept w-ia-act-trash). Never "Se borra": Oqupa keeps the house (ADR-081). */
export function purgeLine(e: TrashEntry): string | null {
  return e.purgeAt ? `Hasta el ${dayMonth(e.purgeAt)}` : null
}

/**
 * The "¿Quitar tu publicación?" body (w-x-delete). The concept's other two
 * sentences wait for their features: another asesor still offering the house
 * (shared houses, LST-02) and "márcala como vendida" (Eliminar is offered
 * only once a listing is off, sold or rented — ADR-046 #14).
 */
/**
 * PUB-04b (concept w-x-delete): an available listing's Eliminar window
 * suggests closing it instead — the sentence and the button, agreeing with
 * the type («márcala como vendida» for a casa, «márcalo como vendido» for a
 * departamento).
 */
export function closeSuggestion({ isRental, propertyType }: { isRental: boolean; propertyType?: string | null }): { line: string; label: string } {
  const m = isMasculineType(propertyType)
  const word = isRental ? (m ? 'alquilado' : 'alquilada') : (m ? 'vendido' : 'vendida')
  return {
    line: `Si ya se ${isRental ? 'alquiló' : 'vendió'}, mejor ${m ? 'márcalo' : 'márcala'} como ${word}.`,
    label: `Marcar como ${word}`,
  }
}

export function quitarBody({ boostLive }: { boostLive: boolean }): string {
  return boostLive
    ? 'Tu oferta deja de verse en Oqupa. Tu destacado termina y no se devuelve.'
    : 'Tu oferta deja de verse en Oqupa.'
}
