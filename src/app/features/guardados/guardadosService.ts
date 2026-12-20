// DISC-33 — Siguiendo's one server read: the gateway's follow.feed (LST-08),
// the listings of the pages she follows, newest first. Sends no location.
import { send } from '@/app/features/contactos/contactosService'
import { newIdempotencyKey } from '@/app/features/activity/services/undoService'
import { parseFeed, type Feed } from './guardadosModel'

export const FEED_FAILED = 'No pudimos cargar Siguiendo. Vuelve a intentarlo.'

/** Her feed, or null when the server is off, unreachable or answers an unknown shape. */
export async function readFeed(uid: string): Promise<Feed | null> {
  const out = await send('follow.feed', uid, { kind: 'account', id: 'mine' }, {}, newIdempotencyKey(), FEED_FAILED)
  return out.ok ? parseFeed(out.data) : null
}
