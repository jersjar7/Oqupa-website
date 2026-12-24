// IA-22 — the website's side of the connection commands (platform spec 07 §8.5, §8.9; gateway rows in
// oqupa/functions/lib/gateway/ai-life-run.js, ai-connection-run.js, ai-grant-run.js):
//
//   aiConnection.list         her own connections in any state (target: herself)
//   aiConnection.grant        one connection's grant, what it may do now, her inmobiliaria's cap
//   aiConnection.updateGrant  change the grant (narrower: at once; wider: the AI must be accepted again)
//   aiConnection.pause / .resume / .revoke
//
// All run from her personal account, on her own connections only. The server decides everything; this only
// carries its answers. Every refusal is a Spanish message safe to show.
import { call as gatewayCall, newIdempotencyKey, FAILED, type Result } from '@/app/features/inmobiliaria/services/membershipService'
import type { Grant } from '@/app/features/aiConsent/consentModel'
import { parseConnections, parseGrantRead, type ConnectionRow, type GrantRead } from './aiConnectionsModel'

const ID = /^[A-Za-z0-9_-]{1,128}$/

/** The gateway call that never throws: a failure before it is sent is the general failure line. */
async function call(envelope: Record<string, unknown>): ReturnType<typeof gatewayCall> {
  try {
    return await gatewayCall(envelope)
  } catch {
    return { ok: false, thrown: true, code: 'error', reason: null, message: FAILED, extra: {} }
  }
}

export type Outcome<T> = { ok: true; value: T } | { ok: false; code: string; message: string }

const fail = (r: Extract<Result<unknown>, { ok: false }>): Outcome<never> => ({ ok: false, code: r.code, message: r.message })
const bad = (): Outcome<never> => ({ ok: false, code: 'invalid', message: FAILED })

const own = (uid: string, command: string, args: Record<string, unknown> = {}) => ({
  command, accountKey: uid, target: { kind: 'user', id: uid }, args, idempotencyKey: newIdempotencyKey(),
})
const onConnection = (uid: string, id: string, command: string, args: Record<string, unknown> = {}) => ({
  command, accountKey: uid, target: { kind: 'aiConnection', id }, args, idempotencyKey: newIdempotencyKey(),
})

export async function listConnections(uid: string): Promise<Outcome<ConnectionRow[]>> {
  if (!ID.test(uid)) return bad()
  const out = await call(own(uid, 'aiConnection.list'))
  return out.ok ? { ok: true, value: parseConnections(out.data) } : fail(out)
}

export async function readGrant(uid: string, connectionId: string): Promise<Outcome<GrantRead>> {
  if (!ID.test(uid) || !ID.test(connectionId)) return bad()
  const out = await call(onConnection(uid, connectionId, 'aiConnection.grant'))
  if (!out.ok) return fail(out)
  const g = parseGrantRead(out.data)
  return g ? { ok: true, value: g } : bad()
}

export interface Saved { changed: boolean; needsReconsent: boolean; grantVersion: number }

export async function updateGrant(uid: string, connectionId: string, grant: Grant, expectedGrantVersion: number): Promise<Outcome<Saved>> {
  if (!ID.test(uid) || !ID.test(connectionId) || !Number.isInteger(expectedGrantVersion) || expectedGrantVersion < 1) return bad()
  const out = await call(onConnection(uid, connectionId, 'aiConnection.updateGrant', { grant, expectedGrantVersion }))
  if (!out.ok) return fail(out)
  const d = out.data
  return {
    ok: true,
    value: {
      changed: d.changed === true,
      needsReconsent: d.needsReconsent === true,
      grantVersion: typeof d.grantVersion === 'number' ? d.grantVersion : expectedGrantVersion,
    },
  }
}

export type Change = 'pause' | 'resume' | 'revoke'

export async function changeConnection(uid: string, connectionId: string, change: Change): Promise<Outcome<{ changed: boolean }>> {
  if (!ID.test(uid) || !ID.test(connectionId)) return bad()
  const out = await call(onConnection(uid, connectionId, `aiConnection.${change}`))
  return out.ok ? { ok: true, value: { changed: out.data.changed === true } } : fail(out)
}
