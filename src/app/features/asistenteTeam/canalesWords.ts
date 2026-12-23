// IA-12 — the words of Canales for the administradora (boards w-ch-home,
// w-ch-wa, w-ch-routing, w-ch-hours, w-ch-usage, w-ch-fail, w-ch-pause,
// w-ch-disconnect, b-ch-resp). The board's wording where it is true of what is
// built; where the board shows a company-wide connection («Conectado por
// Carla», «Desconectar WhatsApp» for everyone), the words say what is true:
// each asesor connects his own number (06 §23).
import { CURRENCY_SYMBOLS, PROPERTY_TYPE_LABELS, type PropertyType } from '@/types/enums'
import type { ChannelListing, ChannelMember, Channels, FailureKind } from './canalesService'
import { firstName } from './teamWords'

export const CANALES_PATH = '/app/asistente/canales'
export const CANALES = {
  home: CANALES_PATH,
  whatsapp: `${CANALES_PATH}/whatsapp`,
  chats: `${CANALES_PATH}/chats`,
  hours: `${CANALES_PATH}/horario`,
  usage: `${CANALES_PATH}/uso`,
} as const

export const CH = {
  tab: 'Canales',
  wa: 'WhatsApp Business',
  waLine: 'Responde a tus compradores desde el número de cada asesor, a cualquier hora.',
  waPausedLine: 'La asistente no responde por WhatsApp. Los mensajes siguen llegando al WhatsApp de cada asesor.',
  waNoneLine: 'Cada asesor conecta su propio WhatsApp Business desde su cuenta.',
  manage: 'Administrar',
  soon: 'Próximamente',
  igLine: 'Responde los mensajes directos de tu cuenta profesional.',
  fbLine: 'Responde los mensajes de la Página de tu inmobiliaria.',
  seeHow: 'Mira cómo será',
  oneRule: 'Un solo responsable por chat',
  oneRuleLine: 'Si un asesor responde desde su WhatsApp, la asistente se queda en silencio en ese chat.',
  // Badges
  on: 'Activo',
  paused: 'En pausa',
  connecting: 'Conectando…',
  notConnected: 'Sin conectar',
  // WhatsApp Business
  back: 'Canales',
  pause: 'Pausar canal',
  resume: 'Reanudar canal',
  colAsesor: 'Asesor',
  colWhatsapp: 'WhatsApp',
  colAsistente: 'Asistente',
  colMessages: 'Mensajes · tope 950',
  colFailures: 'Fallas',
  routing: 'A quién le llega cada chat',
  hours: 'Horario y traspaso',
  usage: 'Uso y fallas',
  linksTitle: 'Del canal',
  ownTitle: 'Tu WhatsApp',
  disconnectMine: 'Desconectar mi WhatsApp',
  eachOwn: 'Cada asesor conecta y desconecta su propio WhatsApp Business.',
  stopOne: 'Para que la asistente de un asesor deje de responder, apágala en',
  stopOneLink: 'Equipo',
  byHim: 'Lo desconectó desde su cuenta',
  byMeta: 'Meta pide autorizarlo de nuevo',
  // Review r1 #4: when we did not see him do it, no blame — just what is needed.
  reconnect: 'Hay que conectarlo de nuevo',
  connecting2: 'Conectando',
  disconnected: 'Desconectado',
  // IA-14: health — who must link WhatsApp again, who has gone quiet (Meta unlinks an app unused ~14 days).
  seeAsesores: 'Ver asesores',
  relinkTitle: 'Para conectarlo de nuevo',
  // UI r1 #1: what the asesor does, in one voice (the admin cannot do it for him).
  relinkSteps: [
    'En su celular, el asesor abre WhatsApp Business y lo actualiza si se lo pide.',
    'En la app de Oqupa entra a Ajustes de su asistente › Canales y toca AUTORIZAR DE NUEVO (o CONECTAR DE NUEVO).',
    'Elige su mismo número y lo confirma en WhatsApp Business.',
  ],
  relinkWeb: 'También puede hacerlo desde oqupa.com/app/whatsapp.',
  keepTitle: 'Para que siga conectado',
  idleHelp: 'Pídele al asesor que use WhatsApp Business en su celular. Si pasan unos 14 días sin usarlo, WhatsApp lo desconecta y la asistente deja de responder.',
  remindBefore: 'Puedes avisarle por correo desde',
  remindBeforeMany: 'Puedes avisar a cada uno por correo desde',
  // Pause
  pauseTitle: '¿Pausar WhatsApp Business?',
  pauseBody: 'La asistente deja de responder por WhatsApp a los compradores de todo el equipo. Los mensajes siguen llegando al WhatsApp de cada asesor.',
  pauseNote: 'Es la misma pausa que «Pausar todas» en Equipo.',
  pausedToast: 'Pausamos WhatsApp Business para el equipo.',
  resumedToast: 'La asistente vuelve a responder por WhatsApp.',
  pausedBanner: 'WhatsApp Business está en pausa',
  pausedBannerLine: 'Cada asesor responde desde su WhatsApp. Reanuda cuando quieras.',
  // Disconnect (her own)
  disconnectTitle: '¿Desconectar tu WhatsApp?',
  disconnectBody: 'Tu asistente deja de responder a tus compradores y no vuelve hasta que lo conectes de nuevo con Meta. Tus conversaciones siguen guardadas.',
  disconnect: 'Desconectar',
  disconnectedToast: 'Desconectaste tu WhatsApp Business.',
  disconnectFailed: 'No se pudo desconectar. Inténtalo de nuevo.',
  cancel: 'Cancelar',
  // Routing
  colListing: 'Propiedad',
  colAttends: 'Atiende',
  colAnswers: 'Responde la asistente',
  noAsesor: 'Sin asesor',
  gone: 'Ya no está en tu equipo',
  yes: 'Sí',
  no: 'No',
  routingNote: 'Cada chat le llega al asesor de la propiedad, a su WhatsApp.',
  routingNone: 'Una propiedad «Sin asesor» no recibe contactos nuevos y la asistente no responde por ella.',
  noListings: 'Tu inmobiliaria todavía no tiene propiedades publicadas.',
  listingsTruncated: 'Mostramos las primeras 200 propiedades.',
  // Hours
  answersAnytime: 'Responde a los compradores',
  answersAnytimeLine: 'A cualquier hora, también de noche.',
  noticesTitle: 'Avisos a cada asesor',
  noticesSub: 'Los elige cada uno',
  noticesAnytime: 'Le avisamos a cualquier hora',
  handTitle: 'Pasa al asesor cuando',
  handCases: [
    'El comprador pide hablar con una persona',
    'Pregunta algo que no dice la publicación',
    'Quiere negociar el precio',
    'Tiene una queja',
  ],
  handAfter: 'Después, la asistente no responde en ese chat hasta que el asesor le diga «Sí, que siga».',
  noOneWithAsistente: 'Nadie del equipo tiene asistente todavía.',
  // Usage and failures
  msgsMonth: 'Mensajes por WhatsApp este mes',
  failsMonth: 'Fallas este mes',
  colAsistenteMsgs: 'Mensajes de la asistente',
  capNote: 'El tope de 950 es de cada asesor: al llegar, solo su asistente se pausa hasta el 1 del mes siguiente. Sus compradores le siguen escribiendo.',
  windowNote: 'La asistente nunca envía mensajes fuera de las 24 horas de la conversación. Cuando hace falta, el asesor escribe desde su WhatsApp.',
  failsTitle: 'Fallas de este mes',
  noFails: 'Ninguna falla este mes.',
  failsUnread: (first: string) => `No pudimos leer las fallas de ${first}.`,
  failsPrivate: 'Las fallas no muestran el contenido de las conversaciones.',
  failsMore: 'Mostramos las 50 más recientes.',
} as const

