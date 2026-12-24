// IA-24 — the website's side of the administradora's commands (platform spec 07 §8.5, §8.12; gateway rows in
// oqupa/functions/lib/gateway/ai-life-run.js and ai-grant-run.js). All run in the COMPANY account, target the inmobiliaria:
//
//   aiConnection.team        (read) the company connections, who made each, the policy she has set
//   aiConnection.teamPause / teamResume / teamRevoke   {connectionId}
//   inmobiliaria.setAiPolicy {maxMode, groups}         changes the ceiling; what no longer fits stops at once
//
// The server checks every request again (an active administradora of THIS inmobiliaria, the connection really acting
// here); this only carries its answers. A failure before sending is the general line.
import { call as gatewayCall, newIdempotencyKey, FAILED, type Result } from '@/app/features/inmobiliaria/services/membershipService'
import { parseTeam, policyToArgs, type PolicyMax, type TeamRead } from './aiTeamModel'

const ID = /^[A-Za-z0-9_-]{1,128}$/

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

const company = (inmId: string, command: string, args: Record<string, unknown> = {}) => ({
  command, accountKey: `inm_${inmId}`, target: { kind: 'inmobiliaria', id: inmId }, args, idempotencyKey: newIdempotencyKey(),
})

export async function readTeamConnections(inmId: string): Promise<Outcome<TeamRead>> {
  if (!ID.test(inmId)) return bad()
  const out = await call(company(inmId, 'aiConnection.team'))
  return out.ok ? { ok: true, value: parseTeam(out.data) } : fail(out)
}

export type TeamChange = 'teamPause' | 'teamResume' | 'teamRevoke'

export async function changeTeamConnection(inmId: string, connectionId: string, change: TeamChange): Promise<Outcome<{ changed: boolean }>> {
  if (!ID.test(inmId) || !ID.test(connectionId)) return bad()
  const out = await call(company(inmId, `aiConnection.${change}`, { connectionId }))
  return out.ok ? { ok: true, value: { changed: out.data.changed === true } } : fail(out)
}

export async function saveAiPolicy(inmId: string, policy: { maxMode: PolicyMax; groups: string[] }): Promise<Outcome<{ changed: boolean }>> {
  if (!ID.test(inmId)) return bad()
  const out = await call(company(inmId, 'inmobiliaria.setAiPolicy', policyToArgs(policy)))
  return out.ok ? { ok: true, value: { changed: out.data.changed === true } } : fail(out)
}
