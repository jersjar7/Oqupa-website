// PUB-14 — a status change from Mis propiedades, through the command gateway
// (`runCommand`: listing.setStatus / listing.setAvailability), so Actividad
// records it "desde la web". The gateway answers every request with an object,
// refusals included ({status: 'refused', refusal: {code, message}}, the
// message Spanish and safe to show); only an unexpected failure throws.
//
// One chip change can be two commands (a paused listing made Reservada). The
// second is sent with the version the first answered, so a change made in
// between by someone else is refused rather than written over.
import { getFunctions, httpsCallable } from 'firebase/functions'
import type { Step } from './ownerTable'

export const STATUS_CHANGE_FAILED = 'No pudimos cambiar el estado. Vuelve a intentarlo.'

export type StatusChangeResult =
  | { ok: true; version: number }
  | { ok: false; code: string; message: string; /** Steps already applied before the refusal. */ applied: number }

interface GatewayResponse {
  status?: unknown
  version?: unknown
  refusal?: { code?: unknown; message?: unknown } | null
}

/** A fresh request key (the gateway takes 16–100 of A-Z a-z 0-9 -). */
export function newIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`
}

function envelope(step: Step, listingId: string, uid: string, expectedVersion: number, idempotencyKey: string) {
  const common = {
    accountKey: uid,
    target: { kind: 'listing', id: listingId },
    expectedVersion,
    idempotencyKey,
    client: { app: 'web' },
  }
  return step.command === 'listing.setStatus'
    ? { ...common, command: step.command, args: { status: step.status }, expectedValues: { status: step.expectedStatus } }
    : { ...common, command: step.command, args: { availability: step.availability }, expectedValues: { availability: step.expectedAvailability } }
}

/**
 * Runs the steps in order. `keys` gives one idempotency key per step: the
 * caller keeps them until answered, so a retry after a lost answer is the
 * same request and never changes twice.
 */
export async function runStatusSteps({
  listingId, uid, version, steps, keys,
}: {
  listingId: string
  uid: string
  /** The listing's version as she saw it (missing = 0, as on the server). */
  version: number
  steps: Step[]
  keys: string[]
}): Promise<StatusChangeResult> {
  const call = httpsCallable<unknown, GatewayResponse>(getFunctions(undefined, 'southamerica-east1'), 'runCommand')
  let v = version
  for (let i = 0; i < steps.length; i++) {
    let data: GatewayResponse | undefined
    try {
      ;({ data } = await call(envelope(steps[i]!, listingId, uid, v, keys[i]!)))
    } catch {
      return { ok: false, code: 'error', message: STATUS_CHANGE_FAILED, applied: i }
    }
    if (data?.status === 'applied') {
      v = Number.isInteger(data.version) ? (data.version as number) : v + 1
      continue
    }
    const code = data?.status === 'refused' && typeof data.refusal?.code === 'string' ? data.refusal.code : 'error'
    const message = data?.status === 'refused' && typeof data.refusal?.message === 'string' && data.refusal.message
      ? data.refusal.message
      : STATUS_CHANGE_FAILED
    return { ok: false, code, message, applied: i }
  }
  return { ok: true, version: v }
}
