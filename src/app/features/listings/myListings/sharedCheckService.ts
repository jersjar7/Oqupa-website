// PUB-23 — «Sí, sigue disponible» from Mis propiedades, through the command
// gateway (`house.answerCheck`, LST-03), so Actividad records it «desde la
// web». `link` is the SÍ link of the email (functions lib/shared-check-email.js):
// the server checks it is Oqupa's, for this offer and this signed-in person,
// and not expired. Refusal messages are Spanish and safe to show.
import { getFunctions, httpsCallable } from 'firebase/functions'
import { newIdempotencyKey } from './listingStatusService'

export const ANSWER_FAILED = 'No pudimos guardar tu respuesta. Vuelve a intentarlo.'

export type AnswerResult = { ok: true } | { ok: false; message: string }

interface GatewayResponse {
  status?: unknown
  refusal?: { message?: unknown } | null
}

/** `uid` is who answers (the gateway reads it from the sign-in; kept for the caller's records). */
export async function answerSharedCheck({
  listingId, accountKey, link,
}: { listingId: string; uid: string; accountKey: string; link?: string }): Promise<AnswerResult> {
  const call = httpsCallable<unknown, GatewayResponse>(getFunctions(undefined, 'southamerica-east1'), 'runCommand')
  let data: GatewayResponse | undefined
  try {
    ;({ data } = await call({
      command: 'house.answerCheck',
      accountKey,
      target: { kind: 'listing', id: listingId },
      args: link ? { answer: 'disponible', link } : { answer: 'disponible' },
      idempotencyKey: newIdempotencyKey(),
      client: { app: 'web' },
    }))
  } catch {
    return { ok: false, message: ANSWER_FAILED }
  }
  if (data?.status === 'applied') return { ok: true }
  const message = typeof data?.refusal?.message === 'string' && data.refusal.message ? data.refusal.message : ANSWER_FAILED
  return { ok: false, message }
}