/** The channel's badge on Canales: paused for the team, else Activo while anyone is connected. */
export function channelBadge(c: Channels): { text: string; tone: 'on' | 'neutral' } {
  if (c.paused) return { text: CH.paused, tone: 'neutral' }
  if (c.members.some((m) => m.whatsapp.state === 'connected')) return { text: CH.on, tone: 'on' }
  if (c.members.some((m) => m.whatsapp.state === 'pending')) return { text: CH.connecting, tone: 'neutral' }
  // IA-14 (b-ch-card «Disconnected»): neutral, never red.
  if (c.members.some((m) => m.whatsapp.state === 'disconnected')) return { text: CH.disconnected, tone: 'neutral' }
  return { text: CH.notConnected, tone: 'neutral' }
}

/** IA-14: the members whose WhatsApp must be linked again, and those quiet 10 days or more. */
export function healthOf(c: Channels): { off: ChannelMember[]; quiet: ChannelMember[] } {
  return {
    off: c.members.filter((m) => m.whatsapp.state === 'disconnected'),
    quiet: c.members.filter((m) => m.whatsapp.state === 'connected' && m.whatsapp.idleDays !== null),
  }
}

/** IA-14: the card's health lines — one person by name (her own in her words), more counted. No cause is named. */
export function healthLines(c: Channels): string[] {
  const { off, quiet } = healthOf(c)
  const out: string[] = []
  const [oneOff] = off
  if (off.length === 1 && oneOff) {
    out.push(oneOff.you ? 'Necesitas conectar tu WhatsApp de nuevo.' : `${firstName(oneOff.name)} necesita conectar su WhatsApp de nuevo.`)
  } else if (off.length > 1) out.push(`${off.length} asesores necesitan conectar su WhatsApp de nuevo.`)
  const [oneQuiet] = quiet
  if (quiet.length === 1 && oneQuiet) {
    const d = oneQuiet.whatsapp.idleDays
    out.push(oneQuiet.you ? `Llevas ${d} días sin escribir desde WhatsApp Business.` : `${firstName(oneQuiet.name)} lleva ${d} días sin escribir desde WhatsApp Business.`)
  } else if (quiet.length > 1) out.push(`${quiet.length} asesores llevan 10 días o más sin escribir desde WhatsApp Business.`)
  return out
}

