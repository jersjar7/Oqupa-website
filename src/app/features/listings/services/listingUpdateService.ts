// PUB-03/PUB-04 (website half) — a listing's description through the command
// gateway: `runCommand` with `listing.update` (oqupa/functions/lib/gateway).
//
// The gateway answers every request with an object, refusals included:
// {status: 'refused', refusal: {code, message}}, the message Spanish and safe
// to show. Only an unexpected failure throws; it reads as code 'error'. The
// envelope (platform spec 08 §2): the person's own account, the listing as
// the target, and the version and text they were looking at — a change made
// meanwhile is refused as `stale` ("Alguien cambió esto…").
import { getFunctions, httpsCallable } from 'firebase/functions'
import { EDIT_SAVE_FAILED, type GatewayAnswer } from '../editListingSave'

interface GatewayResponse {
  status?: unknown
  version?: unknown
  refusal?: { code?: unknown; message?: unknown } | null
}

export async function updateListingDescription({
  listingId, uid, description, expectedVersion, expectedDescription, idempotencyKey,
}: {
  listingId: string
  uid: string
  description: string
  expectedVersion: number
  expectedDescription: string
  idempotencyKey: string
}): Promise<GatewayAnswer> {
  const call = httpsCallable<unknown, GatewayResponse>(getFunctions(undefined, 'southamerica-east1'), 'runCommand')
  let data: GatewayResponse | undefined
  try {
    ;({ data } = await call({
      command: 'listing.update',
      accountKey: uid,
      target: { kind: 'listing', id: listingId },
      args: { description },
      expectedVersion,
      expectedValues: { description: expectedDescription },
      idempotencyKey,
      client: { app: 'web' },
    }))
  } catch {
    return { ok: false, code: 'error', message: EDIT_SAVE_FAILED }
  }
  if (data?.status === 'applied') {
    const version = Number.isInteger(data.version) ? (data.version as number) : expectedVersion + 1
    return { ok: true, version }
  }
  if (data?.status === 'refused') {
    const code = typeof data.refusal?.code === 'string' ? data.refusal.code : 'invalid'
    const message = typeof data.refusal?.message === 'string' && data.refusal.message ? data.refusal.message : EDIT_SAVE_FAILED
    return { ok: false, code, message }
  }
  return { ok: false, code: 'error', message: EDIT_SAVE_FAILED }
}
