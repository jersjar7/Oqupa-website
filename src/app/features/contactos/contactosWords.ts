// LEAD-07 — the words of Visitas → Contactos and of the Agendar visita window,
// the same on the app (lead07 contract). Days are Lima days: a contact at
// 23:30 Lima on the 10th is the 10th, whatever UTC says.
import type { Contact } from './contactosService'

export const ANONYMOUS = 'Persona interesada'
export const LISTING_GONE = 'Publicación eliminada'
export const EMPTY_LINE = 'Aquí verás a quien pida tu contacto en tus publicaciones.'
export const NO_SLOTS = 'No hay horarios libres en los próximos 14 días.'
export const PICK_A_SLOT = 'ELIGE UN HORARIO'
export const LISTING_INACTIVE = 'Publicación no activa'
/** A listing whose visits go in its asesor's agenda, not the publisher's (04 §3.5). */
export const AGENDA_ELSEWHERE = 'Las visitas las agenda quien la atiende'

const KINDS: Record<string, string> = {
  contact_gate: 'Pidió tu contacto',
  whatsapp_tap: 'Abrió WhatsApp',
  asistente_chat: 'Escribió a tu asistente',
}

// 'other' and anything unknown say nothing.
const ARRIVALS: Record<string, string> = {
  direct: 'Desde Oqupa',
  whatsapp: 'Desde WhatsApp',
  facebook: 'Desde Facebook',
  google: 'Desde Google',
  share: 'Desde un enlace compartido',
  whatsapp_estado: 'Desde un estado de WhatsApp',
  instagram_story: 'Desde una historia de Instagram',
  ficha_qr: 'Desde el QR de la ficha',
  owner_report: 'Desde un informe al dueño',
}

const MONTHS_SHORT = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
const WEEKDAYS_SHORT = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb']
const WEEKDAYS_LONG = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']

export const personLine = (c: Contact): string => c.name ?? ANONYMOUS
export const listingLine = (c: Contact): string => c.listing.title ?? LISTING_GONE

const LIMA_DAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima', year: 'numeric', month: '2-digit', day: '2-digit' })

/** 'YYYY-MM-DD' of an instant, in Lima. */
function limaDayKey(d: Date): string {
  return LIMA_DAY.format(d)
}

/** Whole days from one 'YYYY-MM-DD' to another. */
function daysBetween(from: string, to: string): number {
  const [a, b] = [from, to].map((k) => {
    const [y, m, d] = k.split('-').map(Number)
    return Date.UTC(y!, m! - 1, d!)
  })
  return Math.round((b! - a!) / 86_400_000)
}

function parts(key: string): { y: number; m: number; d: number; weekday: number } {
  const [y, m, d] = key.split('-').map(Number)
  return { y: y!, m: m!, d: d!, weekday: new Date(Date.UTC(y!, m! - 1, d!)).getUTCDay() }
}

/** "Ahora", "Hace N min", "Hace N h", "Ayer", "12 dic" (with the year when not this one). */
export function whenLabel(iso: string, now: Date): string {
  const at = new Date(iso)
  if (Number.isNaN(at.getTime())) return ''
  const ms = now.getTime() - at.getTime()
  if (ms < 60_000) return 'Ahora'
  if (ms < 3_600_000) return `Hace ${Math.floor(ms / 60_000)} min`
  if (ms < 86_400_000) return `Hace ${Math.floor(ms / 3_600_000)} h`
  const day = limaDayKey(at)
  const today = limaDayKey(now)
  if (daysBetween(day, today) === 1) return 'Ayer'
  const p = parts(day)
  const base = `${p.d} ${MONTHS_SHORT[p.m - 1]}`
  return p.y === parts(today).y ? base : `${base} ${p.y}`
}

/**
 * How they came, part by part: kinds, then where from, then when.
 * `drawn` (COV-02, concept w-contactos; the app's COV-01): «hace 12 min» in
 * lower case after the other parts, as the drawing writes it mid-line.
 */
export function howParts(c: Contact, now: Date, { drawn = false }: { drawn?: boolean } = {}): string[] {
  const bits = c.kinds.map((k) => KINDS[k]).filter((w): w is string => !!w)
  const from = c.arrival ? ARRIVALS[c.arrival] : undefined
  if (from) bits.push(from)
  const when = whenLabel(c.lastAt, now)
  if (when) bits.push(drawn && bits.length > 0 && when.startsWith('Hace ') ? `h${when.slice(1)}` : when)
  return bits
}

/** The person's initial for the round avatar (COV-02); null for an unnamed person (a person icon). */
export function personInitial(c: Contact): string | null {
  const first = c.name?.trim().charAt(0)
  return first ? first.toLocaleUpperCase('es-PE') : null
}

/** How they came, joined with " · ". */
export function howLine(c: Contact, now: Date): string {
  return howParts(c, now).join(' · ')
}

/** 'YYYY-MM-DD' of a slot's Lima wall time ('YYYY-MM-DD HH:MM'). */
export const dayKeyOf = (local: string): string => local.slice(0, 10)
/** 'HH:MM' of a slot's Lima wall time. */
export const timeOf = (local: string): string => local.slice(11, 16)

/** "Hoy", "Mañana", else "Martes 15" (the full weekday: "Mar 15" reads as March). */
export function dayChipLabel(dayKey: string, now: Date): string {
  const diff = daysBetween(limaDayKey(now), dayKey)
  if (diff === 0) return 'Hoy'
  if (diff === 1) return 'Mañana'
  const p = parts(dayKey)
  const w = WEEKDAYS_LONG[p.weekday]!
  return `${w[0]!.toUpperCase()}${w.slice(1)} ${p.d}`
}

/** "ELIGE UN HORARIO" until a slot is chosen; then "AGENDAR MARTES 15, 10:00". */
export function bookButtonLabel(local: string | null, now: Date): string {
  if (!local) return PICK_A_SLOT
  return `AGENDAR ${dayChipLabel(dayKeyOf(local), now).toUpperCase()}, ${timeOf(local)}`
}

/**
 * COV-01b (w-contactos): "Visita agendada · lun 7 dic, 17:00" — the table
 * shows it in capitals; the words alone when the server sent no time.
 */
export function bookedLine(local: string | null): string {
  const when = bookedWhenOf(local)
  return when ? `Visita agendada · ${when}` : 'Visita agendada'
}

/** "lun 7 dic, 17:00" — the part kept on one line; null without a time. */
export function bookedWhenOf(local: string | null): string | null {
  if (!local) return null
  const p = parts(dayKeyOf(local))
  return `${WEEKDAYS_SHORT[p.weekday]!.toLowerCase()} ${p.d} ${MONTHS_SHORT[p.m - 1]}, ${timeOf(local)}`
}

/** "Visita agendada: lun 14 dic, 11:00" (short weekday and month, lowercase). */
export function bookedMessage(local: string): string {
  const p = parts(dayKeyOf(local))
  return `Visita agendada: ${WEEKDAYS_SHORT[p.weekday]!.toLowerCase()} ${p.d} ${MONTHS_SHORT[p.m - 1]}, ${timeOf(local)}`
}

/**
 * A refusal about the chosen time (gone, taken, past, outside the hours, a
 * full agenda): every one of the server's asks to pick another, so the window
 * offers the slots again.
 */
export function isSlotRefusal(message: string): boolean {
  return /elige otro|ya no está disponible|ocupado/i.test(message)
}
