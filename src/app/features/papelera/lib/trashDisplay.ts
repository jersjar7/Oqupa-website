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

/** The line under Restaurar's question (w-ia-act-trash-restore). */
export const RESTORE_LINE = 'Vuelve a Mis propiedades desactivada; tú decides cuándo publicarla de nuevo.'
/** Papelera's one line (w-ia-act-trash). */
export const TRASH_LINE = 'Lo que se quitó se puede recuperar durante 30 días.'

const FEMININE = new Set<PropertyType>(['casa', 'oficina'])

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
  const article = FEMININE.has(e.propertyType) ? 'la' : 'el'
  const what = `${article} ${PROPERTY_TYPE_LABELS[e.propertyType].toLowerCase()}`
  return e.distrito ? `¿Restaurar ${what} en ${e.distrito}?` : `¿Restaurar ${what}?`
}

/**
 * "Quitada por ti" / "Quitado por ti", and for an approved Quitar "Quitada por
 * ChatGPT · lo aprobaste tú" (w-ia-act-trash).
 */
export function removedLine(e: TrashEntry): string {
  const word = !e.propertyType || FEMININE.has(e.propertyType) ? 'Quitada' : 'Quitado'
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
export function quitarBody({ boostLive }: { boostLive: boolean }): string {
  return boostLive
    ? 'Tu oferta deja de verse en Oqupa. Tu destacado termina y no se devuelve.'
    : 'Tu oferta deja de verse en Oqupa.'
}
