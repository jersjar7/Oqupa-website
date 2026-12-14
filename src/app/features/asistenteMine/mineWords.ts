// ASI-12 — Mi asistente on oqupa.com (boards w-ai-mine, w-ai-cap-700/900/
// paused, b-ai-capw, w-ai-cal-off): the words and numbers. The same as the
// app's Hoy and Tu asistente (ASI-06 asistente_home.dart, AS-09
// asistente_settings.dart; spec 06 §5, §16.9), so the website reads like the
// app. Lima wall time (UTC−5, no DST). Spanish with accents; no code names.
import type { DayKey, HoursRange } from '@/app/features/visitas/visitasService'
import { DAY_KEYS } from '@/app/features/visitas/hoursRanges'
import type { AsistenteSettings, MorningReport, QuietHours } from '@/app/features/asistenteSetup/setupService'
import { draftsUntil } from '@/app/features/asistenteSetup/setupWords'

export const CAP = 950
export const FIRST_WARNING = 700
export const SECOND_WARNING = 900

const LIMA_MS = 5 * 3_600_000
const NBSP = ' '
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
const WEEKDAY_NAMES = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
const DAY_SHORT: Record<DayKey, string> = { mon: 'Lun', tue: 'Mar', wed: 'Mié', thu: 'Jue', fri: 'Vie', sat: 'Sáb', sun: 'Dom' }