/** IA-14: under a quiet asesor's number. */
export const idleLine = (days: number): string => `${days} días sin escribir`

/** Members who hold la asistente here (the denominator of «3 de 4 asesores conectados»). */
export const withAsistente = (c: Channels): ChannelMember[] => c.members.filter((m) => m.state !== 'no_plan' && m.state !== 'plan_ended')

/** «3 de 4 asistentes conectadas»: of the asesores holding la asistente, those whose WhatsApp is connected. */
export function connectedLine(c: Channels): string {
  const all = withAsistente(c)
  const on = all.filter((m) => m.whatsapp.state === 'connected').length
  // UI r2: counts asistentes, not people — the table below also lists asesores without one.
  return `${on} de ${all.length} ${all.length === 1 ? 'asistente conectada' : 'asistentes conectadas'}`
}

const thousands = (n: number): string => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',')

/** «1,980 mensajes este mes». */
export function messagesTotal(c: Channels): number {
  return c.members.reduce((n, m) => n + (m.messages ? m.messages.count : 0), 0)
}
export const messagesLine = (n: number): string => `${thousands(n)} ${n === 1 ? 'mensaje' : 'mensajes'} este mes`
export const failuresLine = (n: number): string => `${n} ${n === 1 ? 'falla' : 'fallas'} este mes`
export const fmt = thousands

/** The month's failures, counted: null when any asesor's could not be read (never a false total). */
export function failuresTotal(c: Channels): number | null {
  let n = 0
  for (const m of withAsistente(c)) {
    if (m.failures === null) return null
    n += m.failures
  }
  return n
}

/** «S/. 340,000», «S/. 1,800 al mes». */
export function priceLine(l: ChannelListing): string {
  if (!l.price) return 'Sin precio'
  return `${CURRENCY_SYMBOLS[l.price.currency]} ${thousands(l.price.amount)}${l.operationType === 'rent' ? ' al mes' : ''}`
}

/** «Casa · Castilla». */
export function listingLine(l: ChannelListing): string {
  const type = l.propertyType && l.propertyType in PROPERTY_TYPE_LABELS ? PROPERTY_TYPE_LABELS[l.propertyType as PropertyType] : 'Propiedad'
  return l.place ? `${type} · ${l.place}` : type
}

const hm = (s: string) => (s.startsWith('0') ? s.slice(1) : s)
/** «No le avisamos de 22:00 a 7:00». */
export const quietLine = (q: { start: string; end: string } | null): string =>
  // UI r2: a time range never breaks across lines.
  (q ? `No le avisamos de ${hm(q.start)}\u00a0a\u00a0${hm(q.end)}` : CH.noticesAnytime)

/** One failure in plain words; never the buyer, never the chat. */
export function failureLine(kind: FailureKind, name: string): string {
  const first = firstName(name)
  return kind === 'unanswered'
    ? `Un comprador escribió y pasaron más de 24 horas antes de que la asistente pudiera responderle. Le avisamos a ${first} para que le escriba él.`
    : `No se pudo enviar a un comprador: pasaron más de 24 horas desde su último mensaje. Le avisamos a ${first} para que le escriba él.`
}

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
const LIMA_MS = 5 * 3600 * 1000
/** «hoy 9:14», «8 dic 16:05» in Lima time. */
export function whenLine(at: Date, now: Date = new Date()): string {
  const l = new Date(at.getTime() - LIMA_MS)
  const n = new Date(now.getTime() - LIMA_MS)
  const time = `${l.getUTCHours()}:${String(l.getUTCMinutes()).padStart(2, '0')}`
  const same = l.getUTCFullYear() === n.getUTCFullYear() && l.getUTCMonth() === n.getUTCMonth() && l.getUTCDate() === n.getUTCDate()
  return same ? `hoy ${time}` : `${l.getUTCDate()} ${MONTHS[l.getUTCMonth()]} ${time}`
}
