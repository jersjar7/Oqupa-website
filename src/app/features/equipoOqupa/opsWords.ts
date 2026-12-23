/**
 * PUB-28 — the team home's words and the small pure rules behind them.
 *
 * The queues themselves live on the server (TEAM-01, oqupa/functions
 * lib/ops-queues.js; Oqupa-Platform docs/platform-spec/17). This file mirrors
 * only what the screen needs to name things: each queue kind's area and
 * promised time (spec 17 §4). Nothing here decides access — the server checks
 * its own copy of the area list on every call and logs every look.
 */
import { canAccess, TEAM_AREAS, TEAM_AREA_LABELS, type AccessArea } from '@/app/features/access/people'

export type TeamArea = (typeof TEAM_AREAS)[number]

/** Queue kinds → their area (spec 17 §4). The server copy is the one that counts. */
export const QUEUE_KINDS = {
  'identity.review': { area: 'identity', label: 'Revisión de identidad' },
  'ruc.check': { area: 'verification', label: 'Verificar RUC' },
  'mvcs.check': { area: 'verification', label: 'Registro de asesores' },
  report: { area: 'moderation', label: 'Reporte' },
  takedown: { area: 'moderation', label: 'Retiro por el dueño' },
  'libro.hoja': { area: 'reclamos', label: 'Libro de Reclamaciones' },
  'data.access': { area: 'privacy', label: 'Pedido de datos · acceso' },
  'data.correction': { area: 'privacy', label: 'Pedido de datos · corrección' },
  'data.deletion': { area: 'privacy', label: 'Pedido de datos · borrado' },
} as const satisfies Record<string, { area: TeamArea; label: string }>

export type QueueKind = keyof typeof QUEUE_KINDS

/** The areas that have a queue, in the order Hoy lists them (the others open pages, not cases). */
export const QUEUE_AREAS = ['identity', 'verification', 'reclamos', 'moderation', 'privacy'] as const satisfies readonly TeamArea[]
export type QueueArea = (typeof QUEUE_AREAS)[number]

/** Each queue as Hoy's «Colas» names it, with the time it promises. */
export const QUEUE_INFO: Record<QueueArea, { title: string; promise: string }> = {
  identity: { title: 'Revisión de identidad', promise: '1 día hábil · fotos borradas a los 3' },
  verification: { title: 'Verificar RUC y MVCS', promise: 'RUC 1 día hábil · MVCS 2' },
  reclamos: { title: 'Libro de Reclamaciones', promise: '15 días hábiles' },
  moderation: { title: 'Reportes y retiros', promise: 'Reportes 2 días hábiles · retiros 3' },
  privacy: { title: 'Pedidos de datos', promise: '10 a 20 días hábiles' },
}

/** What each area opens, as Accesos explains it. */
export const AREA_OPENS: Record<TeamArea, string> = {
  identity: 'Fotos del DNI y selfies de una revisión de identidad. Se ven desde Didit; nada se guarda en Oqupa',
  verification: 'RUC y registro de asesores. De la identidad ve solo el resultado de Didit, nunca las fotos',
  reclamos: 'Libro de Reclamaciones y reembolsos que responden a un reclamo',
  moderation: 'Reportes y retiros por el dueño',
  privacy: 'Pedidos de datos personales',
  whatsapp: 'Estado de la conexión y mensajes del mes de cada asesor',
  supervision: 'Esta página y el Registro, exportar el Registro',
  sales: 'La lista Para contactar de inmobiliarias que nunca pagaron',
}

export const areaLabel = (area: TeamArea): string => TEAM_AREA_LABELS[area]

export function isQueueArea(area: string | null | undefined): area is QueueArea {
  return typeof area === 'string' && (QUEUE_AREAS as readonly string[]).includes(area)
}

/** The team areas this email holds, in Accesos order. Only for showing; the server decides. */
export function teamAreasOf(email: string | null | undefined): TeamArea[] {
  return TEAM_AREAS.filter((a) => canAccess(email, a as AccessArea))
}

/** The queue areas this email holds — the only queues Hoy asks the server for. */
export function queueAreasOf(email: string | null | undefined): QueueArea[] {
  return QUEUE_AREAS.filter((a) => canAccess(email, a))
}

/**
 * The kind of a case id. Case ids are `{kind}_{subject.id}` (spec 17 §3);
 * kinds hold no `_`, so the kind is everything before the first one.
 */
export function kindOfCaseId(caseId: string): QueueKind | null {
  const i = caseId.indexOf('_')
  if (i <= 0) return null
  const kind = caseId.slice(0, i)
  return Object.prototype.hasOwnProperty.call(QUEUE_KINDS, kind) ? (kind as QueueKind) : null
}

/** The area a case id belongs to, or null for an id that names no queue kind. */
export function areaOfCaseId(caseId: string): QueueArea | null {
  const kind = kindOfCaseId(caseId)
  return kind ? (QUEUE_KINDS[kind].area as QueueArea) : null
}

