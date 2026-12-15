// NEG-13 — the website's half of ADR-086: one person, one account, no
// switcher. What the person is today decides what the screens show; nothing is
// chosen or remembered.
//
//   member       her lock (personMemberships/{uid}) names an active
//                membership of an open inmobiliaria — the same reading the
//                server's account context uses (ACC-06, spec 03 §3.1.3).
//   independent  a verified asesor who is not a member.
//   person       everyone else (a buyer, a dueño directo).
//
// This only decides what is SHOWN. Every read and change is decided by the
// server and the rules (ACC-06's account context, the permission engine), so
// a wrong answer here can hide or show a link, never grant anything. A
// failed read shows the screens as they were before NEG-13.
//
// Behind the `inmobiliarias` server switch (off on production): off, nothing
// here is read and every screen is exactly as before NEG-13.
import { useEffect, useState } from 'react'
import { useAuthStore } from '@/stores/authStore'
import { useCapabilitySwitch } from '@/lib/capabilitySwitches'
import { useLocation } from 'react-router-dom'
import { thumbnail } from '@/lib/imageUrl'

export const ACCOUNT_SWITCH = 'inmobiliarias'

export type MemberRole = 'admin' | 'asesor'

export interface Membership {
  inmId: string
  inmName: string
  logoKey: string | null
  role: MemberRole
}

export type AccountContext =
  | ({ kind: 'member' } & Membership)
  | { kind: 'independent' }
  | { kind: 'person' }

/** The inmobiliaria statuses whose members still work in it (spec 03 §3.1.5). */
const OPEN = new Set(['active', 'sin_titular'])

/**
 * Masculine generic, as the product already says "Asesor independiente" for
 * everyone: the person's gender is not recorded.
 */
const ROLE_LABEL: Record<MemberRole, string> = { admin: 'Administrador', asesor: 'Asesor' }
export const INDEPENDENT_LABEL = 'Asesor independiente'

export function deriveAccountContext(m: Membership | null, isVerifiedRealtor: boolean): AccountContext {
  if (m) return { kind: 'member', ...m }
  return isVerifiedRealtor ? { kind: 'independent' } : { kind: 'person' }
}

export const hasNegocio = (ctx: AccountContext): boolean => ctx.kind !== 'person'

export interface AccountHeaderInfo {
  name: string
  role: string
  logoUrl?: string
  /** The asesor's own photo (round), not an inmobiliaria logo (square). */
  personal: boolean
}

/** The top of the Negocio side menu; null for a person with no Negocio. */
export function accountHeader(ctx: AccountContext, person: { name: string; photoUrl?: string }): AccountHeaderInfo | null {
  if (ctx.kind === 'member') {
    return { name: ctx.inmName, role: ROLE_LABEL[ctx.role], logoUrl: ctx.logoKey ? thumbnail(ctx.logoKey) : undefined, personal: false }
  }
  if (ctx.kind === 'independent') {
    const name = person.name.trim()
    // A blank name (an Apple account that hid it) is never a nameless header.
    return name ? { name, role: INDEPENDENT_LABEL, logoUrl: person.photoUrl, personal: true } : null
  }
  return null
}

/** The line under her name in the avatar menu. */
export function personSubtitle(ctx: AccountContext): string | undefined {
  if (ctx.kind === 'member') return `${ROLE_LABEL[ctx.role]} de ${ctx.inmName}`
  if (ctx.kind === 'independent') return INDEPENDENT_LABEL
  return undefined
}

// The server's lock id rule (functions/lib/account-context.js LOCK_INM_ID_RE).
const ID = /^[A-Za-z0-9]{1,120}$/

/**
 * Her active membership of an open inmobiliaria; null when she has none;
 * 'error' when it could not be read (offline, the `inmobiliariasRead` rules
 * flag off, auth not ready) — then the screens stay as they were, never
 * claiming she is independent.
 *
 * Read fresh every time (no answer is kept between pages): she may have just
 * created or joined an inmobiliaria, or been removed from one. The lock names
 * the company; her own membership must be active in it, as the server reads
 * it (spec 03 §3.1.3).
 */
export async function readMembership(uid: string): Promise<Membership | null | 'error'> {
  try {
    const [{ doc, getDoc }, { db }] = await Promise.all([import('firebase/firestore'), import('@/lib/firebase')])
    const lock = await getDoc(doc(db, 'personMemberships', uid))
    const inmId = lock.exists() ? (lock.data() as Record<string, unknown>).activeInmId : null
    if (typeof inmId !== 'string' || !ID.test(inmId)) return null
    let md: Record<string, unknown> | null
    try {
      const m = await getDoc(doc(db, 'memberships', `${inmId}_${uid}`))
      md = m.exists() ? (m.data() as Record<string, unknown>) : null
    } catch (err) {
      // Her lock was readable, so the rules flag is on: the rules refuse a
      // membership that does not exist (they read its uid). A stale lock —
      // she acts as herself, as on the server (03 §3.1.3).
      if ((err as { code?: unknown } | null)?.code === 'permission-denied') return null
      throw err
    }
    if (!md || md.state !== 'active' || md.inmId !== inmId || md.uid !== uid) return null
    const snap = await getDoc(doc(db, 'inmobiliarias', inmId))
    const data = snap.exists() ? (snap.data() as Record<string, unknown>) : null
    if (!data || typeof data.status !== 'string' || !OPEN.has(data.status)) return null
    const name = typeof data.name === 'string' ? data.name.trim() : ''
    if (!name) return null
    return {
      inmId,
      inmName: name,
      logoKey: typeof data.logoKey === 'string' && data.logoKey ? data.logoKey : null,
      role: md.role === 'admin' ? 'admin' : 'asesor',
    }
  } catch {
    return 'error'
  }
}

// Only one read at a time per person: the header, the side menu and a page
// asking at once share it.
const inFlight = new Map<string, Promise<Membership | null | 'error'>>()
function readShared(uid: string): Promise<Membership | null | 'error'> {
  let p = inFlight.get(uid)
  if (!p) {
    p = readMembership(uid).finally(() => inFlight.delete(uid))
    inFlight.set(uid, p)
  }
  return p
}

/**
 * `on`: the switch. `ctx`: null while off, still reading, or when the read
 * failed — callers then show what they showed before NEG-13. Read again on
 * every page change, keeping the last answer on screen meanwhile. `settled`
 * (NEG-20) and `ready` (DISC-11) are the same fact under the two names each
 * caller was written with: the first answer for this person has arrived, well or not.
 */
export function useAccountContext(): { on: boolean; ctx: AccountContext | null; settled: boolean; ready: boolean } {
  const on = useCapabilitySwitch(ACCOUNT_SWITCH)
  const { firebaseUser, user } = useAuthStore()
  const uid = firebaseUser?.uid ?? null
  const realtor = !!user?.isVerifiedRealtor
  const { pathname } = useLocation()
  const [read, setRead] = useState<{ uid: string; m: Membership | null | 'error' } | null>(null)
  useEffect(() => {
    if (!on || !uid) return
    let live = true
    void readShared(uid).then((m) => { if (live) setRead({ uid, m }) })
    return () => { live = false }
  }, [on, uid, pathname])
  if (!on) return { on, ctx: null, settled: true, ready: true }
  // Signed out: nobody's member.
  if (!uid) return { on, ctx: { kind: 'person' }, settled: true, ready: true }
  if (!read || read.uid !== uid) return { on, ctx: null, settled: false, ready: false }
  if (read.m === 'error') return { on, ctx: null, settled: true, ready: true }
  return { on, ctx: deriveAccountContext(read.m, realtor), settled: true, ready: true }
}
