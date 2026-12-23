// FIX-COMPANY-EDIT — Editar on a company listing: `runCommand` with
// `listing.editDetails` (oqupa/functions/lib/gateway/company-edit-run.js).
//
// A listing published under an inmobiliaria, and its property, take no direct
// write from anyone (platform spec 02 §6.3), so the whole edit travels as one
// request in the inmobiliaria's account: price, photos, specs, location, the
// hidden-address choice and the description, with the version the person was
// looking at (a change made meanwhile is refused as `stale`). The answer is an
// object, refusals included, with a Spanish message that is safe to show.
import { getFunctions, httpsCallable } from 'firebase/functions'
import { EDIT_SAVE_FAILED, type GatewayAnswer } from '../editListingSave'

interface GatewayResponse {
  status?: unknown
  version?: unknown
  refusal?: { code?: unknown; message?: unknown } | null
}

export async function editCompanyListing({
  listingId, inmId, listing, property, expectedVersion, idempotencyKey,
}: {
  listingId: string
  inmId: string
  listing: Record<string, unknown>
  property: Record<string, unknown>
  expectedVersion: number
  idempotencyKey: string
}): Promise<GatewayAnswer> {
  const call = httpsCallable<unknown, GatewayResponse>(getFunctions(undefined, 'southamerica-east1'), 'runCommand')
  let data: GatewayResponse | undefined
  try {
    ;({ data } = await call({
      command: 'listing.editDetails',
      accountKey: `inm_${inmId}`,
      target: { kind: 'listing', id: listingId },
      args: { listing, property },
      expectedVersion,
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
