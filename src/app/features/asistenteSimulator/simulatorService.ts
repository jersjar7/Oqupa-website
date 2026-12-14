// AS-01 — the buyer simulator's website half (platform spec 06 §11.9). The
// `asistenteSimulator` callable (oqupa/functions/lib/asistente/simulator.js)
// runs la asistente's real runtime; this file only speaks to it.
//
//   start {listingId, buyerName?} → {convId, asesorFirstName}
//   send  {convId, messageId, text} → {status, seq}
//   read  {convId} → the chat as la asistente answered it, and what she remembers
//
// AS-02 (06 §12.7): list (come back as the same buyer), nextDay (close the
// session now, as after a night), answer (her question, as the asesor).
//
// AS-07: sendVoice (the buyer's voice note) and transcribe (the asesor's own
// note, back as text for his answer). Audio goes as base64; the server
// measures it again and refuses notes over 2 minutes.
// AS-04 (06 §5): setTestCounter (the teammate's own test counter, 0–950),
// echo (write as the asesor from his own WhatsApp), and read's `usage`.
//
// AS-08 (06 §3): who answers — handback (SÍ, QUE SIGA / RESPONDO YO, from the
// notice or the chat's bar), asesorChat (the asesor's chat with her: "sigue tú
// con Rosa", read back, then SÍ), and read's `responderChangedBy`, `handback`
// and `asesorChat`.
//
// Errors come back as our own Spanish lines, never the server's text.
import { getFunctions, httpsCallable } from 'firebase/functions'
import { newIdempotencyKey } from '@/app/features/activity/services/undoService'
import { COPY as VOICE_COPY } from './VoiceNoteButton'

export const SIMULATOR_SWITCH = 'asistenteSimulator'
export const TEXT_MAX = 1000
/** The server's limit (lib/asistente/transcribe.js VOICE.MAX_BYTES). */
export const VOICE_MAX_BYTES = 2_000_000
export const CAP = 950

export type Failure = { ok: false; message: string }

export interface SimMessage {
  id: string
  author: 'buyer' | 'asistente' | 'asesor'
  type: 'text' | 'image' | 'voice'
  text: string
  /** A voice note's length, as the server measured it. */
  seconds: number | null
  photoUrls: string[]
  sendState: string
  kind: string | null
  atMs: number | null
}

export interface SimQuestion { id: string; question: string; auto: boolean; status: 'open' | 'answered'; answer: string | null }

export interface MemoryFact {
  id: string
  fact: string
  atMs: number | null
  extractedBy: 'rules' | 'summary' | 'asesor' | null
  current: boolean
  drift: string | null
  source:
    | { kind: 'buyer_message'; text: string | null; atMs: number | null }
    | { kind: 'asesor_answer'; question: string | null }
}

export interface MemorySummary {
  id: string
  bullets: string[]
  firstAtMs: number | null
  toAtMs: number | null
  messageCount: number
  source: string | null
  drift: string | null
}

export interface SimMemory { facts: MemoryFact[]; summaries: MemorySummary[] }

/** Her messages this month on the teammate's test counter (AS-04). */
export interface SimUsage { count: number; cap: number; paused: boolean; resumesOn: string }

/** The notice "Rosa te escribió de nuevo" (or the hand-off's), pending or answered (AS-08). */
export interface SimHandback {
  id: string
  kind: 'handback' | 'handoff'
  pending: boolean
  answer: string | null
  title: string | null
  body: string | null
}

/** One line of the asesor's chat with her (AS-08). */
export interface AsesorChatLine { id: string; author: 'asesor' | 'asistente'; text: string; awaiting: boolean }

export interface SimState {
  responderChangedBy: string | null
  handback: SimHandback | null
  asesorChat: AsesorChatLine[]
  usage: SimUsage | null
  messages: SimMessage[]
  questions: SimQuestion[]
  memory: SimMemory
  responder: 'asistente' | 'asesor'
  handoff: { reason: string } | null
  optedOut: boolean
  pending: boolean
  lastTurn: {
    outcome: string | null; fallback: boolean; failures: string[]; tools: string[]; costMicros: number
    usage: TurnUsage | null
    memory: { facts: number; summaries: number; verbatim: number; recorded: number } | null
  } | null
}

