// ASI-02 — every word of Visitas on the website. Where the app (ASI-01,
// VisitasWords) says the same thing the words are the same; the week view,
// its summary and "Moviendo · esperando a…" are the website's (boards
// w-ai-visits, w-ai-visit-moving). Times are Lima's (UTC-5 all year).
import { listingFacts } from '@/app/components/ui'
import { PROPERTY_TYPE_SHORT_LABELS, type PropertyType } from '@/types/enums'
import { ANONYMOUS, LISTING_GONE, PICK_A_SLOT } from '@/app/features/contactos/contactosWords'
import type { AgendaListing, AgendaVisit } from './visitasService'

export const COPY = {
  // COV-01b: what a screen reader says for the buyer's WhatsApp circle.
  buyerWhatsApp: 'WhatsApp de la persona',
  // COV-02 (concept w-contactos): the page's two tabs, as on the app (COV-01).
  tabAgenda: 'Agenda',
  tabContactos: 'Contactos',
  hoursButton: 'Horario de visitas',
  legendAsistente: 'La agendó tu asistente',
  legendMine: 'La agendaste tú',
  legendAdmin: 'La agendó tu inmobiliaria',
  legendMoving: 'Moviendo, esperando respuesta',
  legendCancelled: 'Cancelada',
  legendUnconfirmed: 'Sin confirmar',
  unconfirmed: 'Sin confirmar',
  confirmVisit: 'Confirmar visita',
  confirmedToast: 'Visita confirmada',
  legendHours: 'Tus horas de visita',
  noHoursYet: 'Aún no tienes horario de visitas.',
  setHours: 'Configurar horario',
  truncated: 'Hay más visitas de las que caben aquí.',
  visit: 'Visita',
  reminders: 'Recordatorios',
  reminderPending: 'Te lo recordaremos para que se lo envíes',
  reminderSent: 'Te lo recordamos',
  reminderNone: 'Sin recordatorio para esta visita',
  sendNow: 'Enviar',
  cancel: 'Cancelar',
  changeTime: 'Cambiar hora',
  moveNote: 'Te dejo el aviso listo para que se lo envíes por WhatsApp.',
  cancelVisit: 'Cancelar visita',
  back: 'Volver',
  whoAskedYes: 'Sí, lo pidió',
  whoAskedNo: 'No, fue decisión mía',
  cancelledToast: 'Visita cancelada',
  cancelled: 'Cancelada',
  sendWhatsApp: 'Enviar por WhatsApp',
  fromYourWhatsApp: 'Tú · desde tu WhatsApp',
  whatsAppOpens: 'Se abre tu WhatsApp con el texto escrito. Tú lo envías.',
  sentTo: 'Abriste tu WhatsApp con este aviso',
  openAgain: 'Abrir WhatsApp otra vez',
  answered: 'Ya respondió',
  close: 'Cerrar',
  hoursTitle: 'Horario de visitas',
  hoursQuestion: '¿Cuándo puedes mostrar casas?',
  hoursHelp: 'Solo se ofrecerán estos horarios a tus compradores.',
  noVisitsDay: 'Sin visitas',
  add: 'Agregar',
  removeRange: 'Quitar este horario',
  done: 'Listo',
  copyWeekdays: 'Copiar de lunes a viernes',
  copiedToast: 'Copiado de lunes a viernes',
  undo: 'Deshacer',
  save: 'Guardar',
  savedToast: 'Horario guardado',
  hoursStale: 'Tu horario cambió en otro lugar. Lo volvimos a cargar.',
  leaveTitle: '¿Salir sin guardar?',
  leaveBody: 'Los cambios de tu horario se perderán.',
  leave: 'Salir',
  stay: 'Seguir editando',
  startsAt: 'Desde',
  endsAt: 'Hasta',
} as const

const WEEKDAYS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']
const SHORT = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb']
const MONTHS_SHORT = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']

const LIMA_MS = 5 * 3_600_000

/** An instant on Lima's clock. weekday: 0 = Sunday. */
export function limaParts(isoString: string): { dayKey: string; y: number; m: number; d: number; weekday: number; hh: number; mm: number } {
  const t = new Date(Date.parse(isoString) - LIMA_MS)
  return {
    dayKey: t.toISOString().slice(0, 10),
    y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate(), weekday: t.getUTCDay(), hh: t.getUTCHours(), mm: t.getUTCMinutes(),
  }
}
export const dayKeyOfIso = (isoString: string): string => limaParts(isoString).dayKey
export const todayKey = (now: Date): string => dayKeyOfIso(now.toISOString())

