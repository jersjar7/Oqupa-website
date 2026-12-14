// LEAD-05 — Google Calendar for asesores, the website's half (platform spec
// 04 §3.7). Four gateway commands (oqupa/functions/lib/gateway/commands/calendar.js),
// each answering an object, refusals included: {status: 'refused', refusal:
// {code, message}}, the message Spanish and safe to show. An unexpected
// failure reads as code 'error'.
//
//   calendar.status      → {state, email, missing, canConnect}; refused
//                          not_available when there is nothing to show
//   calendar.connect     → {url}: Google's consent screen
//   calendar.complete    → {result: 'conectado' | 'falta-permiso' | 'cancelado'}
//   calendar.disconnect  → {changed}
//
// Behind the `googleCalendar` server switch. Nothing here ever sees a token.
import { getFunctions, httpsCallable } from 'firebase/functions'
import { newIdempotencyKey } from '@/app/features/activity/services/undoService'

export const GENERIC_ERROR = 'No pudimos conectar Google Calendar. Vuelve a intentarlo.'
export const DISCONNECT_ERROR = 'No pudimos desconectar Google Calendar. Vuelve a intentarlo.'

export type CalendarState = 'not_connected' | 'connected' | 'missing_permission' | 'needs_reconnect'
export type Missing = 'busy' | 'events' | 'both'
export interface CalendarStatus {
  state: CalendarState
  email: string | null
  missing: Missing | null
  canConnect: boolean
}
export type CompleteResult = 'conectado' | 'falta-permiso' | 'cancelado'
export type Failure = { ok: false; code: string; message: string }

interface GatewayResponse {
  status?: unknown
  state?: unknown
  email?: unknown
  missing?: unknown
  canConnect?: unknown
  url?: unknown
  result?: unknown
  changed?: unknown
  refusal?: { code?: unknown; message?: unknown } | null
}

async function send(command: string, uid: string, args: object, fallback: string):
  Promise<{ ok: true; data: GatewayResponse } | Failure> {
  let data: GatewayResponse | undefined
  try {
    const call = httpsCallable<unknown, GatewayResponse>(getFunctions(undefined, 'southamerica-east1'), 'runCommand')
    ;({ data } = await call({
      command,
      accountKey: uid,
      target: { kind: 'user', id: uid },
      args,
      idempotencyKey: newIdempotencyKey(),
      client: { app: 'web' },
    }))
  } catch {
    return { ok: false, code: 'error', message: fallback }
  }
  if (data?.status === 'ok' || data?.status === 'applied') return { ok: true, data }
  if (data?.status === 'refused') {
    const code = typeof data.refusal?.code === 'string' ? data.refusal.code : 'invalid'
    const message = typeof data.refusal?.message === 'string' && data.refusal.message ? data.refusal.message : fallback
    return { ok: false, code, message }
  }
  return { ok: false, code: 'error', message: fallback }
}

const STATES: readonly CalendarState[] = ['not_connected', 'connected', 'missing_permission', 'needs_reconnect']
const MISSING: readonly Missing[] = ['busy', 'events', 'both']
const RESULTS: readonly CompleteResult[] = ['conectado', 'falta-permiso', 'cancelado']

/** The card's state, or null when there is nothing to show (switch off, not configured, any failure). */
export async function getCalendarStatus(uid: string): Promise<CalendarStatus | null> {
  const out = await readCalendarStatus(uid)
  return out.ok ? out.status : null
}

/**
 * The same read, telling the server's refusal (code, e.g. not_available) from a
 * failure to reach it (code 'error') — la asistente's set-up leaves the step
 * out only on the server's word (ASI-11, spec 06 §16.8).
 */
export async function readCalendarStatus(uid: string): Promise<{ ok: true; status: CalendarStatus } | Failure> {
  const out = await send('calendar.status', uid, {}, GENERIC_ERROR)
  if (!out.ok) return out
  const d = out.data
  if (!STATES.includes(d.state as CalendarState)) return { ok: false, code: 'error', message: GENERIC_ERROR }
  return { ok: true, status: {
    state: d.state as CalendarState,
    email: typeof d.email === 'string' && d.email ? d.email : null,
    missing: MISSING.includes(d.missing as Missing) ? (d.missing as Missing) : null,
    canConnect: d.canConnect === true,
  } }
}

/** Google's consent address to send the browser to. */
export async function startCalendarConnect(uid: string): Promise<{ ok: true; url: string } | Failure> {
  const out = await send('calendar.connect', uid, {}, GENERIC_ERROR)
  if (!out.ok) return out
  const url = typeof out.data.url === 'string' ? out.data.url : ''
  // Only ever Google's own consent screen.
  if (!url.startsWith('https://accounts.google.com/')) return { ok: false, code: 'error', message: GENERIC_ERROR }
  return { ok: true, url }
}

/** What Google put in /app/calendario's address, sent to the server once. */
export async function completeCalendarConnect(
  uid: string,
  given: { state: string; code?: string; error?: string },
): Promise<{ ok: true; result: CompleteResult } | Failure> {
  const args = given.code !== undefined ? { state: given.state, code: given.code } : { state: given.state, error: given.error }
  const out = await send('calendar.complete', uid, args, GENERIC_ERROR)
  if (!out.ok) return out
  const result = out.data.result
  if (!RESULTS.includes(result as CompleteResult)) return { ok: false, code: 'error', message: GENERIC_ERROR }
  return { ok: true, result: result as CompleteResult }
}

export async function disconnectCalendar(uid: string): Promise<{ ok: true } | Failure> {
  const out = await send('calendar.disconnect', uid, {}, DISCONNECT_ERROR)
  return out.ok ? { ok: true } : out
}
