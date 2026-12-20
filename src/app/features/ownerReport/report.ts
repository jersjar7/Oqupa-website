// NEG-05 — the words and small rules of the page an owner opens
// (oqupa.com/informe/<reportId>). Concept screens m-w-report, m-w-report-2,
// m-w-report-off; platform spec 04 §4. Only words over what the server sent.

import type { Places, Zone } from '@/app/features/analytics/types'
import { fmt, shortDay, TYPE_PLURAL, TYPE_SINGULAR } from '@/app/features/analytics/words'
import { districtNameOf } from '@/lib/districtCodes'
import type { PreparedBy, ReportDaily } from './types'

const REPORT_ID = /^[A-Za-z0-9_-]{22}$/
const SENDER_KEY = /^[A-Za-z0-9_-]{22}$/

/** The id in /informe/<id>, or null when it cannot be one (then the server is never asked). */
export function parseReportId(value: string | undefined | null): string | null {
  return typeof value === 'string' && REPORT_ID.test(value) ? value : null
}

/** The key the sender's app puts after '#' when the sender previews the report. */
export function senderKeyFromHash(hash: string): string | null {
  const key = hash.startsWith('#') ? hash.slice(1) : hash
  return SENDER_KEY.test(key) ? key : null
}

// The page remembers that this browser is the sender's once the server said so
// (spec 04 §4.2), so the sender's later visits from history never count.
// One cookie per report, sent only on that report's address, kept a little
// longer than a report lives (90 days).
const COOKIE_DAYS = 100
const cookieName = (reportId: string) => `oqupa_informe_${reportId}`

export function senderCookie(reportId: string, secure: boolean): string {
  return `${cookieName(reportId)}=1; max-age=${COOKIE_DAYS * 86_400}; path=/informe/${reportId}; SameSite=Lax${secure ? '; Secure' : ''}`
}

export function hasSenderCookie(cookies: string, reportId: string): boolean {
  const name = cookieName(reportId)
  return cookies.split(';').some((pair) => pair.trim() === `${name}=1`)
}

/** The server's titles start with the type's label (functions/lib/listing-labels.js). */
const TYPE_OF_LABEL: Array<[string, string]> = [
  ['Local Comercial', 'local'],
  ['Departamento', 'departamento'],
  ['Habitación', 'habitacion'],
  ['Alojamiento', 'hospedaje'],
  ['Terreno', 'terreno'],
  ['Oficina', 'oficina'],
  ['Casa', 'casa'],
]

/** "Casa en Los Ejidos" → 'casa'; null when the title names no known type. */
export function propertyTypeOfTitle(title: string): string | null {
  for (const [label, type] of TYPE_OF_LABEL) {
    if (title === label || title.startsWith(`${label} en `)) return type
  }
  return null
}

/** "Informe de tu casa" (shown upper case, as a label). */
export function reportLabel(type: string | null): string {
  return `Informe de tu ${(type && TYPE_SINGULAR[type]) || 'propiedad'}`
}

/** "Preparado por Lucía · Sol del Norte"; null when nobody can be named. */
export function preparedByLine(p: PreparedBy | null | undefined): string | null {
  const parts = [p?.firstName, p?.inmName].filter((x): x is string => Boolean(x))
  return parts.length ? `Preparado por ${parts.join(' · ')}` : null
}

/** Who learns that the report was opened: the inmobiliaria, else the person. Never who opened it. */
export function watchLine(p: PreparedBy | null | undefined): string {
  const who = p?.inmName || p?.firstName
  return who ? `${who} ve cuándo abres este informe.` : 'Quien te lo envió ve cuándo abres este informe.'
}

/** The one way forward on a report that is no longer available. */
export function askAgainLine(p: PreparedBy | null | undefined): string {
  const who = p?.firstName || p?.inmName
  return who ? `Pídele a ${who} uno nuevo.` : 'Pídele uno nuevo a quien te lo envió.'
}

export function periodLine(period: number): string {
  return `Últimos ${period} días`
}

const LIMA = 'America/Lima'
const limaDay = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: LIMA, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d)
const limaTime = (d: Date) => {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: LIMA, hour: 'numeric', minute: '2-digit', hourCycle: 'h23' }).formatToParts(d)
  const hour = Number(parts.find((x) => x.type === 'hour')?.value ?? 0)
  const minute = parts.find((x) => x.type === 'minute')?.value ?? '00'
  return `${hour}:${minute}`
}

/** "Actualizado hoy, 4:31" (Lima time); null when the server sent no time. */
export function updatedLine(iso: string | null | undefined, now: Date = new Date()): string | null {
  if (!iso) return null
  const at = new Date(iso)
  if (Number.isNaN(at.getTime())) return null
  const day = limaDay(at)
  const today = limaDay(now)
  const yesterday = limaDay(new Date(now.getTime() - 86_400_000))
  const when = day === today ? 'hoy' : day === yesterday ? 'ayer' : `el ${shortDay(day)}`
  return `Actualizado ${when}, ${limaTime(at)}`
}