function keyParts(key: string): { y: number; m: number; d: number; weekday: number } {
  const [y, m, d] = key.split('-').map(Number)
  return { y: y!, m: m!, d: d!, weekday: new Date(Date.UTC(y!, m! - 1, d!)).getUTCDay() }
}
export function addDays(key: string, n: number): string {
  const { y, m, d } = keyParts(key)
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10)
}
export function mondayOf(key: string): string {
  return addDays(key, -((keyParts(key).weekday + 6) % 7))
}
const daysBetween = (from: string, to: string): number => {
  const a = keyParts(from)
  const b = keyParts(to)
  return Math.round((Date.UTC(b.y, b.m - 1, b.d) - Date.UTC(a.y, a.m - 1, a.d)) / 86_400_000)
}
/** The instant a Lima day starts. */
export const limaDayStart = (key: string): number => {
  const { y, m, d } = keyParts(key)
  return Date.UTC(y, m - 1, d) + LIMA_MS
}

const hm = (hh: number, mm: number): string => `${hh}:${String(mm).padStart(2, '0')}`
const lower = (s: string): string => s.toLowerCase()

/** "14 – 20 dic"; "28 dic – 3 ene". */
export function weekRangeLabel(monday: string): string {
  const a = keyParts(monday)
  const b = keyParts(addDays(monday, 6))
  return a.m === b.m ? `${a.d} – ${b.d} ${MONTHS_SHORT[b.m - 1]}` : `${a.d} ${MONTHS_SHORT[a.m - 1]} – ${b.d} ${MONTHS_SHORT[b.m - 1]}`
}

/** "Lun 14"; today "Sáb 12 · hoy". */
export function dayColumnLabel(key: string, now: Date): string {
  const p = keyParts(key)
  return `${SHORT[p.weekday]} ${p.d}${key === todayKey(now) ? ' · hoy' : ''}`
}
export const dayShort = (key: string): string => SHORT[keyParts(key).weekday]!
export const dayNumber = (key: string): number => keyParts(key).d

/** "Esta semana · 8 visitas, 5 las agendó tu asistente"; another week "Semana del 21 dic · 3 visitas". */
export function weekSummary(visits: AgendaVisit[], monday: string, now: Date): string {
  const head = monday === mondayOf(todayKey(now)) ? 'Esta semana' : `Semana del ${keyParts(monday).d} ${MONTHS_SHORT[keyParts(monday).m - 1]}`
  const n = visits.length
  if (n === 0) return `${head} · Sin visitas`
  const hers = visits.filter((v) => v.bookedVia === 'asistente').length
  const count = `${n} ${n === 1 ? 'visita' : 'visitas'}`
  if (!hers) return `${head} · ${count}`
  const share = hers === 1 ? (n === 1 ? 'la agendó' : '1 la agendó') : `${hers} las agendó`
  return `${head} · ${count}, ${share} tu asistente`
}

const visitDay = (v: AgendaVisit): string => v.local.slice(0, 10)
export const visitTime = (v: AgendaVisit): string => v.local.slice(11, 16)

/** "Lunes 14 dic · 10:00" (board w-ai-visit). */
export function drawerTitle(v: AgendaVisit): string {
  const p = keyParts(visitDay(v))
  return `${WEEKDAYS[p.weekday]} ${p.d} ${MONTHS_SHORT[p.m - 1]} · ${visitTime(v)}`
}

/** "30 minutos · Castilla" — the district only, never the street. */
export function durationLine(v: AgendaVisit): string {
  const minutes = Math.round((Date.parse(v.end) - Date.parse(v.start)) / 60_000)
  return [`${minutes} minutos`, v.listing.district?.trim() || null].filter(Boolean).join(' · ')
}

export const buyer = (v: AgendaVisit): string => v.buyerName?.trim() || ANONYMOUS
export const initial = (v: AgendaVisit): string => buyer(v).slice(0, 1).toUpperCase()
export function firstName(v: AgendaVisit): string | null {
  const first = v.buyerName?.trim().split(/\s+/)[0]
  return first ? first : null
}
export const listingTitle = (v: AgendaVisit): string => v.listing.title ?? LISTING_GONE