const MESSAGES: Record<string, string> = {
  'functions/unauthenticated': 'Inicia sesión para usar el simulador.',
  'functions/permission-denied': 'El simulador es solo para el equipo.',
  'functions/failed-precondition': 'El simulador está apagado, o esa publicación no la atiendes tú. Elige una tuya: así las visitas y avisos de la prueba te llegan solo a ti.',
  'functions/not-found': 'No encontramos esa publicación o conversación.',
  'functions/invalid-argument': 'Revisa lo que escribiste: el código de la publicación o un mensaje de hasta 1000 caracteres.',
}
export const GENERIC_ERROR = 'Algo salió mal. Vuelve a intentarlo.'

function failure(err: unknown): Failure {
  const code = err && typeof err === 'object' && 'code' in err ? String((err as { code: unknown }).code) : ''
  return { ok: false, message: MESSAGES[code] ?? GENERIC_ERROR }
}

const VOICE_MESSAGES: Record<string, string> = {
  'functions/failed-precondition': VOICE_COPY.errors.off,
  'functions/invalid-argument': VOICE_COPY.errors.unusable,
  'functions/resource-exhausted': VOICE_COPY.errors.limit,
  'functions/unavailable': VOICE_COPY.errors.vendor,
}

/** The server's reason for refusing a note (it sends {reason}); our own line for each. */
const VOICE_REASONS: Record<string, string> = {
  off: VOICE_COPY.errors.off,
  too_large: VOICE_COPY.errors.tooBig,
  too_long: VOICE_COPY.errors.tooLong,
  too_short: VOICE_COPY.errors.silent,
  empty: VOICE_COPY.errors.silent,
  unsupported: VOICE_COPY.errors.unreadable,
  format_off: VOICE_COPY.errors.m4aOff,
  daily_limit: VOICE_COPY.errors.limit,
  cost_ceiling: VOICE_COPY.errors.limit,
  conversation_limit: VOICE_COPY.errors.chatLimit,
  duplicate: VOICE_COPY.errors.inFlight,
  vendor_error: VOICE_COPY.errors.vendor,
}

function voiceFailure(err: unknown): Failure {
  const o = err && typeof err === 'object' ? err as { code?: unknown; details?: unknown } : {}
  const code = String(o.code ?? '')
  const reason = o.details && typeof o.details === 'object' ? (o.details as { reason?: unknown }).reason : undefined
  const byReason = typeof reason === 'string' && Object.prototype.hasOwnProperty.call(VOICE_REASONS, reason) ? VOICE_REASONS[reason] : undefined
  return { ok: false, message: byReason ?? VOICE_MESSAGES[code] ?? MESSAGES[code] ?? GENERIC_ERROR }
}

function callable<T>() {
  return httpsCallable<Record<string, unknown>, T>(getFunctions(undefined, 'southamerica-east1'), 'asistenteSimulator')
}

const isStr = (v: unknown): v is string => typeof v === 'string'

export async function startSimulation(listingId: string, buyerName: string): Promise<{ ok: true; convId: string; asesorFirstName: string } | Failure> {
  try {
    const { data } = await callable<{ convId?: unknown; asesorFirstName?: unknown }>()({
      action: 'start', listingId: listingId.trim(), buyerName: buyerName.trim() || undefined,
    })
    if (!isStr(data?.convId) || !isStr(data?.asesorFirstName)) return { ok: false, message: GENERIC_ERROR }
    return { ok: true, convId: data.convId, asesorFirstName: data.asesorFirstName }
  } catch (err) {
    return failure(err)
  }
}

/** A message id that makes a retried send a no-op ([A-Za-z0-9_-], 8–64). */
export function newMessageId(): string {
  return newIdempotencyKey().replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64).padEnd(8, '0')
}

export async function sendBuyerMessage(convId: string, messageId: string, text: string): Promise<{ ok: true } | Failure> {
  try {
    await callable<unknown>()({ action: 'send', convId, messageId, text })
    return { ok: true }
  } catch (err) {
    return failure(err)
  }
}

