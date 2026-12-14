// ASI-12 — Mi asistente's server half. Nothing new on the server:
//
//   his counters      asistenteUsage/{uid}_{YYYY-MM}, _utc-, and the
//                     simulator's sim_…: `get` by id only, behind the
//                     `asistenteHomeRead` rules flag (spec 06 §16.9, as the
//                     app's Hoy reads them). A month not yet counted reads as
//                     missing.
//   her pause         runCommand `asistente.pause {until?}` / `asistente.resume`
//                     (AS-09b, ASI-06), on himself, as the app.
//   her settings      setupService's `asistente.settings` read / save (ASI-11).
//
// Nothing sent or answered is logged.
import { doc, getDoc } from 'firebase/firestore'
import { getFunctions, httpsCallable } from 'firebase/functions'
import { db } from '@/lib/firebase'
import { newIdempotencyKey } from '@/app/features/activity/services/undoService'
import { parseSettings, type Answer } from '@/app/features/asistenteSetup/setupService'
import { COPY, usageDocIds, usageOf, type Usage } from './mineWords'

/** His counter this month; null when it cannot be read (offline, the rules flag off). */
export async function readUsage(uid: string, nowMs: number): Promise<Usage | null> {
  try {
    const ids = usageDocIds(uid, nowMs)
    const snaps = await Promise.all(ids.map((id) => getDoc(doc(db, 'asistenteUsage', id))))
    const data = (i: number) => (snaps[i]!.exists() ? (snaps[i]!.data() as Record<string, unknown>) : null)
    return usageOf({ lima: data(0), utc: data(1), simLima: data(2), simUtc: data(3) }, nowMs)
  } catch {
    return null
  }
}

async function run(uid: string, command: 'asistente.pause' | 'asistente.resume', args: Record<string, unknown>): Promise<Answer> {
  let data: unknown
  try {
    const call = httpsCallable<unknown, unknown>(getFunctions(undefined, 'southamerica-east1'), 'runCommand')
    ;({ data } = await call({
      command,
      accountKey: uid,
      target: { kind: 'user', id: uid },
      args,
      idempotencyKey: newIdempotencyKey(),
      client: { app: 'web' },
    }))
  } catch {
    return { ok: false, code: 'error', message: COPY.changeFailed }
  }
  const d = data && typeof data === 'object' ? (data as Record<string, unknown>) : null
  if (d?.status === 'refused') {
    const r = d.refusal && typeof d.refusal === 'object' ? (d.refusal as Record<string, unknown>) : null
    const code = typeof r?.code === 'string' && r.code ? r.code : 'error'
    const message = typeof r?.message === 'string' && r.message ? r.message : COPY.changeFailed
    return { ok: false, code, message }
  }
  if (d?.status === 'ok') {
    const settings = parseSettings(d)
    if (settings) return { ok: true, result: typeof d.result === 'string' ? d.result : 'ok', settings }
  }
  return { ok: false, code: 'error', message: COPY.changeFailed }
}

/** Pausar: until [untilMs] (whole ms), as the app's Hoy. */
export const pauseAsistente = (uid: string, untilMs: number) => run(uid, 'asistente.pause', { until: Math.floor(untilMs) })

/**
 * Reanudar: back to answering (or to her drafts week). Answers result
 * `resumed` | `already` | `not_set_up` | `needs_consent` (new terms: the
 * set-up opens the consent again).
 */
export const resumeAsistente = (uid: string) => run(uid, 'asistente.resume', {})