export function bookedBy(v: AgendaVisit): string {
  if (v.bookedVia === 'asistente') return 'Agendó tu asistente'
  if (v.bookedVia === 'admin') return COPY.legendAdmin
  // Handed over to him (LEAD-06): someone else booked it, and the agenda does
  // not say who (COV-02, as COV-01 on the app).
  if (v.handover) return 'Agendada'
  return COPY.legendMine
}

/** "Hoy, 14:00", "Ayer, 17:00", "Mañana, 8:00", else "Jueves 10, 8:00" (within the past week: "Sábado, 19:12"). */
export function reminderWhen(isoString: string, now: Date): string {
  const p = limaParts(isoString)
  const diff = daysBetween(todayKey(now), p.dayKey)
  const time = hm(p.hh, p.mm)
  if (diff === 0) return `Hoy, ${time}`
  if (diff === -1) return `Ayer, ${time}`
  if (diff === 1) return `Mañana, ${time}`
  if (diff < 0 && diff > -7) return `${WEEKDAYS[p.weekday]}, ${time}`
  return `${WEEKDAYS[p.weekday]} ${p.d}, ${time}`
}
export const bookedWhen = (v: AgendaVisit, now: Date): string => (v.bookedAt ? reminderWhen(v.bookedAt, now) : '')

/** "S/ 1,400 al mes", "US$ 120,000"; null with no price. */
export function priceLine(l: AgendaListing): string | null {
  if (l.price === null || l.price <= 0) return null
  const symbol = l.currency === 'USD' ? 'US$' : 'S/.'
  return `${symbol} ${Math.round(l.price).toLocaleString('en-US')}${l.operationType === 'alquiler' ? ' al mes' : ''}`
}

/** "Casa · 3 hab. · 120 m²"; null without a type. */
export function factsLine(l: AgendaListing): string | null {
  if (!l.propertyType) return null
  const label = PROPERTY_TYPE_SHORT_LABELS[l.propertyType as PropertyType]
    ?? `${l.propertyType.slice(0, 1).toUpperCase()}${l.propertyType.slice(1)}`
  return listingFacts({ typeLabel: label, bedrooms: l.bedrooms ?? undefined, areaM2: l.areaM2 === null ? undefined : Math.round(l.areaM2) })
}

/** What a chip says to a screen reader: time, buyer, place, who booked. */
export function chipLabel(v: AgendaVisit): string {
  const who = v.bookedVia === 'asistente' ? 'agendó tu asistente' : lower(bookedBy(v))
  return `${visitTime(v)}, ${buyer(v)}, ${listingTitle(v)}, ${who}`
}

/** "a hoy" / "a mañana" / "al miércoles 9" for a Lima day. */
function toDay(key: string, now: Date): string {
  const diff = daysBetween(todayKey(now), key)
  if (diff === 0) return 'a hoy'
  if (diff === 1) return 'a mañana'
  const p = keyParts(key)
  return `al ${lower(WEEKDAYS[p.weekday]!)} ${p.d}`
}
/** "hoy" / "mañana" / "el miércoles 9". */
function onDay(key: string, now: Date): string {
  const diff = daysBetween(todayKey(now), key)
  if (diff === 0) return 'hoy'
  if (diff === 1) return 'mañana'
  const p = keyParts(key)
  return `el ${lower(WEEKDAYS[p.weekday]!)} ${p.d}`
}

export function moveTitle(v: AgendaVisit): string {
  const first = firstName(v)
  return first ? `Cambiar la visita de ${first}` : 'Cambiar la visita'
}

/** "ELIGE UN HORARIO", then "MOVER A MAÑANA, 11:00" / "MOVER AL MIÉRCOLES 9, 11:00". */
export function moveButton(local: string | null, now: Date): string {
  if (!local) return PICK_A_SLOT
  return `MOVER ${toDay(local.slice(0, 10), now).toUpperCase()}, ${local.slice(11, 16)}`
}
export const movedToast = (local: string, now: Date): string => `Visita movida ${toDay(local.slice(0, 10), now)}, ${local.slice(11, 16)}`

export function cancelTitle(v: AgendaVisit): string {
  const first = firstName(v)
  return first ? `¿Cancelar la visita de ${first}?` : '¿Cancelar la visita?'
}