function parseState(d: unknown): SimState | null {
  if (!d || typeof d !== 'object') return null
  const o = d as Record<string, unknown>
  if (!Array.isArray(o.messages)) return null
  const messages: SimMessage[] = o.messages.filter((m): m is Record<string, unknown> => !!m && typeof m === 'object').map((m) => ({
    id: isStr(m.id) ? m.id : '',
    author: m.author === 'buyer' ? 'buyer' : m.author === 'asesor' ? 'asesor' : 'asistente',
    type: m.type === 'image' || m.type === 'voice' ? m.type : 'text',
    text: isStr(m.text) ? m.text : '',
    seconds: m.type === 'voice' && typeof m.seconds === 'number' && Number.isFinite(m.seconds) ? m.seconds : null,
    photoUrls: Array.isArray(m.photoUrls) ? m.photoUrls.filter(isStr).filter((u) => u.startsWith('https://')) : [],
    sendState: isStr(m.sendState) ? m.sendState : '',
    kind: isStr(m.kind) ? m.kind : null,
    atMs: typeof m.atMs === 'number' ? m.atMs : null,
  }))
  const questions: SimQuestion[] = Array.isArray(o.questions)
    ? o.questions.filter((q): q is Record<string, unknown> => !!q && typeof q === 'object' && isStr((q as Record<string, unknown>).question))
      .map((q) => ({
        id: isStr(q.id) ? q.id : '',
        question: q.question as string,
        auto: q.auto === true,
        status: q.status === 'answered' ? 'answered' as const : 'open' as const,
        answer: isStr(q.answer) ? q.answer : null,
      }))
    : []
  const lt = o.lastTurn && typeof o.lastTurn === 'object' ? o.lastTurn as Record<string, unknown> : null
  return {
    responderChangedBy: isStr(o.responderChangedBy) ? o.responderChangedBy : null,
    handback: parseHandback(o.handback),
    asesorChat: (Array.isArray(o.asesorChat) ? o.asesorChat : [])
      .filter((m): m is Record<string, unknown> => !!m && typeof m === 'object' && isStr((m as Record<string, unknown>).id) && isStr((m as Record<string, unknown>).text))
      .map((m) => ({ id: m.id as string, author: m.author === 'asesor' ? 'asesor' as const : 'asistente' as const, text: m.text as string, awaiting: m.awaiting === true })),
    usage: parseCounter(o.usage),
    messages,
    questions,
    memory: parseMemory(o.memory),
    responder: o.responder === 'asesor' ? 'asesor' : 'asistente',
    handoff: o.handoff && typeof o.handoff === 'object' && isStr((o.handoff as Record<string, unknown>).reason)
      ? { reason: (o.handoff as Record<string, unknown>).reason as string } : null,
    optedOut: o.optedOut === true,
    pending: o.pending === true,
    lastTurn: lt ? {
      outcome: isStr(lt.outcome) ? lt.outcome : null,
      fallback: lt.fallback === true,
      failures: Array.isArray(lt.failures) ? lt.failures.filter(isStr) : [],
      tools: Array.isArray(lt.tools) ? lt.tools.filter(isStr) : [],
      costMicros: typeof lt.costMicros === 'number' ? lt.costMicros : 0,
      usage: parseUsage(lt.usage),
      memory: parseTurnMemory(lt.memory),
    } : null,
  }
}

function parseHandback(h: unknown): SimHandback | null {
  if (!h || typeof h !== 'object') return null
  const o = h as Record<string, unknown>
  if (!isStr(o.id)) return null
  return {
    id: o.id,
    kind: o.kind === 'handoff' ? 'handoff' : 'handback',
    pending: o.pending === true,
    answer: isStr(o.answer) ? o.answer : null,
    title: isStr(o.title) ? o.title : null,
    body: isStr(o.body) ? o.body : null,
  }
}

function parseCounter(u: unknown): SimUsage | null {
  if (!u || typeof u !== 'object') return null
  const o = u as Record<string, unknown>
  if (!Number.isInteger(o.count) || !Number.isInteger(o.cap) || !isStr(o.resumesOn) || !/^\d{4}-\d{2}-01$/.test(o.resumesOn)) return null
  return { count: o.count as number, cap: o.cap as number, paused: o.paused === true, resumesOn: o.resumesOn }
}

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null)

