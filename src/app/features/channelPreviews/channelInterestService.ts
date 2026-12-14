// IA-17 — «Avísame cuando esté» on the website: the same record as the app's
// (IA-16 follow-up, platform spec 13 §6.1). runCommand
// notificationPrefs.interest {feature}, as herself (accountKey = her uid, her
// personal account), target {kind: 'user', id: uid}. It records interest only;
// nobody is told anything until a later item builds the "ya se puede" notice.
// The server answers only while the channelPreviews switch is on.
import { send } from '@/app/features/contactos/contactosService'

export type InterestFeature = 'instagram' | 'facebook'

export const NOTIFY_FAILED = 'No pudimos guardar tu pedido. Vuelve a intentarlo.'

export type InterestAnswer = { ok: true; already: boolean } | { ok: false; code: string; message: string }

export async function notifyWhenReady(uid: string, feature: InterestFeature, idempotencyKey: string): Promise<InterestAnswer> {
  const out = await send('notificationPrefs.interest', uid, { kind: 'user', id: uid }, { feature }, idempotencyKey, NOTIFY_FAILED)
  if (!out.ok) return out
  return { ok: true, already: out.data.already === true }
}
