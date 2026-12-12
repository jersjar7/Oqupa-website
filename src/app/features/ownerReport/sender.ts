// NEG-05, the sender's half — the words and rules of "Informe para el dueño"
// on the website (concept board G16 w-an-ownerreport; the app's report-send
// and report-list for the statuses the web board does not draw).
//
// A report record is `ownerReports/{reportId}` (platform spec 04 §4.1,
// oqupa/functions/lib/gateway/commands/owner-report.js reportRecord). The list
// shows, per report: when it was created (Oqupa cannot know it was sent),
// whether it was opened ("Aún no se abre" / "Se abrió N veces" from
// opens/lastOpenedAt), "Apagado" from disabledAt, "Venció" from
// availableUntil. The server decides everything; this only says it.
import { shortDay } from '@/app/features/analytics/words'
import { getPriceSuffix } from '@/lib/formatters'
import { normalizePersonName } from '@/lib/personName'
import { CURRENCY_SYMBOLS, PROPERTY_TYPE_LABELS, type PropertyType, type RentalDurationType } from '@/types/enums'

/** The server switch (config/capabilities.switches) the gateway's ownerReport.* read too. Off on production. */
export const OWNER_REPORTS_SWITCH = 'ownerReports'
/** React Query key prefix for the person's reports. */
export const OWNER_REPORTS_QUERY_KEY = ['ownerReports'] as const
/** The page's address on the website. */
export const OWNER_REPORTS_PATH = '/app/analitica/informes'

export type Section = 'numbers' | 'daily' | 'searches' | 'pricePerM2' | 'places'
export type Include = Record<Section, boolean>
export type Period = 7 | 30 | 90

/** "Qué incluye", in the concept's order and words. */
export const SECTION_ROWS: ReadonlyArray<{ key: Section; label: string }> = [
  { key: 'numbers', label: 'Se mostró, la abrieron, la guardaron y WhatsApp' },
  { key: 'daily', label: 'La línea por día' },
  // Not the concept's "Avisos que buscan casas así": saved-search alerts were dropped (meeting 2026-12-11).
  { key: 'searches', label: 'Búsquedas del mapa' },
  { key: 'pricePerM2', label: 'Precio por m² en la zona' },
  { key: 'places', label: 'Desde dónde la abrieron' },
]

/** As the server's DEFAULT_INCLUDE: everything but "Desde dónde la abrieron". */
export const DEFAULT_INCLUDE: Include = { numbers: true, daily: true, searches: true, pricePerM2: true, places: false }
export const DEFAULT_PERIOD: Period = 30
/** The server's OWNER_NAME_MAX. */
export const OWNER_NAME_MAX = 60

export interface SentReport {
  id: string
  listingId: string
  ownerName: string | null
  enabled: boolean
  disabledAt: Date | null
  availableUntil: Date | null
  opens: number
  lastOpenedAt: Date | null
  createdAt: Date | null
  /** Only the sending account reads it: the preview adds it after '#'. */
  senderKey: string | null
  version: number
  /** What it included and covered, so "Enviar de nuevo" can make the same one. */
  include: Include
  period: Period
}

function dateOf(v: unknown): Date | null {
  if (v instanceof Date) return v
  if (v && typeof (v as { toMillis?: unknown }).toMillis === 'function') return new Date((v as { toMillis: () => number }).toMillis())
  return null
}

const str = (v: unknown): string | null => (typeof v === 'string' && v ? v : null)

function includeOf(v: unknown): Include {
  const out: Include = { ...DEFAULT_INCLUDE }
  if (!v || typeof v !== 'object' || Array.isArray(v)) return out
  for (const { key } of SECTION_ROWS) {
    const b = (v as Record<string, unknown>)[key]
    if (typeof b === 'boolean') out[key] = b
  }
  return out
}

/** The name as the server keeps it (person-name.js, mirrored by the website's personName.ts): spaces and capitals fixed. */
export function cleanOwnerName(name: string): string {
  // eslint-disable-next-line no-control-regex -- the server removes the same characters (owner-report.js)
  return normalizePersonName(name.replace(/[\u0000-\u001f\u007f]/g, ' '))
}

export function reportFromDoc(id: string, data: unknown): SentReport | null {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null
  const d = data as Record<string, unknown>
  const listingId = str(d.listingId)
  if (!listingId) return null
  return {
    id,
    listingId,
    ownerName: str(d.ownerName),
    enabled: d.enabled === true,
    disabledAt: dateOf(d.disabledAt),
    availableUntil: dateOf(d.availableUntil),
    opens: typeof d.opens === 'number' && Number.isFinite(d.opens) && d.opens > 0 ? Math.floor(d.opens) : 0,
    lastOpenedAt: dateOf(d.lastOpenedAt),
    createdAt: dateOf(d.createdAt),
    senderKey: str(d.senderKey),
    version: Number.isInteger(d.version) ? (d.version as number) : 0,
    include: includeOf(d.include),
    period: d.period === 7 || d.period === 90 ? d.period : DEFAULT_PERIOD,
  }
}

export type ReportState = 'expired' | 'off' | 'opened' | 'unopened'

/**
 * Past its 90 days a report has expired even if its switch is still on (the
 * page says it is unavailable and the server will not turn it back on).
 */
export function reportState(r: SentReport, now: Date = new Date()): ReportState {
  if (!r.availableUntil || now.getTime() >= r.availableUntil.getTime()) return 'expired'
  if (!r.enabled) return 'off'
  return r.opens > 0 ? 'opened' : 'unopened'
}

