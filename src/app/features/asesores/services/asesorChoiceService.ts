// PUB-16 — the owner chooses an asesor, and stops working with him, through
// the command gateway (`runCommand`; oqupa functions/lib/gateway/
// representation-run.js):
//
//   representation.choose  target the listing, args {asesorUid}. His offer is
//                          his yes: he is her asesor at once and buyers'
//                          messages reach his WhatsApp.
//   representation.stop    target the listing, args {asesorUid} — the asesor she
//                          saw; if the listing now holds another one, nothing
//                          is stopped. Buyers write to her again from the commit.
//
// Every answer is an object, refusals included ({status: 'refused', refusal:
// {code, message}}, the message Spanish and safe to show). Only an unexpected
// failure throws; it reads as code 'error' and the same idempotency key may be
// sent again.
import { getFunctions, httpsCallable } from 'firebase/functions'
import { ASESOR_COPY } from '../lib/asesorChoice'

export { newIdempotencyKey } from '@/app/features/activity/services/undoService'

export type AsesorChoiceResult = { ok: true } | { ok: false; code: string; message: string }

interface GatewayResponse {
  status?: unknown
  refusal?: { code?: unknown; message?: unknown } | null
}

async function send(envelope: object, fallback: string): Promise<AsesorChoiceResult> {
  const call = httpsCallable<unknown, GatewayResponse>(getFunctions(undefined, 'southamerica-east1'), 'runCommand')
  let data: GatewayResponse | undefined
  try {
    ;({ data } = await call({ ...envelope, client: { app: 'web' } }))
  } catch {
    return { ok: false, code: 'error', message: fallback }
  }
  if (data?.status === 'applied') return { ok: true }
  if (data?.status === 'refused') {
    const code = typeof data.refusal?.code === 'string' ? data.refusal.code : 'invalid'
    const message = typeof data.refusal?.message === 'string' && data.refusal.message ? data.refusal.message : fallback
    return { ok: false, code, message }
  }
  return { ok: false, code: 'error', message: fallback }
}

interface Request {
  listingId: string
  uid: string
  asesorUid: string
  idempotencyKey: string
}

function envelope(command: string, { listingId, uid, asesorUid, idempotencyKey }: Request) {
  return {
    command,
    accountKey: uid,
    target: { kind: 'listing', id: listingId },
    args: { asesorUid },
    idempotencyKey,
  }
}

/** ELEGIR A MIGUEL / CAMBIAR A ROSA. */
export function chooseAsesor(req: Request): Promise<AsesorChoiceResult> {
  return send(envelope('representation.choose', req), ASESOR_COPY.failed)
}

/** DEJAR DE TRABAJAR (and, for an older app's invitation, CANCELAR INVITACIÓN). */
export function stopAsesor(req: Request): Promise<AsesorChoiceResult> {
  return send(envelope('representation.stop', req), ASESOR_COPY.stopFailed)
}
