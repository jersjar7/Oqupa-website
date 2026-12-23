// ASI-13 — Conversaciones on oqupa.com (boards w-ai-inbox, w-ai-escalated,
// w-ai-takeover, w-ai-takeover-24h, b-ai-inboxrow, b-ai-takeover): the rules
// and the words. A port of the app's ASI-07 (asistente_conversations.dart,
// spec 06 §16.11), so the website reads and decides exactly like the app.
//
// Chats happen only in WhatsApp (DEC-5): Oqupa shows a read-only copy and
// opens his WhatsApp at the chat. Nothing here can write to a buyer. Pure:
// the service hands in plain objects, times already as epoch ms. Lima wall
// time (UTC−5, no DST).

export type ConvFilter = 'all' | 'needs' | 'mine'

/** Who answers one chat, as he reads it (board b-chm-resp). */
export type ConvState =
  | 'simulated' // a test chat of the staging simulator: answered there
  | 'blocked' // he blocked the number: she ignores it
  | 'needsYou' // she handed it to him («Quiere hablar contigo»)
  | 'wroteAgain' // the buyer wrote again while he held it
  | 'leftForYou' // past 24 h, her reply was left for him (ENVIAR POR WHATSAPP)
  | 'mine' // he answers it
  | 'herPaused' // hers, but she is paused (his pause or the month's 950)
  | 'windowClosed' // hers, past the 24 hours
  | 'hers' // she answers it

export type Doc = Record<string, unknown>

const LIMA_MS = 5 * 3_600_000
const DAY_MS = 86_400_000
const WINDOW_MS = 24 * 3_600_000
const WEEKDAYS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb']
const SHORT_MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']

/** Epoch ms from a number, a Date, an ISO string or a Firestore Timestamp; else null. */
export function toMs(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null
  if (v instanceof Date) return Number.isFinite(v.getTime()) ? v.getTime() : null
  if (typeof v === 'string') { const n = Date.parse(v); return Number.isFinite(n) ? n : null }
  if (v && typeof v === 'object' && typeof (v as { toMillis?: unknown }).toMillis === 'function') {
    const n = (v as { toMillis: () => number }).toMillis()
    return Number.isFinite(n) ? n : null
  }
  return null
}

const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null)
const obj = (v: unknown): Doc | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Doc) : null)
const int = (v: unknown): number | null => (typeof v === 'number' && Number.isInteger(v) ? v : null)

// --- The 24 hours (spec 06 §4.1) -----------------------------------------------

/** The earlier of when the buyer wrote and when it arrived. */
export function lastWrote(c: Doc): number | null {
  const wrote = toMs(c.lastBuyerWroteAt)
  const arrived = toMs(c.lastBuyerMessageAt)
  if (wrote == null) return arrived
  if (arrived == null) return wrote
  return Math.min(wrote, arrived)
}

export function windowOpen(c: Doc, nowMs: number): boolean {
  const last = lastWrote(c)
  return last != null && nowMs - last < WINDOW_MS
}

// --- The chat document ------------------------------------------------------------

export function chatName(c: Doc): string {
  const raw = obj(c.buyer)?.profileName
  const n = typeof raw === 'string' ? raw.trim().replace(/\s+/g, ' ') : ''
  if (!n) return COPY.unnamedBuyer
  return n.length > 40 ? n.slice(0, 40) : n
}

export const isSimulated = (c: Doc) => c.simulated === true
export const isBlocked = (c: Doc) => obj(c.blocked) != null

/** The buyer's digits, for wa.me; null for a simulated chat or no number. */
export function digits(c: Doc): string | null {
  if (isSimulated(c)) return null
  const buyer = obj(c.buyer)
  if (!buyer) return null
  const d = String(buyer.phone ?? buyer.waId ?? '').replace(/\D/g, '')
  return /^\d{8,15}$/.test(d) ? d : null
}

