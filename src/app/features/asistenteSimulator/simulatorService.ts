// AS-01 — the buyer simulator's website half (platform spec 06 §11.9). The
// `asistenteSimulator` callable (oqupa/functions/lib/asistente/simulator.js)
// runs la asistente's real runtime; this file only speaks to it.
//
//   start {listingId, buyerName?} → {convId, asesorFirstName}
//   send  {convId, messageId, text} → {status, seq}
//   read  {convId} → the chat as la asistente answered it
//
// Errors come back as our own Spanish lines, never the server's text.
import { getFunctions, httpsCallable } from 'firebase/functions'
import { newIdempotencyKey } from '@/app/features/activity/services/undoService'

export const SIMULATOR_SWITCH = 'asistenteSimulator'
export const TEXT_MAX = 1000

export type Failure = { ok: false; message: string }

export interface SimMessage {
  id: string
  author: 'buyer' | 'asistente'
  type: 'text' | 'image'
  text: string
  photoUrls: string[]
  sendState: string
  kind: string | null
  atMs: number | null
}

export interface SimState {
  messages: SimMessage[]
  questions: { question: string; auto: boolean }[]
  responder: 'asistente' | 'asesor'
  handoff: { reason: string } | null
  optedOut: boolean
  pending: boolean
  lastTurn: {
    outcome: string | null; fallback: boolean; failures: string[]; tools: string[]; costMicros: number
    usage: TurnUsage | null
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
    author: m.author === 'buyer' ? 'buyer' : 'asistente',
    type: m.type === 'image' ? 'image' : 'text',
    text: isStr(m.text) ? m.text : '',
    photoUrls: Array.isArray(m.photoUrls) ? m.photoUrls.filter(isStr).filter((u) => u.startsWith('https://')) : [],
    sendState: isStr(m.sendState) ? m.sendState : '',
    kind: isStr(m.kind) ? m.kind : null,
    atMs: typeof m.atMs === 'number' ? m.atMs : null,
  }))
  const questions = Array.isArray(o.questions)
    ? o.questions.filter((q): q is Record<string, unknown> => !!q && typeof q === 'object' && isStr((q as Record<string, unknown>).question))
      .map((q) => ({ question: q.question as string, auto: q.auto === true }))
    : []
  const lt = o.lastTurn && typeof o.lastTurn === 'object' ? o.lastTurn as Record<string, unknown> : null
  return {
    messages,
    questions,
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
    } : null,
  }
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