/** "Hoy, 17:00 · Casa en Castilla". */
export function cancelLine(v: AgendaVisit, now: Date): string {
  const key = visitDay(v)
  const diff = daysBetween(todayKey(now), key)
  const p = keyParts(key)
  const when = diff === 0 ? 'Hoy' : diff === 1 ? 'Mañana' : `${WEEKDAYS[p.weekday]} ${p.d}`
  return `${when}, ${visitTime(v)} · ${listingTitle(v)}`
}

export function notifyTitle(v: AgendaVisit): string {
  const first = firstName(v)
  return first ? `Avisarle a ${first}` : 'Avisarle'
}
export function whoAsked(v: AgendaVisit): string {
  const first = firstName(v)
  return first ? `¿Lo pidió ${first}?` : '¿Lo pidió la persona?'
}

export function noticeHeading(v: AgendaVisit): string {
  const first = firstName(v)
  return first ? `Te dejo el aviso listo para ${first}` : 'Te dejo el aviso listo'
}

/** The app's notice line: "Avísale a Raúl que su visita ahora es el miércoles 9 a las 17:00". */
export function noticeBody(kind: 'moved' | 'cancelled', v: AgendaVisit, now: Date): string {
  const who = firstName(v) ?? 'la persona'
  const key = visitDay(v)
  if (kind === 'moved') return `Avísale a ${who} que su visita ahora es ${onDay(key, now)} a las ${visitTime(v)}`
  const diff = daysBetween(todayKey(now), key)
  const p = keyParts(key)
  const of = diff === 0 ? 'de hoy' : diff === 1 ? 'de mañana' : `del ${lower(WEEKDAYS[p.weekday]!)} ${p.d}`
  return `Avísale a ${who} que cancelaste su visita ${of} a las ${visitTime(v)}`
}

/** Board w-ai-visit-cancel's toast: "Visita cancelada · Falta enviarle el aviso a Andrés." */
export function cancelledPendingToast(v: AgendaVisit): string {
  const first = firstName(v)
  return first ? `Visita cancelada · Falta enviarle el aviso a ${first}.` : 'Visita cancelada · Falta enviar el aviso.'
}

/** "Moviendo · esperando a Andrés" (board w-ai-visit-moving). */
export function movingBadge(v: AgendaVisit): string {
  const first = firstName(v)
  return first ? `Moviendo · esperando a ${first}` : 'Moviendo · esperando respuesta'
}

/** Under the notice once sent. The visit is already at its new time (the server moves it at once). */
export function movingLine(v: AgendaVisit, now: Date): string {
  const first = firstName(v)
  return `La moviste ${onDay(visitDay(v), now).replace(/^el /, 'al ')} a las ${visitTime(v)}. Cuando ${first ? `${first} ` : ''}te conteste, toca Ya respondió.`
}

/** "Esperando a Andrés" on the chip. */
export function waitingChip(v: AgendaVisit): string {
  const first = firstName(v)
  return first ? `Esperando a ${first}` : 'Esperando respuesta'
}

/**
 * LEAD-06 (04 §3.4): the drawer's line on a visit handed over to him.
 * "Te pasaron esta visita de Jorge Paz. Tienes hasta mañana, 10:00 para confirmarla.""
 */
export function handoverLine(v: AgendaVisit, now: Date): string | null {
  const h = v.handover
  if (!h || h.state !== 'unconfirmed') return null
  const from = h.fromName ? ` de ${h.fromName}` : ''
  if (h.overdue || !h.confirmBy) return `Te pasaron esta visita${from}. Confírmala cuanto antes: el comprador espera saber que vas.`
  const when = reminderWhen(h.confirmBy, now)
  return `Te pasaron esta visita${from}. Tienes hasta ${when.charAt(0).toLowerCase()}${when.slice(1)} para confirmarla.`
}

/** COV-01b (w-visit-handover): the buyer's number half hidden, «+51 913 *** 227»; null when not a number. */
export function maskedPhone(digits: string): string | null {
  if (!/^\d{8,15}$/.test(digits)) return null
  const last = digits.slice(-3)
  if (digits.length === 11 && digits.startsWith('51')) return `+51 ${digits.slice(2, 5)} *** ${last}`
  return `+${digits.slice(0, digits.length - 7)} *** ${last}`
}
