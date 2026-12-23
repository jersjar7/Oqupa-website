// ASI-15 — the words of Asistente · el equipo (boards w-ai-home, w-ai-agent,
// w-ai-agentoff, w-ai-pauseall, w-ai-paused, w-ai-usage, w-ai-reminded).
// Jerson's design wording where the board has it; the rest short and plain.
import type { MemberState, RemindKind, Weekly } from './teamService'

export const COPY = {
  tabTeam: 'Equipo',
  tabUsage: 'Uso',
  noName: 'Sin nombre',
  loadError: 'No pudimos cargar tu equipo. Inténtalo de nuevo.',
  changeFailed: 'No se pudo guardar. Inténtalo de nuevo.',
  remindFailed: 'No se pudo enviar el correo. Inténtalo de nuevo.',
  retry: 'Reintentar',
  // Stats
  conversations: 'Conversaciones',
  visitsWeek: 'Visitas esta semana',
  waiting: 'Esperan a su asesor',
  // Table
  colAsesor: 'Asesor',
  colAsistente: 'Asistente',
  colWhatsapp: 'WhatsApp',
  colCalendar: 'Calendario',
  colChats: 'Chats',
  colVisits: 'Visitas',
  colWaiting: 'Esperan',
  colOn: 'Encendida',
  you: '(tú)',
  see: 'Ver',
  remindSetup: 'Recordarle',
  remindDisconnected: 'Avisarle',
  sentToday: 'Correo enviado hoy',
  pauseAll: 'Pausar todas',
  resumeAll: 'Reanudar todas',
  priv: 'Las conversaciones las ve solo cada asesor.',
  // Pause all
  pauseTitle: '¿Pausar todas las asistentes?',
  pauseBody: 'Los mensajes siguen llegando al WhatsApp de cada asesor, pero nadie recibe respuesta automática. Las visitas agendadas se mantienen y avisamos a todos.',
  pausedTitle: 'Las asistentes están en pausa',
  pausedLine: 'Cada asesor responde desde su WhatsApp. Reanuda cuando quieras.',
  pausedToast: 'Pausamos todas las asistentes.',
  resumedToast: 'Las asistentes vuelven a responder.',
  allPaused: 'Todas las asistentes en pausa',
  pausedSwitch: 'Están todas en pausa',
  // One off
  off: 'Apagar',
  cancel: 'Cancelar',
  offBody: (first: string) => `Sus compradores dejan de recibir respuesta automática. Los mensajes siguen llegando a su WhatsApp. Le avisamos a ${first}.`,
  offTitle: (first: string) => `¿Apagar la asistente de ${first}?`,
  offToast: (first: string) => `Apagamos la asistente de ${first}.`,
  onToast: (first: string) => `La asistente de ${first} vuelve a responder.`,
  // WhatsApp off
  waOffTitle: (first: string) => `El WhatsApp de ${first} se desconectó`,
  waOffLine: (first: string) => `Su asistente no responde hasta que ${first} lo vuelva a conectar desde su cuenta.`,
  waOffAction: 'Avisarle por correo',
  // Agent page
  back: 'Asistente',
  agentTitle: (name: string) => `Asistente de ${name}`,
  convWeek: 'Conversaciones esta semana',
  thisWeek: 'Esta semana',
  waitingFor: (first: string) => `Esperan a ${first}`,
  handedTo: (first: string) => `Pasaron a ${first}`,
  changed: 'Visitas canceladas o movidas',
  connections: 'Conexiones',
  whatsapp: 'WhatsApp Business',
  calendar: 'Google Calendar',
  hours: 'Horario de visitas',
  noHours: 'Sin horario todavía',
  notFound: 'Esta persona ya no está en tu equipo.',
  // Usage
  usageSub: (name: string, month: string) => (name ? `${name} · ${month}` : month),
  attended: 'Conversaciones atendidas',
  booked: 'Visitas que agendaron',
  handedOff: 'Chats que pasaron a un asesor',
  colConversations: 'Conversaciones',
  colBooked: 'Visitas',
  colHanded: 'Pasaron al asesor',
  colMessages: 'Mensajes',
  perDay: 'Visitas que agendaron, últimos 7 días',
  perDayNote: 'Todo el equipo, por día.',
  truncated: 'Hay más actividad de la que mostramos aquí.',
  emptyTeam: 'Todavía no hay asesores en tu equipo.',
  // ASI-19 (J52 w-ai-lapsed): la asistente ended after 14 days without payment; nothing is lost.
  endedTitle: 'La asistente terminó',
  endedLine: 'No pudimos cobrar la asistente en 14 días. Tus propiedades siguen publicadas y los mensajes llegan al WhatsApp de cada asesor.',
  endedRenew: 'Renovar la asistente',
  keepConversations: 'Conversaciones',
  keepConversationsLine: 'Cada asesor sigue viendo las suyas',
  keepVisits: 'Visitas agendadas',
  keepVisitsLine: 'Siguen en cada calendario',
  keepReports: 'Reportes',
  keepReportsLine: 'Los anteriores se pueden descargar',
} as const

