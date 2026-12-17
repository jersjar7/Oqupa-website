// PLN-03 — closing and reopening an inmobiliaria through the command gateway
// (PLN-00: inmobiliaria.close / inmobiliaria.reopen, behind `inmobiliarias` +
// `inmobiliariaClose`). The server decides everything — that he is the
// titular, that nobody else is in the team, that the 30 days have not passed —
// and answers refusals in Spanish, shown as they are.
import { call, type Result } from '@/app/features/inmobiliaria/services/membershipService'
import { slugError } from '@/app/features/inmobiliaria/lib/pageAddress'

const text = (v: unknown): string => (typeof v === 'string' ? v : '')
const count = (v: unknown): number => (typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : 0)
const ID = /^[A-Za-z0-9]{1,120}$/

/** inmobiliaria.close, in the company account. */
export async function closeInmobiliaria(inmId: string, idempotencyKey: string): Promise<Result<{ name: string; returned: number; reopenUntilWords: string }>> {
  const out = await call({
    command: 'inmobiliaria.close',
    accountKey: `inm_${inmId}`,
    target: { kind: 'inmobiliaria', id: inmId },
    args: {},
    idempotencyKey,
  })
  if (!out.ok) return out
  return { ok: true, name: text(out.data.name), returned: count(out.data.returned), reopenUntilWords: text(out.data.reopenUntilWords) }
}

/** inmobiliaria.reopen, from his own (personal) account. */
export async function reopenInmobiliaria(uid: string, inmId: string, idempotencyKey: string): Promise<Result<{ name: string }>> {
  const out = await call({
    command: 'inmobiliaria.reopen',
    accountKey: uid,
    target: { kind: 'inmobiliaria', id: inmId },
    args: {},
    idempotencyKey,
  })
  return out.ok ? { ok: true, name: text(out.data.name) } : out
}

async function readInm(inmId: string): Promise<Record<string, unknown> | null> {
  if (!ID.test(inmId)) return null
  try {
    const [{ doc, getDoc }, { db }] = await Promise.all([import('firebase/firestore'), import('@/lib/firebase')])
    const snap = await getDoc(doc(db, 'inmobiliarias', inmId))
    return snap.exists() ? (snap.data() as Record<string, unknown>) : null
  } catch {
    return null
  }
}

/** Its page address (oqupa.com/<slug>), or null when it has none or it could not be read. */
export async function readPageSlug(inmId: string): Promise<string | null> {
  const slug = (await readInm(inmId))?.slug
  return typeof slug === 'string' && slugError(slug) === null ? slug : null
}

/** 'active', 'sin_titular', …; null when it could not be read. */
export async function readInmStatus(inmId: string): Promise<string | null> {
  const status = (await readInm(inmId))?.status
  return typeof status === 'string' ? status : null
}