/** His WhatsApp at this buyer's chat. */
export function whatsappUrl(c: Doc): string | null {
  const d = digits(c)
  return d ? `https://wa.me/${d}` : null
}

/** «+51 945 *** 218»: enough to know who, never the whole number on screen. */
export function maskedPhone(c: Doc): string | null {
  const d = digits(c)
  if (!d) return null
  if (d.startsWith('51') && d.length === 11) return `+51 ${d.slice(2, 5)} *** ${d.slice(8)}`
  return `+${d.slice(0, d.length - 6)} *** ${d.slice(d.length - 3)}`
}

/** The pending notice he has not answered (Hoy's rule, spec 06 §16.9). */
export function need(c: Doc): 'handoff' | 'handback' | null {
  const h = obj(c.handback)
  if (!h || h.answeredAt != null) return null
  const seq = int(h.seq)
  const seen = int(c.asesorSeenSeq)
  if (h.kind !== 'handoff' && seq != null && seen != null) return seen >= seq ? null : 'handback'
  const since = toMs(h.pendingSince)
  const echo = toMs(c.lastAsesorEchoAt)
  if (since != null && echo != null && echo >= since) return null
  return h.kind === 'handoff' ? 'handoff' : 'handback'
}

export const handbackId = (c: Doc): string | null => str(obj(c.handback)?.id)

export interface StateOptions {
  now: number
  /** She answers nobody now (his pause, the month's 950). */
  herStopped?: boolean
  /** A reply of hers waits for him past the 24 hours. */
  leftNotice?: boolean
}

export function convState(c: Doc, { now, herStopped = false, leftNotice = false }: StateOptions): ConvState {
  if (isSimulated(c)) return 'simulated'
  if (isBlocked(c)) return 'blocked'
  const n = need(c)
  if (n === 'handoff') return 'needsYou'
  if (n === 'handback') return 'wroteAgain'
  if (leftNotice) return 'leftForYou'
  if (c.responder !== 'asistente') return 'mine'
  if (herStopped) return 'herPaused'
  if (!windowOpen(c, now)) return 'windowClosed'
  return 'hers'
}

/** A simulated chat reads as a real one in the list, so he sees her working in the simulator too. */
export function listState(c: Doc, opts: StateOptions): ConvState {
  if (!isSimulated(c)) return convState(c, { now: opts.now, herStopped: opts.herStopped })
  const real = { ...c }
  delete real.simulated
  const s = convState(real, { now: opts.now, herStopped: opts.herStopped })
  return s === 'windowClosed' ? 'hers' : s
}

// --- The list ---------------------------------------------------------------------

export interface ConvRow {
  id: string
  name: string
  at: number
  state: ConvState
  /** The last message's words, once read. */
  preview?: string | null
  /** IA-36: his own AI left a draft here (the chat's `aiDraft` pointer): its provider. */
  aiDraft?: string | null
}

// --- IA-36: the draft his own AI left ---------------------------------------------------
/** The provider's name as he knows it; anything else reads «Tu IA». */
export function aiProviderName(p: unknown): string {
  return p === 'chatgpt' ? 'ChatGPT' : p === 'claude' ? 'Claude' : 'Tu IA'
}
/** The permission he gave it, in a word. */
export const aiModeWord = (mode: unknown): string => (mode === 'execute' || mode === 'ejecutar' ? 'Ejecutar' : 'Preparar')
/** The chat's `aiDraft` pointer: {id, provider, at}; its provider, or null when none. */
export function aiDraftPointer(c: Doc): { provider: string } | null {
  const d = obj(c.aiDraft)
  return d && str(d.id) ? { provider: str(d.provider) ?? '' } : null
}
export const aiDraftChip = (provider: string) => `Borrador de ${aiProviderName(provider)}`

export const needsHim = (s: ConvState) => s === 'needsYou' || s === 'wroteAgain' || s === 'leftForYou'
/** «Respondes tú»: every chat he answers now. */
export const isHis = (s: ConvState) => s === 'mine' || s === 'herPaused' || s === 'windowClosed'

