// ASI-04 — the words of Reportes (concepts w-ai-report, w-ai-report-ask),
// in Lima time. Spanish, with accents; no code names.
import type { Period, Report } from './reportesService'

export const ASISTENTE_SWITCH = 'asistente'
export const REPORTES_PATH = '/app/asistente/reportes'

export const COPY = {
  title: 'Reportes',
  navLabel: 'Asistente',
  ask: 'Pedir un reporte',
  askTitle: 'Pedir un reporte',
  what: 'De qué',
  sendToChat: 'Enviar a mi chat de Oqupa',
  download: 'Descargar PDF',
  pdf: 'PDF',
  sentToast: 'Listo. También está en tu chat con la asistente en la app.',
  pdfReadyToast: 'Tu PDF está listo.',
  alsoInChat: 'También en la app',
  openPdf: 'Abrir PDF',
  alsoInChatLine: 'También puedes pedírselo en el chat de la app.',
  chatExample: 'Mándame el reporte de la semana',
  chatExampleReply: 'Aquí está.',
  footer: 'Lo preparó tu asistente de Oqupa con tus propiedades y tus chats.',
  emptyTitle: 'Aún no tienes reportes',
  notSetUpTitle: 'Primero activa tu asistente',
  notSetUpLine: 'Toma unos minutos.',
  setUp: 'CONFIGURAR',
  retry: 'Reintentar',
  asked: 'Pedido',
  listLabel: 'Tus reportes',
} as const

export const PERIOD_CHOICES: { value: Period; title: string; description: string }[] = [
  { value: 'week', title: 'Reporte de la semana', description: 'Tus últimos 7 días: cuántas veces vieron tus propiedades, quién te escribió y tus visitas.' },
  { value: 'today', title: 'Resumen de hoy', description: 'Quién te escribió desde ayer, tus visitas de hoy y tus mensajes del mes.' },
]

const LIMA_OFFSET_MS = 5 * 60 * 60 * 1000
const DAY_MS = 24 * 60 * 60 * 1000
const WEEKDAYS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']
const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']

const lima = (ms: number) => new Date(ms - LIMA_OFFSET_MS)
const dayIndex = (ms: number) => Math.floor((ms - LIMA_OFFSET_MS) / DAY_MS)
const hhmm = (ms: number) => {
  const d = lima(ms)
  return `${d.getUTCHours()}:${String(d.getUTCMinutes()).padStart(2, '0')}`
}
const shortDate = (ms: number) => `${lima(ms).getUTCDate()} ${MONTHS[lima(ms).getUTCMonth()]}`

/** «Hoy», «Ayer», «Domingo» (this week), else «7 dic». */
export function dayWord(atMs: number, nowMs: number): string {
  const diff = dayIndex(nowMs) - dayIndex(atMs)
  if (diff === 0) return 'Hoy'
  if (diff === 1) return 'Ayer'
  if (diff > 1 && diff < 7) return WEEKDAYS[lima(atMs).getUTCDay()]!
  return shortDate(atMs)
}

/** The list row: «Hoy» / «Lunes 14 dic · 8:00»; a report he asked for: «Reporte de la semana» / «Pedido · Hoy 11:02». */
export function listRow(r: Report, nowMs: number): { label: string; sub: string } {
  const what = r.period === 'week' ? 'Reporte de la semana' : 'Resumen de hoy'
  if (r.atMs === null) return { label: r.asked ? what : r.title, sub: r.dateLine }
  if (r.asked) return { label: what, sub: `${COPY.asked} · ${dayWord(r.atMs, nowMs)} ${hhmm(r.atMs)}` }
  const word = dayWord(r.atMs, nowMs)
  const weekday = WEEKDAYS[lima(r.atMs).getUTCDay()]!
  const sub = word === 'Hoy' || word === 'Ayer'
    ? `${weekday} ${shortDate(r.atMs)} · ${hhmm(r.atMs)}`
    : `${shortDate(r.atMs)} · ${hhmm(r.atMs)}`
  return { label: word, sub }
}

/** The page's line under its title. */
export function morningLine(time: string | null): string {
  if (!time) return 'Pídele uno a tu asistente cuando quieras.'
  return `Tu asistente te deja uno cada mañana a las ${time.replace(/^0(\d)/, '$1')}.`
}

/** The empty page's line. */
export function emptyLine(time: string | null): string {
  if (!time) return 'Pide uno cuando quieras: tu día o tus últimos 7 días.'
  return `El primero llega mañana a las ${time.replace(/^0(\d)/, '$1')}. También puedes pedir uno ahora.`
}

/**
 * Her greeting as a sentence («Buenos días, Rita. Tu resumen de hoy:» → «… hoy.»),
 * or null for the week's, which only repeats the date label (as the PDF does).
 */
export function greetingSentence(g: string): string | null {
  if (!g.trim() || /^Tu semana\b/.test(g)) return null
  return g.replace(/[:：]\s*$/, '.')
}