function parseMemory(m: unknown): SimMemory {
  if (!m || typeof m !== 'object') return { facts: [], summaries: [] }
  const o = m as Record<string, unknown>
  const facts: MemoryFact[] = (Array.isArray(o.facts) ? o.facts : [])
    .filter((f): f is Record<string, unknown> => !!f && typeof f === 'object' && isStr((f as Record<string, unknown>).id) && isStr((f as Record<string, unknown>).fact))
    .filter((f) => !!f.source && typeof f.source === 'object')
    .map((f) => {
      const src = f.source as Record<string, unknown>
      const by = f.extractedBy
      return {
        id: f.id as string,
        fact: f.fact as string,
        atMs: num(f.atMs),
        extractedBy: by === 'rules' || by === 'summary' || by === 'asesor' ? by : null,
        current: f.current === true,
        drift: isStr(f.drift) ? f.drift : null,
        source: src.kind === 'asesor_answer'
          ? { kind: 'asesor_answer' as const, question: isStr(src.question) ? src.question : null }
          : { kind: 'buyer_message' as const, text: isStr(src.text) ? src.text : null, atMs: num(src.atMs) },
      }
    })
  const summaries: MemorySummary[] = (Array.isArray(o.summaries) ? o.summaries : [])
    .filter((x): x is Record<string, unknown> => !!x && typeof x === 'object' && isStr((x as Record<string, unknown>).id))
    .map((x) => ({
      id: x.id as string,
      bullets: Array.isArray(x.bullets) ? x.bullets.filter(isStr) : [],
      firstAtMs: num(x.firstAtMs),
      toAtMs: num(x.toAtMs),
      messageCount: num(x.messageCount) ?? 0,
      source: isStr(x.source) ? x.source : null,
      drift: isStr(x.drift) ? x.drift : null,
    }))
  return { facts, summaries }
}

function parseTurnMemory(m: unknown) {
  if (!m || typeof m !== 'object') return null
  const o = m as Record<string, unknown>
  return { facts: num(o.facts) ?? 0, summaries: num(o.summaries) ?? 0, verbatim: num(o.verbatim) ?? 0, recorded: num(o.recorded) ?? 0 }
}

/** Tokens of the last turn, by kind (research 2026-12-13: measure real chats). */
export type TurnUsage = { in: number; cacheRead: number; cacheWrite: number; out: number; calls: number; judgeCalls: number }

function parseUsage(u: unknown): TurnUsage | null {
  if (!u || typeof u !== 'object') return null
  const o = u as Record<string, unknown>
  const n = (k: string) => (typeof o[k] === 'number' && Number.isFinite(o[k] as number) ? (o[k] as number) : 0)
  return { in: n('in'), cacheRead: n('cacheRead'), cacheWrite: n('cacheWrite'), out: n('out'), calls: n('calls'), judgeCalls: n('judgeCalls') }
}

export async function readSimulation(convId: string): Promise<{ ok: true; state: SimState } | Failure> {
  try {
    const { data } = await callable<unknown>()({ action: 'read', convId })
    const state = parseState(data)
    return state ? { ok: true, state } : { ok: false, message: GENERIC_ERROR }
  } catch (err) {
    return failure(err)
  }
}

export interface SimConversation { convId: string; buyerName: string; asesorFirstName: string; lastMessageAtMs: number | null }

/** The teammate's own earlier chats, to come back as the same buyer. */
export async function listSimulations(): Promise<{ ok: true; conversations: SimConversation[] } | Failure> {
  try {
    const { data } = await callable<{ conversations?: unknown }>()({ action: 'list' })
    const list = Array.isArray(data?.conversations) ? data.conversations : []
    return {
      ok: true,
      conversations: list
        .filter((c): c is Record<string, unknown> => !!c && typeof c === 'object' && isStr((c as Record<string, unknown>).convId))
        .map((c) => ({
          convId: c.convId as string,
          buyerName: isStr(c.buyerName) ? c.buyerName : '',
          asesorFirstName: isStr(c.asesorFirstName) ? c.asesorFirstName : 'su asesor',
          lastMessageAtMs: num(c.lastMessageAtMs),
        })),
    }
  } catch (err) {
    return failure(err)
  }
}

export type NextDayStatus = 'stored' | 'nothing' | 'pending' | 'cost_ceiling' | 'other'