export function buildList(docs: [string, Doc][], opts: { now: number; herStopped?: boolean }): ConvRow[] {
  const rows: ConvRow[] = []
  for (const [id, c] of docs) {
    const at = toMs(c.lastMessageAt ?? c.createdAt)
    if (at == null) continue
    const ai = isSimulated(c) ? null : aiDraftPointer(c)
    rows.push({ id, name: chatName(c), at, state: listState(c, opts), ...(ai ? { aiDraft: ai.provider } : {}) })
  }
  return rows.sort((a, b) => b.at - a.at)
}

export function filterRows(rows: ConvRow[], f: ConvFilter): ConvRow[] {
  if (f === 'needs') return rows.filter((r) => needsHim(r.state))
  if (f === 'mine') return rows.filter((r) => isHis(r.state))
  return rows
}

export const filterLabel = (f: ConvFilter, n: number) =>
  f === 'all' ? 'Todas' : f === 'needs' ? `Te necesitan ${n}` : `Respondes tú ${n}`

/** The row's line (board b-chm-resp; Hoy's words). */
export function rowLine(s: ConvState, drafts = false): string {
  switch (s) {
    case 'needsYou': return 'Quiere hablar contigo'
    case 'wroteAgain': return 'Te escribió de nuevo'
    case 'leftForYou': return 'Respóndele tú'
    case 'hers': return drafts ? 'Te prepara la respuesta' : 'Atiende tu asistente'
    case 'blocked': return 'Número bloqueado'
    case 'simulated': return 'Atiende tu asistente'
    default: return 'Respondes tú'
  }
}

export const EMPTY: Record<ConvFilter, { title: string; line: string }> = {
  all: { title: 'Nadie te escribió todavía', line: 'Cuando alguien te escriba por WhatsApp, lo verás aquí.' },
  needs: { title: 'Nadie te necesita ahora', line: 'Cuando alguien quiera hablar contigo, aparece aquí.' },
  mine: { title: 'No respondes ningún chat', line: 'Cuando le escribas tú a alguien desde tu WhatsApp, aparece aquí.' },
}

// --- The copy of the chat -----------------------------------------------------------

export type ConvAuthor = 'buyer' | 'asistente' | 'asesor'

export interface ConvMessage {
  id: string
  author: ConvAuthor
  text: string
  type: string
  at: number | null
  /** From his WhatsApp's history (before he connected). */
  history: boolean
  /** A line for the list. */
  preview: string
}

/** Her messages that reached (or are reaching) the buyer; nothing else of hers is shown. */
const SHOWN_SEND_STATES = new Set(['sent', 'sending'])

export function parseMessage(id: string, m: Doc): ConvMessage | null {
  const author: ConvAuthor | null = m.author === 'buyer' ? 'buyer' : m.author === 'asistente' ? 'asistente' : m.author === 'asesor_echo' ? 'asesor' : null
  if (!author) return null
  if (author === 'asistente' && !SHOWN_SEND_STATES.has(String(m.sendState))) return null
  const type = str(m.type) ?? 'text'
  const text = str(m.transcript) ?? str(m.text) ?? ''
  if (!text && type === 'text') return null
  return { id, author, text, type, at: toMs(m.at ?? m.waTimestamp), history: m.history === true, preview: text || mediaLabel(type) }
}

/** Oldest first, as a chat reads. */
export function messageList(docs: [string, Doc][]): ConvMessage[] {
  const out = docs.map(([id, m]) => parseMessage(id, m)).filter((m): m is ConvMessage => m != null)
  return out.sort((a, b) => {
    if (a.at == null || b.at == null) return 0
    return a.at !== b.at ? a.at - b.at : a.id < b.id ? -1 : a.id > b.id ? 1 : 0
  })
}