/** "7 nov – 6 dic". */
export function rangeLine(from: string, to: string): string {
  return `${shortDay(from)} – ${shortDay(to)}`
}

/**
 * Districts by name (most first), then places outside Piura, "Otros lugares" last. Null when too few.
 * PE-08: with the three parts and the national `names`, the districts of the listing's departamento,
 * then the rest of Peru by departamento (never a district), then «Fuera del Perú».
 */
export function placeRows(
  places: Places | undefined,
  names?: { district: (code: string) => string | null; department: (code: string) => string | null },
): Array<{ label: string; value: number }> | null {
  if (!places || places.status !== 'ok') return null
  const n = places.national
  if (n && names) {
    const by = (rec: Record<string, number>, name: (k: string) => string | null) => Object.entries(rec)
      .map(([k, value]) => ({ label: name(k), value }))
      .filter((r): r is { label: string; value: number } => r.label !== null && r.value > 0)
      .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label))
    const frame = names.department(n.frame) ?? 'Piura'
    return [
      ...by(n.districts, names.district),
      ...(n.otherDistricts > 0 ? [{ label: `Otros distritos de ${frame}`, value: n.otherDistricts }] : []),
      ...by(n.departments, names.department),
      ...(n.otherDepartments > 0 ? [{ label: 'Otros departamentos', value: n.otherDepartments }] : []),
      ...(n.abroad > 0 ? [{ label: 'Fuera del Perú', value: n.abroad }] : []),
      ...Object.entries(n.away).filter(([, v]) => v > 0).map(([label, value]) => ({ label, value })),
    ]
  }
  const inPiura = Object.entries(places.districts)
    .map(([code, n]) => ({ label: districtNameOf(code), value: n }))
    .filter((r): r is { label: string; value: number } => r.label !== null)
    .sort((a, b) => b.value - a.value)
  const away = Object.entries(places.away)
    .map(([label, value]) => ({ label, value }))
    .sort((a, b) => (a.label === 'Otros lugares' ? 1 : b.label === 'Otros lugares' ? -1 : b.value - a.value))
  return [...inPiura, ...away]
}

/**
 * The places card's line (VAR-07 worst case, research P16): how many people the
 * place is known of — usually few, since only signed-out viewers who already
 * gave a location have one. Each row is then drawn as its share of them.
 */
export function knownPlacesLine(n: number): string {
  return `Sabemos el lugar de ${fmt(n)} personas. Solo lugares con 3\u00a0o\u00a0más.`
}

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/**
 * Precio por m²: the owner screen's "Tu precio frente a la zona" — listings of
 * the same type, side and district, at least 5 from 3 people (ADR-058). It is
 * the comparison the owner already sees, so the report shows that one, not the
 * district's figure over houses and flats (marketStats, NEG-02), which can
 * differ. Asking prices in soles, never sale prices; a price never breaks
 * between "S/." and the number (soles are written "S/." everywhere, Jerson). Null when there is none.
 */
export function zoneLines(zone: Zone | undefined, type: string | null, side: 'venta' | 'alquiler'): { mine: string; zone: string } | null {
  if (!zone || zone.status !== 'ok') return null
  // The site's words ("cuarto" for a room, as Analítica says, so the la/lo of every line agrees).
  const what = type && TYPE_PLURAL[type] ? capitalize(TYPE_PLURAL[type]) : 'Propiedades parecidas'
  const where = zone.district ? `en ${zone.district}` : 'en la zona'
  // No time unit: a rent may be monthly or per night, and the answer does not say which
  // (break-it NEG-05 2 #2). An asked rent is not a signed lease (1 #2). Dollars are
  // converted to soles at the server's rate, said as the owner screen says it (2 #4).
  const caveat = side === 'alquiler' ? 'alquileres pedidos, no cerrados' : 'precios pedidos, no de venta'
  return {
    mine: `S/.\u00a0${fmt(zone.mine)}`,
    zone: `${what} en ${side} ${where}: S/.\u00a0${fmt(zone.median)} por m², la mediana de ${fmt(zone.n)} (${caveat}; dólares a S/.\u00a0${zone.usdRate}).`,
  }
}

/** Price changes on the daily line, said of the listing: the owner reading it may not be who changed it. */
export function markLines(marks: ReportDaily['marks'] | undefined): string[] {
  return (marks ?? []).map((m) => `${shortDay(m.day)}: ${m.kind === 'price-down' ? 'bajó' : 'subió'} el precio`)
}
