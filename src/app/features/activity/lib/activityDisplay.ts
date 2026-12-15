// F-03b — words for the plain Actividad list (platform spec 05 §1).
//
// `activity/{eventId}` rows are written only by the server (the command
// gateway, oqupa/functions/lib/activity.js). This file turns one row into
// what a person reads: who did it and through what, what was done, which
// fields changed (before → after), when, and whether it happened. Nothing
// here shows a code name, a field name or an English word: anything it does
// not know yet reads as a plain Spanish fallback.
//
// Personal rows only (`inmId == null`); company rows come with the designed
// Actividad screens (IA-32/IA-35) and are dropped here.
import { CURRENCY_SYMBOLS, LISTING_STATUS_LABELS, OPERATION_TYPE_LABELS } from '@/types/enums'

export interface ActivityEvent {
  id: string
  /** Server time; null while the server timestamp is still pending. */
  at: Date | null
  actor: { kind: string; uid: string | null; client: string | null }
  via: string
  /** The account the change belongs to (the listing owner's uid for a personal listing); null if absent. */
  accountKey: string | null
  command: string
  /** Omitted by the server when a refusal concerned someone else's item. */
  target: { kind: string; id: string } | null
  before: Record<string, unknown> | null
  after: Record<string, unknown> | null
  result: string
  refusal: { code: string; message: string } | null
  /** Deshacer (F-05, spec 05 §1.1): what the server says about undoing this row. */
  undo: ActivityUndo | null
}