/** Where his message silenced her: before his first WhatsApp message after any of hers (board ai-convo-mine). */
export function quietPillBefore(list: ConvMessage[]): Set<string> {
  const out = new Set<string>()
  let herSince = false
  for (const m of list) {
    if (m.author === 'asesor' && herSince) out.add(m.id)
    if (m.author === 'asistente') herSince = true
    if (m.author === 'asesor') herSince = false
  }
  return out
}

export function mediaLabel(type: string): string {
  switch (type) {
    case 'image': return 'Foto'
    case 'voice': case 'audio': return 'Nota de voz'
    case 'video': return 'Video'
    case 'document': return 'Documento'
    case 'sticker': return 'Sticker'
    case 'location': return 'Ubicación'
    default: return 'Mensaje'
  }
}

export interface LeftNotice { id: string; at: number; text: string }

/** Her reply's parts in order, as `asistente.replyWindow` joins them. */
function textOf(parts: unknown): string {
  const p = obj(parts)
  if (!p) return ''
  const n = (v: unknown) => (typeof v === 'number' ? v : 0)
  return Object.values(p)
    .map(obj)
    .filter((x): x is Doc => !!x && typeof x.text === 'string' && x.text !== '')
    .sort((a, b) => n(a.turnSeq) - n(b.turnSeq) || n(a.pos) - n(b.pos))
    .map((x) => x.text as string)
    .join('\n\n')
}

/** The newest notice left for him — or [prefer] when it is there. */
export function latestNotice(docs: [string, Doc][], prefer?: string | null): LeftNotice | null {
  let best: LeftNotice | null = null
  for (const [id, d] of docs) {
    const at = toMs(d.at)
    if (at == null || !/^w[a-z0-9_]{1,40}$/.test(id)) continue
    const n = { id, at, text: textOf(d.parts) }
    if (id === prefer) return n
    if (!best || at > best.at) best = n
  }
  return best
}

// --- Times, Lima ----------------------------------------------------------------------

const lima = (ms: number) => new Date(ms - LIMA_MS)
const dayIndex = (ms: number) => Math.floor((ms - LIMA_MS) / DAY_MS)

export const clock = (ms: number) => { const l = lima(ms); return `${l.getUTCHours()}:${String(l.getUTCMinutes()).padStart(2, '0')}` }

/** The list's time: «9:41» today, «ayer», «lun 7 dic» (the app's Hoy). */
export function whenLabel(ms: number, nowMs: number): string {
  const days = dayIndex(nowMs) - dayIndex(ms)
  if (days <= 0) return clock(ms)
  if (days === 1) return 'ayer'
  const l = lima(ms)
  return `${WEEKDAYS[l.getUTCDay()]} ${l.getUTCDate()} ${SHORT_MONTHS[l.getUTCMonth()]}`
}

/** The header's «hoy 9:20» · «ayer» · «lun 7 dic». */
export function wroteLabel(ms: number, nowMs: number): string {
  const w = whenLabel(ms, nowMs)
  return /^\d{1,2}:\d{2}$/.test(w) ? `hoy ${w}` : w
}

// --- Words (tú to the asesor; the app's ConversationsCopy) ------------------------