/** The instant as a Date whose UTC fields read as Lima's wall clock. */
const lima = (ms: number) => new Date(ms - LIMA_MS)
const ym = (d: Date) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`
const hm = (d: Date) => `${d.getUTCHours()}:${String(d.getUTCMinutes()).padStart(2, '0')}`

export const COPY = {
  tabsLabel: 'Asistente',
  tabMine: 'Mi asistente',
  tabReports: 'Reportes',

  // The counter (board b-ai-capw).
  counterTitle: 'Mensajes de tu asistente',
  counterBefore: 'Llevas ',
  counterAfter: ' de 950 mensajes este mes',
  counterTest: 'Contador de prueba del simulador',
  counterFailed: 'No pudimos cargar tus mensajes de este mes.',
  capPausedTitle: 'Tu asistente se pausó',

  // Her state.
  pause: 'Pausar',
  resume: 'Reanudar',
  answering: 'Respondiendo en tu WhatsApp',
  answeringNoVisits: 'Responde, sin ofrecer visitas',
  paused: 'En pausa',
  vacation: 'De vacaciones',
  off: 'Apagada',
  draftsHint: 'Te deja cada respuesta como borrador. Tú la revisas y la envías.',
  pausedLine: 'Mientras, respondes tú.',
  stoppedHint: 'No responde a nadie. Tus compradores te siguen escribiendo por WhatsApp.',
  capPausedBody: 'Tus compradores te siguen escribiendo en tu WhatsApp Business. Respóndeles tú.',

  // Pausar (board ai-pause).
  pauseTitle: 'Pausar tu asistente',
  pauseLine: 'Mientras tanto, respondes tú.',
  pausedToast: 'Tu asistente está en pausa.',
  resumedToast: 'Tu asistente volvió a responder.',
  changeFailed: 'No se pudo cambiar. Inténtalo de nuevo.',

  // Cómo te ayudo (same rows as the phone).
  howIHelp: 'Cómo te ayudo',
  rowIntroduce: 'Se presenta como',
  rowQuiet: 'Horas de silencio',
  rowReport: 'Resumen de la mañana',
  rowFollow: 'Vuelve a escribir al comprador que no responde',
  rowHours: 'Horario de visitas',
  seeHours: 'Ver tu horario',
  change: 'Cambiar',
  introTitle: '¿Cómo se presenta?',
  quietQuestion: '¿Cuándo no quieres que te escriba a ti?',
  reportQuestion: '¿Te mando un resumen cada mañana?',
  chatHint: 'En la app también puedes pedírselo en su chat, por ejemplo «pausa», «vuelve» o «no me escribas antes de las 9».',
  saved: 'Listo. Tu asistente ya lo sabe.',

  // Conexiones and «Calendario desconectado» (board w-ai-cal-off).
  connections: 'Conexiones',
  whatsapp: 'WhatsApp Business',
  calendar: 'Google Calendar',
  connected: 'Conectado',
  notConnected: 'Sin conectar',
  noAccess: 'Sin acceso',
  missingPermission: 'Falta un permiso',
  connect: 'Conectar',
  calOffTitle: 'Tu Google Calendar se desconectó',
  calOffLine: 'Tu asistente sigue respondiendo, pero no ofrece visitas hasta que lo conectes de nuevo.',
  reconnect: 'Conectar de nuevo',
  calStartFailed: 'No pudimos abrir Google. Inténtalo de nuevo.',

  // Before set-up, new terms, failures.
  notSetUpTitle: 'Primero activa tu asistente',
  notSetUpLine: 'Toma unos minutos.',
  setUp: 'CONFIGURAR',
  staleTerms: 'Los términos cambiaron. Vuelve a leerlos.',
  readTerms: 'Leer',
  retry: 'Reintentar',
} as const

// --- The counter (spec 06 §5) ---------------------------------------------------

export interface Month { year: number; month: number }

export interface Usage {
  count: number
  /** Paused for the rest of the month: at 950, or when a reply no longer fitted (Lima `pausedAt`). */
  capPaused: boolean
  /** The simulator's test counter (a teammate on staging), not his own. */
  test: boolean
  /** The 1st of next Lima month. */
  resumesOn: Month
}

export type UsageDoc = Record<string, unknown> | null | undefined

/** His Lima and UTC months, then the simulator's (06 §11.9), in the order [usageOf] takes them. */
export function usageDocIds(uid: string, nowMs: number): [string, string, string, string] {
  const l = ym(lima(nowMs))
  const u = ym(new Date(nowMs))
  return [`${uid}_${l}`, `${uid}_utc-${u}`, `sim_${uid}_${l}`, `sim_${uid}_utc-${u}`]
}

const countOf = (d: UsageDoc): number => {
  const c = d?.count
  if (typeof c !== 'number' || !Number.isInteger(c) || c < 0) return 0
  return Math.min(c, CAP)
}
const pausedAt = (d: UsageDoc): boolean => d?.pausedAt !== undefined && d?.pausedAt !== null

/** N is the larger of the two months; the simulator's only while his own month is empty. */
export function usageOf(docs: { lima?: UsageDoc; utc?: UsageDoc; simLima?: UsageDoc; simUtc?: UsageDoc }, nowMs: number): Usage {
  const l = lima(nowMs)
  const next = l.getUTCMonth() + 2
  const resumesOn = next > 12 ? { year: l.getUTCFullYear() + 1, month: 1 } : { year: l.getUTCFullYear(), month: next }
  const own = Math.max(countOf(docs.lima), countOf(docs.utc))
  const ownPaused = pausedAt(docs.lima)
  const sim = Math.max(countOf(docs.simLima), countOf(docs.simUtc))
  const simPaused = pausedAt(docs.simLima)
  const test = own === 0 && !ownPaused && (sim > 0 || simPaused)
  const count = test ? sim : own
  return { count, capPaused: count >= CAP || (test ? simPaused : ownPaused), test, resumesOn }
}

export type Level = 'normal' | 'warn700' | 'warn900' | 'paused'

export function levelOf(u: Usage): Level {
  if (u.capPaused) return 'paused'
  if (u.count >= SECOND_WARNING) return 'warn900'
  if (u.count >= FIRST_WARNING) return 'warn700'
  return 'normal'
}

export const leftOf = (u: Usage) => Math.max(0, CAP - u.count)

/** «el 1 de enero», never broken across lines. */
export const firstOf = (m: Month) => `el${NBSP}1${NBSP}de${NBSP}${MONTHS[m.month - 1]}`

export function counterLeft(u: Usage): string | null {
  const level = levelOf(u)
  if (level === 'warn700') return `Te quedan ${leftOf(u)}.`
  if (level === 'warn900') return `Te quedan ${leftOf(u)}. Después se pausa hasta ${firstOf(u.resumesOn)}.`
  return null
}

export const capPausedLine = (u: Usage) => (u.count >= CAP
  ? `Llegó a 950 mensajes. Vuelve ${firstOf(u.resumesOn)}.`
  : `Llegó al límite del mes. Vuelve ${firstOf(u.resumesOn)}.`)

// --- Her state ------------------------------------------------------------------

export type Status = 'active' | 'drafts' | 'paused' | 'capped'

type StateView = Pick<AsistenteSettings, 'state' | 'draftsOnlyUntil' | 'introduceAs'> & { pausedUntil?: string | null }

/** His own pause wins over the cap; the cap over answering. */
export function statusOf(s: Pick<AsistenteSettings, 'state'>, u: Usage | null): Status {
  if (s.state === 'paused' || s.state === 'vacation' || s.state === 'off') return 'paused'
  if (u?.capPaused) return 'capped'
  return s.state === 'drafts_only' ? 'drafts' : 'active'
}

export function statusTitle(s: StateView, status: Status, calendarOff: boolean): string {
  switch (status) {
    // The date and the reason are the counter card's (UI review r1): said once.
    case 'capped': return COPY.paused
    case 'paused': return s.state === 'vacation' ? COPY.vacation : s.state === 'off' ? COPY.off : COPY.paused
    case 'drafts': return s.draftsOnlyUntil ? draftsUntil(s.draftsOnlyUntil) : 'Borradores'
    default: return calendarOff ? COPY.answeringNoVisits : COPY.answering
  }
}

export function statusLine(s: StateView, status: Status, nowMs: number): string | null {
  switch (status) {
    case 'capped': return COPY.capPausedBody
    case 'paused': return s.state === 'paused' ? `${pausedUntilLine(s.pausedUntil ?? null, nowMs, s.introduceAs)} · ${COPY.pausedLine}` : COPY.stoppedHint
    case 'drafts': return COPY.draftsHint
    default: return null
  }
}

const dayIndex = (ms: number) => Math.floor((ms - LIMA_MS) / 86_400_000)

/** «Hasta las 10:30», «Hasta mañana a las 7:00», «Hasta el lunes 21 a las 7:00», or until he resumes her. */
export function pausedUntilLine(untilIso: string | null, nowMs: number, introduceAs: 'la' | 'el'): string {
  const until = untilIso ? Date.parse(untilIso) : Number.NaN
  if (Number.isNaN(until)) return introduceAs === 'el' ? 'Hasta que lo reanudes' : 'Hasta que la reanudes'
  const u = lima(until)
  const days = dayIndex(until) - dayIndex(nowMs)
  if (days <= 0) return `Hasta las ${hm(u)}`
  if (days === 1) return `Hasta mañana a las ${hm(u)}`
  return `Hasta el ${WEEKDAY_NAMES[u.getUTCDay()]} ${u.getUTCDate()} a las ${hm(u)}`
}

// --- Pausar ---------------------------------------------------------------------

export type PauseChoice = 'hour' | 'threeHours' | 'tomorrow' | 'monday'

export const PAUSE_CHOICES: { value: PauseChoice; title: string }[] = [
  { value: 'hour', title: '1 hora' },
  { value: 'threeHours', title: '3 horas' },
  { value: 'tomorrow', title: 'Hasta mañana' },
  { value: 'monday', title: 'Hasta el lunes' },
]

const BUTTONS: Record<PauseChoice, string> = {
  hour: 'Pausar 1 hora', threeHours: 'Pausar 3 horas', tomorrow: 'Pausar hasta mañana', monday: 'Pausar hasta el lunes',
}
export const pauseButton = (c: PauseChoice) => BUTTONS[c]

/** When the pause ends (ms): «mañana» and «el lunes» mean when his quiet hours end (08:00 without); from a Monday, next Monday. */
export function pauseUntil(choice: PauseChoice, nowMs: number, quiet: QuietHours | null): number {
  if (choice === 'hour') return nowMs + 3_600_000
  if (choice === 'threeHours') return nowMs + 3 * 3_600_000
  const [h, m] = (quiet?.end ?? '08:00').split(':').map(Number) as [number, number]
  const l = lima(nowMs)
  const isoWeekday = l.getUTCDay() === 0 ? 7 : l.getUTCDay()
  const days = choice === 'tomorrow' ? 1 : ((8 - isoWeekday) % 7 || 7)
  return Date.UTC(l.getUTCFullYear(), l.getUTCMonth(), l.getUTCDate() + days, h, m) + LIMA_MS
}

// --- Cómo te ayudo --------------------------------------------------------------

export const introduceLabel = (a: 'la' | 'el') => (a === 'el' ? 'el asistente' : 'la asistente')

export function quietLine(q: QuietHours | null): string {
  if (!q) return 'Te escribe a cualquier hora'
  if (q.start === '00:00') return `Antes de las ${q.end}`
  if (q.end === '00:00') return `Después de las ${q.start}`
  return `De ${q.start} a ${q.end}`
}

export const reportLine = (m: MorningReport | null) => (m === null ? 'Sin elegir' : m.enabled && m.time ? `Sí, a las ${m.time}` : 'No')
export const reportChoice = (time: string | null) => (time === null ? 'No' : `Sí, a las ${time}`)
export const followLine = (on: boolean | null) => (on === null ? 'Sin elegir' : on ? 'Sí' : 'No')

/** The app's choices (AsistenteCopy.quietChoices / reportChoices). */
export const QUIET_CHOICES: (QuietHours | null)[] = [{ start: '22:00', end: '07:00' }, { start: '21:00', end: '08:00' }, null]
export const REPORT_CHOICES: (string | null)[] = ['07:00', '08:00', null]

export const hasHours = (week: Record<DayKey, HoursRange[]>) => DAY_KEYS.some((d) => week[d].length > 0)

/** «Lun · Sáb»: the days that have visit hours. */
export const hoursLine = (week: Record<DayKey, HoursRange[]>) =>
  (hasHours(week) ? DAY_KEYS.filter((d) => week[d].length > 0).map((d) => DAY_SHORT[d]).join(' · ') : 'Aún no tienes horario.')

/** ASI-15: his inmobiliaria stopped her (AS-11). Only an admin lifts it: no Reanudar here. */
export const TEAM_STOP = {
  paused_all: 'En pausa por tu inmobiliaria',
  turned_off: 'Apagada por tu inmobiliaria',
  line: 'Tus compradores te siguen escribiendo a tu WhatsApp: respóndeles tú.',
  /** UI review r1: why Pausar sits beside «En pausa». */
  pauseNote: 'Si la pausas tú, sigue en pausa cuando tu inmobiliaria la reanude.',
} as const