export interface ActivityUndo {
  possible: boolean
  /** End of the undo window; null when the row has none. */
  until?: Date | null
  /** Set on a row that was undone, by the undo's own row. */
  undoneByEventId?: string | null
  /** Set on an undo's own row: the row it reversed. */
  undoOfEventId?: string | null
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const str = (v: unknown): string | null => (typeof v === 'string' ? v : null)

function toDate(v: unknown): Date | null {
  if (v instanceof Date) return v
  if (isObj(v) && typeof (v as { toDate?: unknown }).toDate === 'function') {
    const d = (v as { toDate: () => unknown }).toDate()
    return d instanceof Date && !Number.isNaN(d.getTime()) ? d : null
  }
  return null
}

/** One Firestore row → an event, or null for anything that is not a personal row. */
export function activityFromDoc(id: string, data: unknown): ActivityEvent | null {
  if (!isObj(data)) return null
  if (data.inmId !== null && data.inmId !== undefined) return null
  // The gateway also records refused READS (session.*). They are not changes
  // to anything, and this list is "los cambios en tus publicaciones".
  if (typeof data.command === 'string' && data.command.startsWith('session.')) return null
  const actor = isObj(data.actor) ? data.actor : {}
  const target = isObj(data.target) && typeof data.target.id === 'string'
    ? { kind: str(data.target.kind) ?? 'listing', id: data.target.id }
    : null
  const refusal = isObj(data.refusal)
    ? { code: str(data.refusal.code) ?? '', message: str(data.refusal.message) ?? '' }
    : null
  return {
    id,
    at: toDate(data.at),
    actor: { kind: str(actor.kind) ?? '', uid: str(actor.uid), client: str(actor.client) },
    via: str(data.via) ?? '',
    accountKey: str(data.accountKey),
    command: str(data.command) ?? '',
    target,
    before: isObj(data.before) ? data.before : null,
    after: isObj(data.after) ? data.after : null,
    result: str(data.result) ?? '',
    refusal,
    undo: isObj(data.undo)
      ? {
          possible: data.undo.possible === true,
          until: toDate(data.undo.until),
          undoneByEventId: str(data.undo.undoneByEventId),
          undoOfEventId: str(data.undo.undoOfEventId),
        }
      : null,
  }
}

const AI_NAMES: Record<string, string> = { claude: 'Claude', chatgpt: 'ChatGPT' }

/** Who made the change, as the reader sees it. */
export function whoLabel(e: Pick<ActivityEvent, 'actor'>, myUid: string | null | undefined): string {
  const { kind, uid, client } = e.actor
  switch (kind) {
    case 'person':
    case 'legacy_app':
      return uid && uid === myUid ? 'Tú' : 'Otra persona'
    case 'asistente':
      return 'Tu asistente'
    case 'ai':
      return (client && AI_NAMES[client.toLowerCase()]) || 'Una IA conectada'
    case 'team':
      return 'Equipo de Oqupa'
    case 'stripe':
      return 'Pago con tarjeta'
    default:
      return 'Oqupa'
  }
}

const VIA: Record<string, string> = {
  app: 'desde la app',
  web: 'desde la web',
  mcp: 'desde una IA conectada',
  asistente: 'desde la asistente',
  legacy_app: 'desde una versión anterior de la app',
  server: 'automático',
  webhook: 'automático',
  team_console: 'desde el equipo de Oqupa',
}

/** Through what (lower case, to follow "Tú · "). Unknown → empty. */
export function viaLabel(via: string): string {
  return VIA[via] ?? ''
}

const ACTIONS: Record<string, string> = {
  'listing.create': 'Publicación creada',
  'listing.update': 'Publicación editada',
  'listing.setStatus': 'Estado cambiado',
  'listing.setAvailability': 'Disponibilidad cambiada',
  'listing.setHelp': 'Ayuda de asesor cambiada',
  'listing.delete': 'Publicación eliminada',
  'listing.restore': 'Publicación recuperada',
  'listing.setGroup': 'Publicación movida de grupo',
  'representation.invite': 'Asesor invitado',
  'representation.accept': 'Representación aceptada',
  'representation.decline': 'Representación rechazada',
  'representation.stop': 'Representación terminada',
  'representation.assign': 'Asesor asignado',
  undo: 'Cambio deshecho',
}

/** What was done. A command it does not know yet is "Cambio". */
export function actionLabel(command: string): string {
  return ACTIONS[command] ?? 'Cambio'
}

const ATTEMPTS: Record<string, string> = {
  'listing.create': 'Intento de publicar',
  'listing.update': 'Intento de editar la publicación',
  'listing.setStatus': 'Intento de cambiar el estado',
  'listing.setAvailability': 'Intento de cambiar la disponibilidad',
  'listing.delete': 'Intento de eliminar la publicación',
  'listing.restore': 'Intento de recuperar la publicación',
  undo: 'Intento de deshacer un cambio',
}

/**
 * The row's title. A refused row never reads as if it happened ("Publicación
 * editada" beside NO SE HIZO); a pending one is "Cambio por aprobar".
 */
export function titleFor(e: Pick<ActivityEvent, 'command' | 'result'>): string {
  if (e.result === 'refused') return ATTEMPTS[e.command] ?? 'Intento de cambio'
  if (e.result === 'pending_approval') return 'Cambio por aprobar'
  return actionLabel(e.command)
}

const FIELD_LABELS: Record<string, string> = {
  description: 'Descripción',
  title: 'Título',
  price: 'Precio',
  currency: 'Moneda',
  status: 'Estado',
  availability: 'Disponibilidad',
  operationType: 'Operación',
  rentalDurationType: 'Tipo de alquiler',
  showExactLocation: 'Ubicación exacta visible',
  agentHelpWanted: 'Ayuda de un asesor',
  whatsappPhoneNumber: 'Teléfono de WhatsApp',
  assignedRealtorPhoneNumber: 'Teléfono del asesor',
}

/**
 * Never a line. `contactInfo` on a listing is a copy of the owner's profile
 * contact that older apps and the website write on every save; the server
 * removes it from the listing at once (ADR-015 Phase 5) and Actividad hides
 * its value. As a line it read "Otro dato — Cambió. No se muestra porque la
 * ubicación … está oculta" on listings whose location was not hidden
 * (staging, 2026-12-11).
 */
const NOT_SHOWN = new Set(['version', 'contactInfo', 'reservedAt', 'reservedConfirmedAt'])

/** Fields the server always hides (functions/lib/backstop.js LISTING_CONTACT_FIELDS). */
const CONTACT_FIELDS = new Set(['whatsappPhoneNumber', 'assignedRealtorPhoneNumber'])

const HIDDEN_NOTES = {
  location: 'Cambió. No se muestra porque la ubicación de esta publicación está oculta.',
  contact: 'Cambió. No se muestra para proteger los datos de contacto.',
  other: 'Cambió. Este dato no se muestra.',
} as const

const TEXT_MAX = 240
/** The server's marker for a hidden value (functions/lib/redact.js). */
const HIDDEN = '[oculto]'

function valueText(field: string, v: unknown, side: Record<string, unknown>): string {
  // LST-12: Reservada beside the status (absent = Disponible); its two dates are never a line.
  if (field === 'availability') return v === 'reserved' ? 'Reservada' : 'Disponible'
  if (v === null || v === undefined || v === '') return 'Vacío'
  if (typeof v === 'boolean') return v ? 'Sí' : 'No'
  if (typeof v === 'number') {
    // A price with its currency when the row carries one (as the listing cards).
    const cur = field === 'price' && typeof side.currency === 'string' ? CURRENCY_SYMBOLS[side.currency as keyof typeof CURRENCY_SYMBOLS] : undefined
    return cur ? `${cur} ${v.toLocaleString('en-US')}` : v.toLocaleString('en-US')
  }
  // A price as the listing stores it: {amount, currency}.
  if (field === 'price' && isObj(v) && typeof v.amount === 'number') {
    const cur = typeof v.currency === 'string' ? CURRENCY_SYMBOLS[v.currency as keyof typeof CURRENCY_SYMBOLS] : undefined
    return cur ? `${cur} ${v.amount.toLocaleString('en-US')}` : v.amount.toLocaleString('en-US')
  }
  if (typeof v === 'string') {
    if (field === 'status' && v in LISTING_STATUS_LABELS) return LISTING_STATUS_LABELS[v as keyof typeof LISTING_STATUS_LABELS]
    if (field === 'operationType' && v in OPERATION_TYPE_LABELS) return OPERATION_TYPE_LABELS[v as keyof typeof OPERATION_TYPE_LABELS]
    return v.length > TEXT_MAX ? `${v.slice(0, TEXT_MAX)}…` : v
  }
  return 'Varios datos'
}

export interface FieldChange {
  /** True when the server hid the value (a hidden-location listing's text, a phone). */
  hidden?: boolean
  /** With `hidden`: the sentence that says it changed, and why it is not shown. */
  hiddenNote?: string
  field: string
  label: string
  before: string
  after: string
}

/**
 * The changed fields, before → after. `version` is bookkeeping and
 * `contactInfo` a copy the server removes at once: neither is shown.
 */
export function changesOf(e: Pick<ActivityEvent, 'before' | 'after'>): FieldChange[] {
  const before = e.before ?? {}
  const after = e.after ?? {}
  const fields = [...new Set([...Object.keys(before), ...Object.keys(after)])].filter((f) => !NOT_SHOWN.has(f))
  return fields.map((field) => {
    const label = FIELD_LABELS[field] ?? 'Otro dato'
    // A phone is hidden whenever it is there (added, changed or removed):
    // "[oculto]" on screen looks broken; say it changed, once.
    if (CONTACT_FIELDS.has(field) && (before[field] === HIDDEN || after[field] === HIDDEN)) {
      return { field, label, hidden: true, hiddenNote: HIDDEN_NOTES.contact, before: '', after: '' }
    }
    // The server hides a hidden-location listing's description on both sides
    // (it may carry the street). "[oculto] → [oculto]" looks broken; say it once.
    if (before[field] === HIDDEN && after[field] === HIDDEN) {
      return { field, label, hidden: true, hiddenNote: field === 'description' ? HIDDEN_NOTES.location : HIDDEN_NOTES.other, before: '', after: '' }
    }
    return { field, label, before: valueText(field, before[field], before), after: valueText(field, after[field], after) }
  })
}

export type ResultTone = 'success' | 'danger' | 'pending' | 'muted'

/** Whether it happened. A refusal carries the server's Spanish reason. */
export function resultDisplay(e: Pick<ActivityEvent, 'result' | 'refusal'> & { undo?: ActivityUndo | null }): { label: string; tone: ResultTone; detail?: string } {
  switch (e.result) {
    case 'applied':
      // The server leaves an undone row `applied` and marks it with the undo's id (05 §1.1).
      return e.undo?.undoneByEventId ? { label: 'Deshecho', tone: 'muted' } : { label: 'Hecho', tone: 'success' }
    case 'refused':
      return { label: 'No se hizo', tone: 'danger', detail: e.refusal?.message || 'No se pudo hacer este cambio.' }
    case 'pending_approval':
      return { label: 'Por aprobar', tone: 'pending' }
    case 'undone':
      return { label: 'Deshecho', tone: 'muted' }
    default:
      return { label: 'Sin estado', tone: 'muted' }
  }
}

const WHEN = new Intl.DateTimeFormat('es-PE', {
  timeZone: 'America/Lima',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
})

/** Lima date and time ("11 de diciembre de 2026, 3:45 p. m."). */
export function whenLabel(at: Date | null): string {
  if (!at) return 'Hace un momento'
  // Keep "3:45 p. m." on one line: a break inside it reads as broken.
  return WHEN.format(at).replace(/(\d{1,2}:\d{2})\s+([ap])\.\s*m\./, '$1\u00a0$2.\u00a0m.')
}

// ─── Deshacer (F-05, spec 05 §4) ────────────────────────────────────────
// The server's `undo` command (oqupa/functions/lib/gateway/commands/undo.js)
// reverses only what `listing.update` accepts today: the description
// (lib/backstop.js UNDOABLE_LISTING_FIELDS). KEEP EQUAL to those two lists.
const UNDOABLE_COMMANDS = new Set(['listing.update'])
const UNDOABLE_FIELDS = new Set(['description'])

/**
 * Whether the row offers DESHACER to `myUid`: everything the server checks on
 * the row itself (applied, possible, not undone, inside its window, a kind it
 * can reverse, a version to compare), and who may ask (permissions/decide.js,
 * `undo` in a personal account: the row is in my account, or it is my own
 * change made as a person — an installed-app row is never "a person"). Whether
 * someone edited the listing since is known only to the server; it refuses
 * with its own sentence.
 */
export function canUndo(e: ActivityEvent, myUid: string | null | undefined, now: Date = new Date()): boolean {
  if (!myUid || !e.accountKey || e.accountKey.startsWith('inm_')) return false
  const mine = e.accountKey === myUid || (e.actor.kind === 'person' && e.actor.uid === myUid)
  if (!mine) return false
  const u = e.undo
  if (e.result !== 'applied' || !u || u.possible !== true || u.undoneByEventId) return false
  if (!u.until || now.getTime() > u.until.getTime()) return false
  if (!UNDOABLE_COMMANDS.has(e.command) || e.target?.kind !== 'listing') return false
  if (!Number.isInteger(e.after?.version)) return false
  const fields = Object.keys(e.after ?? {}).filter((f) => f !== 'version')
  return fields.length > 0 && fields.every((f) => UNDOABLE_FIELDS.has(f))
}

const UNDO_SUMMARY: Record<string, string> = {
  description: 'La descripción vuelve a como estaba antes de este cambio.',
}

/** The confirm window's line: what comes back. */
export function undoSummary(e: Pick<ActivityEvent, 'after'>): string {
  const fields = Object.keys(e.after ?? {}).filter((f) => f !== 'version')
  return fields.length === 1 && UNDO_SUMMARY[fields[0]!] ? UNDO_SUMMARY[fields[0]!]! : 'Lo que cambió vuelve a como estaba antes.'
}