export const COPY = {
  aiDraftTitle: (provider: string) => `${aiProviderName(provider)} preparó un borrador`,
  aiDraftWarn: (provider: string) => `Debes revisarlo. ${aiProviderName(provider)} no sabe si lo aceptan.`,
  aiDraftDiscard: 'Descartar',
  aiDraftUse: 'Usar borrador',
  aiDraftDiscarded: 'Borrador descartado',
  aiDraftGone: 'Ese borrador ya no está.',
  aiPermitTitle: (mode: string) => `Mensajes y visitas · ${aiModeWord(mode)}`,
  aiPermitLine: (provider: string) => `Permiso que le diste a ${aiProviderName(provider)}`,
  aiSoloTitle: 'Responder solo',
  aiSoloLine: 'No disponible. En tus chats responden solo tú o tu asistente',
  title: 'Conversaciones',
  tab: 'Conversaciones',
  listLabel: 'Tus conversaciones',
  filtersLabel: 'Filtrar conversaciones',
  unnamedBuyer: 'Comprador',
  seeAll: 'Ver todas',
  back: 'Conversaciones',
  loadFailed: 'No pudimos cargar tus conversaciones.',
  chatLoadFailed: 'No pudimos cargar esta conversación.',
  retry: 'Reintentar',
  offline: 'Sin conexión · Esto es lo último que vimos.',

  her: 'Tu asistente',
  you: 'Tú',
  fromYourWhatsapp: 'Desde tu WhatsApp',
  fromHistory: 'De tu historial de WhatsApp',
  youWroteShe: 'Escribiste tú · tu asistente se calla',

  // The bar (board b-ai-takeover). No reply box (DEC-5).
  openWhatsapp: 'Abrir en WhatsApp',
  sendByWhatsapp: 'Enviar por WhatsApp',
  yesContinue: 'Sí, que siga',
  iReply: 'Respondo yo',
  hersTitle: 'Atiende tu asistente',
  hersLine: 'Si escribes tú en WhatsApp, ella se calla aquí',
  draftsTitle: 'Te prepara la respuesta',
  draftsLine: 'La revisas en Borradores antes de que salga',
  mineTitle: 'Respondes tú',
  mineLine: 'Tu asistente no responde aquí',
  needsTitle: 'Quiere hablar contigo',
  needsLine: 'Escríbele tú desde tu WhatsApp',
  againTitle: 'Te escribió de nuevo',
  againLine: '¿Quieres que tu asistente siga?',
  leftTitle: 'Pasaron 24 horas',
  leftLine: 'Tu asistente ya no puede escribirle. Dejó lista la respuesta para tu WhatsApp.',
  closedLine: 'Tu asistente ya no puede escribirle. Escríbele tú desde tu WhatsApp.',
  unsent: 'Sin enviar',
  pausedTitle: 'Tu asistente está en pausa',
  pausedLine: 'Mientras, respondes tú desde tu WhatsApp',
  blockedTitle: 'Número bloqueado',
  blockedLine: 'Tu asistente no le responde',
  simulatedTitle: 'Chat de prueba del simulador',
  simulatedLine: 'Respóndelo en el simulador',

  resumed: 'Sigue tu asistente',
  resumedLine: 'Retoma desde el último mensaje',
  undo: 'Deshacer',
  failed: 'No se pudo. Inténtalo de nuevo.',
  stale: 'Ese aviso ya se respondió. Esto es lo de ahora.',
  windowClosedResumed: 'Tu asistente sigue. Responderá cuando te vuelvan a escribir.',

  // The ⋯ menu (board ai-convo-more).
  more: 'Más opciones',
  openWhatsappDetail: 'Si le escribes, tu asistente se calla aquí',
  seeVisit: 'Ver su visita',
  block: 'Bloquear número',
  blockDetail: 'Tu asistente deja de responderle',
  unblock: 'Desbloquear número',
  unblockDetail: 'Tu asistente vuelve a responderle',
  blocked: 'Número bloqueado',
  unblocked: 'Número desbloqueado',

  // «Reportar esta respuesta» (Play AI-content policy, Apple 1.2).
  report: 'Reportar esta respuesta',
  reportTitle: '¿Qué pasa con esta respuesta?',
  reportLine: 'Lo revisa el equipo de Oqupa. La otra persona no se entera.',
  reportWrong: 'Información incorrecta',
  reportOffensive: 'Ofensiva o inapropiada',
  reportOther: 'Otro motivo',
  reported: 'Gracias. El equipo de Oqupa la revisará.',
  cancel: 'Cancelar',
}

export const REPORT_REASONS: { value: 'wrong' | 'offensive' | 'other'; label: string }[] = [
  { value: 'wrong', label: COPY.reportWrong },
  { value: 'offensive', label: COPY.reportOffensive },
  { value: 'other', label: COPY.reportOther },
]