// ─── Dates, in Lima ─────────────────────────────────────────────────────
const DAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima', year: 'numeric', month: '2-digit', day: '2-digit' })
const WEEKDAY = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Lima', weekday: 'short' })
const TIME = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Lima', hour: 'numeric', minute: '2-digit', hour12: true })
const WEEKDAYS: Record<string, string> = { Mon: 'lun', Tue: 'mar', Wed: 'mié', Thu: 'jue', Fri: 'vie', Sat: 'sáb', Sun: 'dom' }

/** '2026-12-12' in Lima. */
function limaDay(d: Date): string {
  return DAY.format(d)
}

/** "9:14 a. m.", kept on one line. */
function timeText(d: Date): string {
  const [hm = '', ap = ''] = TIME.format(d).split(/\s+/)
  return `${hm}\u00a0${ap.toLowerCase() === 'pm' ? 'p.\u00a0m.' : 'a.\u00a0m.'}`
}

/** "hoy 9:14 a. m." today; "vie 27 nov" before; the year when it is not this one. */
export function whenText(d: Date, now: Date = new Date()): string {
  const day = limaDay(d)
  const today = limaDay(now)
  if (day === today) return `hoy ${timeText(d)}`
  const weekday = WEEKDAYS[WEEKDAY.format(d)] ?? ''
  const year = day.slice(0, 4) !== today.slice(0, 4) ? ` ${day.slice(0, 4)}` : ''
  return `${weekday} ${shortDay(day)}${year}`.trim()
}

/** "20 nov" (the year when it is not this one). */
function dayText(d: Date, now: Date): string {
  const day = limaDay(d)
  return `${shortDay(day)}${day.slice(0, 4) !== limaDay(now).slice(0, 4) ? ` ${day.slice(0, 4)}` : ''}`
}

/** "Creado lun 30 nov" — the list says when it was made; Oqupa cannot know it was sent. */
export function createdText(r: Pick<SentReport, 'createdAt'>, now: Date = new Date()): string {
  return r.createdAt ? `Creado ${whenText(r.createdAt, now)}` : 'Creado hace un momento'
}

/** The right-hand words of a row (web board) / its third line (app board). */
export function statusLines(r: SentReport, now: Date = new Date()): { main: string; sub?: string; tone: 'green' | 'muted' } {
  const state = reportState(r, now)
  if (state === 'expired') {
    return { main: r.availableUntil ? `Venció el ${dayText(r.availableUntil, now)}` : 'Venció', tone: 'muted' }
  }
  if (state === 'off') return { main: r.disabledAt ? `Apagado el ${dayText(r.disabledAt, now)}` : 'Apagado', tone: 'muted' }
  if (state === 'unopened') return { main: 'Aún no se abre', tone: 'muted' }
  const main = `Se abrió ${r.opens} ${r.opens === 1 ? 'vez' : 'veces'}`
  if (!r.lastOpenedAt) return { main, tone: 'green' }
  const when = whenText(r.lastOpenedAt, now)
  return { main, sub: r.opens === 1 ? when : `última: ${when}`, tone: 'green' }
}

// ─── Links and the message ──────────────────────────────────────────────

/** The link the owner gets: on this site's own host (the staging site makes staging links). */
export function ownerReportLink(origin: string, path: string): string {
  return `${origin.replace(/\/+$/, '')}/${path.replace(/^\/+/, '')}`
}

/** The sender's own look at the report: the key after '#' keeps this browser's opens out of the count. */
export function previewHref(reportId: string, senderKey: string | null): string {
  return `/informe/${encodeURIComponent(reportId)}${senderKey ? `#${senderKey}` : ''}`
}

function placeWords(propertyType: string | null | undefined, distrito: string | null | undefined): string {
  const type = (propertyType && PROPERTY_TYPE_LABELS[propertyType as PropertyType]) || 'propiedad'
  const where = distrito?.trim()
  return `${type.toLowerCase()}${where ? ` en ${where}` : ''}`
}

/**
 * What goes to WhatsApp, from the sender's own number. It says the page keeps
 * itself up to date and that the sender sees when it is opened (concept
 * report-send: "El mensaje le dice que … verá cuándo se abre").
 */
export function whatsAppReportMessage({ ownerName, propertyType, distrito, link }: {
  ownerName: string | null | undefined
  propertyType: string | null | undefined
  distrito: string | null | undefined
  link: string
}): string {
  const first = ownerName?.trim().split(/\s+/)[0] ?? ''
  return `Hola${first ? ` ${first}` : ''}, este es el informe de tu ${placeWords(propertyType, distrito)} en Oqupa. Se actualiza solo y veré cuándo lo abres.\n${link}`
}

/** "Casa en Los Ejidos" — the row's title. */
export function listingTitle(propertyType: string | null | undefined, distrito: string | null | undefined): string {
  const type = (propertyType && PROPERTY_TYPE_LABELS[propertyType as PropertyType]) || 'Propiedad'
  const where = distrito?.trim()
  return where ? `${type} en ${where}` : type
}

/** "Casa en Los Ejidos · US$ 185,000" — the listing picker. */
export function listingLabel({ propertyType, distrito, price, operationType, rentalDurationType }: {
  propertyType: string | null | undefined
  distrito: string | null | undefined
  price: { amount: number; currency: string } | null | undefined
  operationType: string
  rentalDurationType?: RentalDurationType
}): string {
  const title = listingTitle(propertyType, distrito)
  if (!price || typeof price.amount !== 'number') return title
  const symbol = CURRENCY_SYMBOLS[price.currency as keyof typeof CURRENCY_SYMBOLS] ?? price.currency
  const suffix = getPriceSuffix(operationType, rentalDurationType)
  return `${title} · ${symbol} ${price.amount.toLocaleString('es-PE')}${suffix ? ` ${suffix}` : ''}`
}
