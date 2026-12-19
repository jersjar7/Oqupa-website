// NEG-15c — the owner's question through the command gateway (`runCommand`;
// oqupa functions/lib/gateway/owner-ask-run.js), as the app sends it:
//
//   ownerAsk.mine    target {kind: 'user', id: uid}, args {} — her open
//                    questions (who, where he works now, which house).
//   ownerAsk.answer  target the listing, args {answer: keep | other | none}.
//
// Every answer is an object, refusals included; only an unexpected failure
// throws, which reads as code 'error' (the same key may be sent again).
import { getFunctions, httpsCallable } from 'firebase/functions'
import { OWNER_ASK_COPY, parseAsks, type OwnerAsk, type OwnerAskAnswer } from '../lib/ownerAsk'

export { newIdempotencyKey } from '@/app/features/activity/services/undoService'

export type OwnerAskResult = { ok: true } | { ok: false; code: string; message: string }

const call = () => httpsCallable<unknown, unknown>(getFunctions(undefined, 'southamerica-east1'), 'runCommand')

/** Her open questions; null when they could not be read (nothing is shown). */
export async function readOwnerAsks(uid: string, idempotencyKey: string): Promise<OwnerAsk[] | null> {
  try {
    const { data } = await call()({
      command: 'ownerAsk.mine',
      accountKey: uid,
      target: { kind: 'user', id: uid },
      args: {},
      idempotencyKey,
      client: { app: 'web' },
    })
    return parseAsks(data)
  } catch {
    return null
  }
}

export async function answerOwnerAsk(req: {
  listingId: string
  uid: string
  answer: OwnerAskAnswer
  idempotencyKey: string
}): Promise<OwnerAskResult> {
  let data: { status?: unknown; refusal?: { code?: unknown; message?: unknown } | null } | undefined
  try {
    ;({ data } = (await call()({
      command: 'ownerAsk.answer',
      accountKey: req.uid,
      target: { kind: 'listing', id: req.listingId },
      args: { answer: req.answer },
      idempotencyKey: req.idempotencyKey,
      client: { app: 'web' },
    })) as { data: typeof data })
  } catch {
    return { ok: false, code: 'error', message: OWNER_ASK_COPY.failed }
  }
  if (data?.status === 'applied') return { ok: true }
  const code = typeof data?.refusal?.code === 'string' ? data.refusal.code : 'invalid'
  const message = typeof data?.refusal?.message === 'string' && data.refusal.message ? data.refusal.message : OWNER_ASK_COPY.failed
  return { ok: false, code, message }
}
