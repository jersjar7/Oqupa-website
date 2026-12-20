// RATE-03 — what the website reads and says for asesor ratings (the twin of
// the app's RatingsGatewayImpl). She reads only her own records (the rules let
// the rater read `ratingInvites` and `asesorRatings` by id) and runs `rating.*`
// through `runCommand` in her own account. Nothing here is logged: nothing
// outside the rating ties a rater to an asesor (04 §6.2). Firebase loads only
// when a call is made.
import { newIdempotencyKey } from '@/app/features/activity/services/undoService'
import { RatingWords, parseInvite, parseMine, type Attendance, type MyRating, type RatingInvite } from './ratingsLib'

export type RatingResult = { ok: true } | { ok: false; message: string; /** The call itself failed: resend with the same key. */ thrown: boolean }

const uidOf = async (): Promise<string | null> => {
  const { auth } = await import('@/lib/firebase')
  return auth.currentUser?.uid ?? null
}

async function readOwn(collection: string, id: string): Promise<unknown> {
  const [{ doc, getDoc }, { db }] = await Promise.all([import('firebase/firestore'), import('@/lib/firebase')])
  const snap = await getDoc(doc(db, collection, id))
  return snap.exists() ? snap.data() : null
}

async function run(command: string, targetId: string, args: object, key: string): Promise<RatingResult> {
  const me = await uidOf()
  if (!me) return { ok: false, message: RatingWords.failed, thrown: true }
  let data: { status?: unknown; refusal?: { message?: unknown } | null } | undefined
  try {
    const { getFunctions, httpsCallable } = await import('firebase/functions')
    const call = httpsCallable<unknown, typeof data>(getFunctions(undefined, 'southamerica-east1'), 'runCommand')
    ;({ data } = await call({
      command, accountKey: me, target: { kind: 'account', id: targetId }, args, idempotencyKey: key, client: { app: 'web' },
    }))
  } catch {
    return { ok: false, message: RatingWords.failed, thrown: true }
  }
  if (data?.status === 'applied') return { ok: true }
  if (data?.status === 'refused') {
    const m = typeof data.refusal?.message === 'string' ? data.refusal.message.trim() : ''
    return { ok: false, message: m || RatingWords.failed, thrown: false }
  }
  return { ok: false, message: RatingWords.failed, thrown: true }
}

export const newRatingKey = newIdempotencyKey

export const ratingsService = {
  /** Her own right to rate [asesorUid] (any state), or null. Never throws. */
  async invite(asesorUid: string): Promise<RatingInvite | null> {
    try {
      const me = await uidOf()
      if (!me) return null
      return parseInvite(me, asesorUid, await readOwn('ratingInvites', `${me}_${asesorUid}`))
    } catch { return null }
  },
  /** Her own rating of [asesorUid]; null when none or one she deleted. Never throws. */
  async mine(asesorUid: string): Promise<MyRating | null> {
    try {
      const me = await uidOf()
      if (!me) return null
      return parseMine(me, await readOwn('asesorRatings', `${asesorUid}_${me}`))
    } catch { return null }
  },
  set: (asesorUid: string, stars: number, key: string) => run('rating.set', asesorUid, { stars }, key),
  remove: (asesorUid: string, key: string) => run('rating.delete', asesorUid, {}, key),
  answer: (asesorUid: string, answer: Attendance, key: string) =>
    run('rating.answer', asesorUid, { answer: answer === 'noFui' ? 'no_fui' : 'otra_persona' }, key),
}