/** The badge on a row: the word and its dot. */
export function stateLabel(s: MemberState): { text: string; tone: 'on' | 'neutral' | 'alert' | 'none' } {
  switch (s) {
    case 'on': return { text: 'Activa', tone: 'on' }
    case 'drafts': return { text: 'Borradores', tone: 'on' }
    case 'off': return { text: 'Apagada', tone: 'neutral' }
    case 'team_paused':
    case 'plan_ended':
    case 'paused': return { text: 'En pausa', tone: 'neutral' }
    case 'capped': return { text: 'Llegó a 950', tone: 'neutral' }
    case 'whatsapp_off': return { text: 'Desconectada', tone: 'alert' }
    case 'not_set_up': return { text: 'Sin configurar', tone: 'none' }
    default: return { text: 'Sin asistente', tone: 'none' }
  }
}

export const firstName = (name: string): string => name.trim().split(/\s+/)[0] || name

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
const MONTHS_LONG = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
const WEEKDAY = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb']
const parts = (key: string) => {
  const [y, m, d] = key.split('-').map(Number) as [number, number, number]
  return { y, m, d, weekday: new Date(Date.UTC(y, m - 1, d)).getUTCDay() }
}

/** «Sol del Norte · esta semana, 14 – 20 dic». */
export function weekSub(name: string, from: string, to: string): string {
  const a = parts(from)
  const b = parts(to)
  const range = a.m === b.m ? `${a.d} – ${b.d} ${MONTHS[b.m - 1]}` : `${a.d} ${MONTHS[a.m - 1]} – ${b.d} ${MONTHS[b.m - 1]}`
  return name ? `${name} · esta semana, ${range}` : `Esta semana, ${range}`
}

/** «diciembre». */
export const monthName = (from: string): string => MONTHS_LONG[parts(from).m - 1] ?? ''

/** The chart's labels: «mié 9», then the weekday only, the last «mar 15». */
export function dayLabels(dates: string[]): string[] {
  return dates.map((k, i) => {
    const p = parts(k)
    return i === 0 || i === dates.length - 1 ? `${WEEKDAY[p.weekday]} ${p.d}` : WEEKDAY[p.weekday]!
  })
}

const DAY_NAMES = { mon: 'Lunes', tue: 'Martes', wed: 'Miércoles', thu: 'Jueves', fri: 'Viernes', sat: 'Sábado', sun: 'Domingo' } as const
const ORDER = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const
const hm = (s: string) => (s.startsWith('0') ? s.slice(1) : s)

/** «Lunes a viernes · 16:00 – 19:00», «Sábado · 9:00 – 13:00»: consecutive days with the same hours together. */
export function hoursRows(w: Weekly | null): { days: string; hours: string }[] {
  if (!w) return []
  const key = (d: typeof ORDER[number]) => w[d].map((r) => `${hm(r.from)} – ${hm(r.to)}`).join(', ')
  const rows: { days: string; hours: string }[] = []
  let i = 0
  while (i < ORDER.length) {
    const k = key(ORDER[i]!)
    let j = i
    while (j + 1 < ORDER.length && key(ORDER[j + 1]!) === k) j += 1
    if (k) {
      const first = DAY_NAMES[ORDER[i]!]
      const last = DAY_NAMES[ORDER[j]!].toLowerCase()
      rows.push({ days: i === j ? first : j === i + 1 ? `${first} y ${last}` : `${first} a ${last}`, hours: k })
    }
    i = j + 1
  }
  return rows
}

/** The toast after Recordarle / Avisarle, by what the server did. */
export function remindToast(result: string, first: string): { kind: 'done' | 'error'; message: string } {
  switch (result) {
    case 'queued':
    case 'duplicate': return { kind: 'done', message: `Le enviamos un correo a ${first}.` }
    case 'not_needed': return { kind: 'done', message: `${first} ya no necesita el correo.` }
    case 'no_address': return { kind: 'error', message: `${first} no tiene un correo confirmado en Oqupa.` }
    case 'off': return { kind: 'error', message: 'Los correos de la asistente no están disponibles todavía.' }
    default: return { kind: 'error', message: COPY.remindFailed }
  }
}

export const remindLabel = (k: RemindKind): string => (k === 'setup' ? COPY.remindSetup : COPY.remindDisconnected)

/** «4 de 5 asesores con asistente», «3 de 5 asistentes respondiendo». */
export function titleLine(totals: { members: number; withAsistente: number }, answering: number, anyWaOff: boolean, paused: boolean): string {
  if (paused) return COPY.allPaused
  if (anyWaOff) return `${answering} de ${totals.withAsistente} ${totals.withAsistente === 1 ? 'asistente respondiendo' : 'asistentes respondiendo'}`
  return `${totals.withAsistente} de ${totals.members} ${totals.members === 1 ? 'asesor' : 'asesores'} con asistente`
}

/** «4 asistentes activas» under the pause question. */
export const activeLine = (n: number): string => `${n} ${n === 1 ? 'asistente activa' : 'asistentes activas'}`

/** «12 conversaciones esta semana» under the off question. */
export const convLine = (n: number): string => `${n} ${n === 1 ? 'conversación' : 'conversaciones'} esta semana`

/** «n las agendaron las asistentes» under Visitas esta semana. */
export const bookedLine = (n: number): string => (n === 1 ? '1 la agendó una asistente' : `${n} las agendaron las asistentes`)