export function kindLabel(kind: string): string {
  return Object.prototype.hasOwnProperty.call(QUEUE_KINDS, kind) ? QUEUE_KINDS[kind as QueueKind].label : 'Caso'
}

const SUBJECT: Record<string, string> = {
  user: 'Persona',
  inmobiliaria: 'Inmobiliaria',
  listing: 'Publicación',
  hoja: 'Hoja',
}

/** «Hoja 000000004-2026», «Inmobiliaria 7xKq…» — the case never carries a name (spec 17 §3). */
export function subjectLine(subject: { type?: string; id?: string } | null | undefined): string {
  if (!subject?.id) return ''
  const word = (subject.type && SUBJECT[subject.type]) || 'Registro'
  return `${word} ${subject.id}`
}

/** Where a case's own decision screen is, when it exists. */
export function decisionHref(row: { kind: string; caseId?: string; subject?: { id?: string } | null }): string | null {
  if (row.kind === 'libro.hoja' && row.subject?.id) return `/app/reclamos/${encodeURIComponent(row.subject.id)}`
  // PUB-29: a RUC case is decided on its own page.
  if (row.kind === 'ruc.check' && row.caseId) return `/app/equipo-oqupa/verificar-ruc/${encodeURIComponent(row.caseId)}`
  // PUB-30: an identity review is decided on its own page.
  if (row.kind === 'identity.review' && row.caseId) return `/app/equipo-oqupa/identidad/${encodeURIComponent(row.caseId)}`
  // PUB-31: an asesor's MVCS number is checked on its own page.
  if (row.kind === 'mvcs.check' && row.caseId) return `/app/equipo-oqupa/registro-asesores/${encodeURIComponent(row.caseId)}`
  // PUB-36: a personal-data request is decided on its own page.
  if (row.kind.startsWith('data.') && row.caseId) return `/app/equipo-oqupa/datos/${encodeURIComponent(row.caseId)}`
  // PUB-35: a report or an owner takedown is decided on its own page.
  if ((row.kind === 'report' || row.kind === 'takedown') && row.caseId) return `/app/equipo-oqupa/reportes/${encodeURIComponent(row.caseId)}`
  return null
}

/** A row's second line: the company's name on a RUC row (the server sends it to Verificar only), else the subject. */
export function rowSubject(row: { subject?: { type?: string; id?: string } | null; ruc?: { name?: string | null } | null; report?: { label?: string | null } | null }): string {
  return row.ruc?.name || row.report?.label || subjectLine(row.subject)
}

export const caseHref = (caseId: string) => `/app/equipo-oqupa/caso/${encodeURIComponent(caseId)}`

// ── Due times (Lima, UTC−5 all year) ─────────────────────────────────────────

const LIMA_MS = 5 * 3600_000
const DAY_MS = 24 * 3600_000
const DOW = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb']
const MON = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'set', 'oct', 'nov', 'dic']

const limaDayIndex = (ms: number) => Math.floor((ms - LIMA_MS) / DAY_MS)
const limaClock = (ms: number) => {
  const d = new Date(ms - LIMA_MS)
  return `${d.getUTCHours()}:${String(d.getUTCMinutes()).padStart(2, '0')}`
}

export type DueTone = 'late' | 'today' | 'later'

/**
 * A case's due time as the row shows it: «Vencido», «Hoy 15:10»,
 * «Mañana 7:40», «vie 18 dic 10:40». The business days themselves are counted
 * on the server (Peru's holidays); this only words the instant it sent.
 */
export function dueLabel(dueMs: number | null | undefined, nowMs: number): { text: string; tone: DueTone } {
  if (typeof dueMs !== 'number') return { text: 'Sin plazo', tone: 'later' }
  if (dueMs < nowMs) return { text: 'Vencido', tone: 'late' }
  const days = limaDayIndex(dueMs) - limaDayIndex(nowMs)
  if (days === 0) return { text: `Hoy ${limaClock(dueMs)}`, tone: 'today' }
  if (days === 1) return { text: `Mañana ${limaClock(dueMs)}`, tone: 'later' }
  const d = new Date(dueMs - LIMA_MS)
  return { text: `${DOW[d.getUTCDay()]} ${d.getUTCDate()} ${MON[d.getUTCMonth()]} ${limaClock(dueMs)}`, tone: 'later' }
}

/** True when a due time falls on today's Lima calendar day and has not passed. */
export function dueToday(dueMs: number | null | undefined, nowMs: number): boolean {
  return typeof dueMs === 'number' && dueMs >= nowMs && limaDayIndex(dueMs) === limaDayIndex(nowMs)
}

const DOW_LONG = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']
const MON_LONG = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']

/** «Martes 15 de diciembre · 10:40» (Lima). */
export function todayLine(nowMs: number): string {
  const d = new Date(nowMs - LIMA_MS)
  return `${DOW_LONG[d.getUTCDay()]} ${d.getUTCDate()} de ${MON_LONG[d.getUTCMonth()]} · ${limaClock(nowMs)}`
}