/** Closes the session now: an on-demand summary, as after a night. */
export async function closeDay(convId: string): Promise<{ ok: true; status: NextDayStatus } | Failure> {
  try {
    const { data } = await callable<{ status?: unknown }>()({ action: 'nextDay', convId })
    const st = data?.status
    return { ok: true, status: st === 'stored' || st === 'nothing' || st === 'pending' || st === 'cost_ceiling' ? st : 'other' }
  } catch (err) {
    return failure(err)
  }
}

/** The teammate answers one of her questions as the asesor. */
export async function answerQuestion(convId: string, questionId: string, answer: string): Promise<{ ok: true } | Failure> {
  try {
    await callable<unknown>()({ action: 'answer', convId, questionId, answer: answer.trim() })
    return { ok: true }
  } catch (err) {
    return failure(err)
  }
}

/** The buyer's voice note: transcribed by the server and stored as his message. */
export async function sendBuyerVoice(convId: string, messageId: string, audio: string): Promise<{ ok: true } | Failure> {
  try {
    await callable<unknown>()({ action: 'sendVoice', convId, messageId, audio })
    return { ok: true }
  } catch (err) {
    return voiceFailure(err)
  }
}

/** The asesor's own voice note, back as text for him to check and save. */
export async function transcribeVoice(convId: string, audio: string, noteId?: string): Promise<{ ok: true; text: string } | Failure> {
  try {
    const { data } = await callable<{ text?: unknown }>()({ action: 'transcribe', convId, ...(noteId ? { noteId } : {}), audio })
    return isStr(data?.text) && data.text ? { ok: true, text: data.text } : { ok: false, message: GENERIC_ERROR }
  } catch (err) {
    return voiceFailure(err)
  }
}

/** Whole numbers from 0 to 950 only; anything else never reaches the server. */
export function parseCounterInput(v: string): number | null {
  if (!/^\d{1,3}$/.test(v.trim())) return null
  const n = Number(v.trim())
  return n >= 0 && n <= CAP ? n : null
}

/** Puts the teammate's own test counter at `count` (AS-04 gate). Never a real asesor's. */
export async function setTestCounter(count: number): Promise<{ ok: true } | Failure> {
  try {
    await callable<unknown>()({ action: 'setTestCounter', count })
    return { ok: true }
  } catch (err) {
    return failure(err)
  }
}

/** The teammate writes as the asesor from his own WhatsApp (an echo): she goes quiet, nothing counts. */
export async function sendAsesorEcho(convId: string, messageId: string, text: string): Promise<{ ok: true } | Failure> {
  try {
    await callable<unknown>()({ action: 'echo', convId, messageId, text })
    return { ok: true }
  } catch (err) {
    return failure(err)
  }
}

export type HandbackStatus = 'resumed' | 'already' | 'stale' | 'opted_out' | 'ok' | 'other'

/**
 * SÍ, QUE SIGA ('yes') or RESPONDO YO ('me') as the asesor. `fromNotice`: the
 * notice's buttons (answer that notice only); false: the chat's own bar.
 */
export async function answerHandback(convId: string, answer: 'yes' | 'me', fromNotice: boolean): Promise<{ ok: true; status: HandbackStatus; whatsappUrl: string | null } | Failure> {
  try {
    const { data } = await callable<{ status?: unknown; whatsappUrl?: unknown }>()({ action: 'handback', convId, answer, fromNotice })
    const st = data?.status
    const known: HandbackStatus[] = ['resumed', 'already', 'stale', 'opted_out', 'ok']
    const url = isStr(data?.whatsappUrl) && data.whatsappUrl.startsWith('https://wa.me/') ? data.whatsappUrl : null
    return { ok: true, status: known.includes(st as HandbackStatus) ? st as HandbackStatus : 'other', whatsappUrl: url }
  } catch (err) {
    return failure(err)
  }
}

export const ASESOR_CHAT_MAX = 500

/** One message of the asesor in his chat with her; her answer comes back (and in read's `asesorChat`). */
export async function sendAsesorChat(messageId: string, text: string): Promise<{ ok: true; reply: string | null } | Failure> {
  try {
    const { data } = await callable<{ reply?: unknown }>()({ action: 'asesorChat', messageId, text: text.trim() })
    return { ok: true, reply: isStr(data?.reply) ? data.reply : null }
  } catch (err) {
    return failure(err)
  }
}
