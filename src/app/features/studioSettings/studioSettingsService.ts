// STU-S1 — the website's side of studio.settings.read, studio.aiLimit.set and inmobiliaria.setStudioPolicy
// (platform spec 21 §10.1, §13.3). The server decides everything; this only sends and shows its answer.
import { call, newIdempotencyKey } from '@/app/features/inmobiliaria/services/membershipService'
import type { AccountContext } from '@/app/features/account/accountContext'

const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0)
const bool = (v: unknown): boolean => v === true
const ID = /^[A-Za-z0-9_-]{1,128}$/

export interface StudioSettings {
  aiLimit: { creditsPerMonth: number; spent: number }
  /** What she would lose on deleting her personal account; null for a company account. */
  credits: number | null
  /** Only in a company account. `allowedToGenerate` only for an admin. */
  company: { admin: boolean; mayGenerate: boolean; allowedToGenerate: string[] } | null
}

export type Outcome<T> = { ok: true; value: T } | { ok: false; message: string }

/** Her tools' account: the inmobiliaria she belongs to, else her own. */
export function studioAccountKey(ctx: AccountContext | 'unknown' | null, uid: string): string {
  return ctx && ctx !== 'unknown' && ctx.kind === 'member' ? `inm_${ctx.inmId}` : uid
}

const own = (uid: string, accountKey: string, command: string, args: Record<string, unknown>) => ({
  command, accountKey, target: { kind: 'user', id: uid }, args, idempotencyKey: newIdempotencyKey(),
})

export async function readStudioSettings(uid: string, accountKey: string): Promise<Outcome<StudioSettings>> {
  if (!ID.test(uid) || !ID.test(accountKey)) return { ok: false, message: '' }
  const out = await call(own(uid, accountKey, 'studio.settings.read', {}))
  if (!out.ok) return { ok: false, message: out.message }
  const d = out.data
  const lim = (d.aiLimit ?? {}) as Record<string, unknown>
  const c = d.company as Record<string, unknown> | undefined
  const cr = d.credits as Record<string, unknown> | undefined
  return {
    ok: true,
    value: {
      aiLimit: { creditsPerMonth: num(lim.creditsPerMonth), spent: num(lim.spent) },
      credits: cr ? num(cr.available) : null,
      company: c
        ? {
          admin: bool(c.admin),
          mayGenerate: bool(c.mayGenerate),
          allowedToGenerate: Array.isArray(c.allowedToGenerate) ? c.allowedToGenerate.filter((u): u is string => typeof u === 'string') : [],
        }
        : null,
    },
  }
}

export async function setAiLimit(uid: string, accountKey: string, creditsPerMonth: number): Promise<Outcome<number>> {
  const out = await call(own(uid, accountKey, 'studio.aiLimit.set', { creditsPerMonth }))
  return out.ok ? { ok: true, value: num(out.data.creditsPerMonth) } : { ok: false, message: out.message }
}

/** The admin's list of members who may generate on the company's credits (the drawn switches on «Todo el equipo»). */
export async function setStudioPolicy(inmId: string, allowedToGenerate: string[]): Promise<Outcome<string[]>> {
  const out = await call({
    command: 'inmobiliaria.setStudioPolicy',
    accountKey: `inm_${inmId}`,
    target: { kind: 'inmobiliaria', id: inmId },
    args: { allowedToGenerate },
    idempotencyKey: newIdempotencyKey(),
  })
  if (!out.ok) return { ok: false, message: out.message }
  return { ok: true, value: Array.isArray(out.data.allowedToGenerate) ? (out.data.allowedToGenerate as unknown[]).filter((u): u is string => typeof u === 'string') : allowedToGenerate }
}
