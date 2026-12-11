// F-05 on the website — Deshacer through the command gateway.
//
// `runCommand` (oqupa/functions/index.js → lib/gateway) answers every request
// with an object, refusals included: {status: 'refused', refusal: {code,
// message}} where the message is Spanish and safe to show. Only an unexpected
// failure throws. The envelope (platform spec 08 §2): `undo` targets the
// Actividad row; the account is the person's own (personal rows only here).
import { getFunctions, httpsCallable } from 'firebase/functions'

export const UNDO_FAILED = 'No pudimos deshacer el cambio. Vuelve a intentarlo.'

export type UndoResult = { ok: true } | { ok: false; code: string; message: string }

interface GatewayResponse {
  status?: unknown
  refusal?: { code?: unknown; message?: unknown } | null
}

/** A fresh request key (the gateway takes 16–100 of A-Z a-z 0-9 -). */
export function newIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`
}

/**
 * Asks the server to undo one Actividad row. The same `idempotencyKey` sent
 * again is the same request (a retry after a lost answer never undoes twice).
 */
export async function undoActivityEvent({ eventId, uid, idempotencyKey }: { eventId: string; uid: string; idempotencyKey: string }): Promise<UndoResult> {
  const call = httpsCallable<unknown, GatewayResponse>(getFunctions(undefined, 'southamerica-east1'), 'runCommand')
  let data: GatewayResponse | undefined
  try {
    ;({ data } = await call({
      command: 'undo',
      accountKey: uid,
      target: { kind: 'activity', id: eventId },
      args: { eventId },
      idempotencyKey,
      client: { app: 'web' },
    }))
  } catch {
    return { ok: false, code: 'error', message: UNDO_FAILED }
  }
  if (data?.status === 'applied') return { ok: true }
  if (data?.status === 'refused') {
    const code = typeof data.refusal?.code === 'string' ? data.refusal.code : 'invalid'
    const message = typeof data.refusal?.message === 'string' && data.refusal.message ? data.refusal.message : UNDO_FAILED
    return { ok: false, code, message }
  }
  return { ok: false, code: 'error', message: UNDO_FAILED }
}
