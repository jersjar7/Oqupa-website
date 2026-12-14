// ASI-15 — is the person signed in an admin of an inmobiliaria? Only to show
// or hide Equipo and Uso; the server decides every read and change (AS-11:
// only an active admin, in the company's own account). His lock
// (personMemberships/{uid}) names his company; his own membership says his
// role. Both are his to read under the rules (`inmobiliariasRead` flag). Any
// failure reads as "not an admin": the tabs stay hidden, nothing breaks.
import { useEffect, useState } from 'react'
import { useAuthStore } from '@/stores/authStore'

export interface TeamAccess {
  inmId: string
  admin: boolean
}

const ID = /^[A-Za-z0-9_-]{1,128}$/
const cache = new Map<string, Promise<TeamAccess | null>>()

async function read(uid: string): Promise<TeamAccess | null> {
  try {
    // Loaded when first asked: the tabs that ask are on pages that may not use Firestore yet.
    const [{ doc, getDoc }, { db }] = await Promise.all([import('firebase/firestore'), import('@/lib/firebase')])
    const lock = await getDoc(doc(db, 'personMemberships', uid))
    const inmId = lock.exists() ? (lock.data() as Record<string, unknown>).activeInmId : null
    if (typeof inmId !== 'string' || !ID.test(inmId)) return null
    const m = await getDoc(doc(db, 'memberships', `${inmId}_${uid}`))
    const data = m.exists() ? (m.data() as Record<string, unknown>) : null
    if (!data || data.state !== 'active' || data.inmId !== inmId) return null
    return { inmId, admin: data.role === 'admin' }
  } catch {
    // A failed read (offline, the rules flag off) is asked again on the next page, not kept.
    cache.delete(uid)
    return null
  }
}

/** Read once per uid and page load; `forget` after a failure the server reports as wrong_account. */
export function readTeamAccess(uid: string): Promise<TeamAccess | null> {
  let p = cache.get(uid)
  if (!p) {
    p = read(uid)
    cache.set(uid, p)
  }
  return p
}
export const forgetTeamAccess = (uid: string): void => { cache.delete(uid) }

/** 'loading' until known; null when he is not in a company (or it cannot be read). */
export function useTeamAccess(): TeamAccess | null | 'loading' {
  const uid = useAuthStore((s) => s.firebaseUser?.uid ?? null)
  const [access, setAccess] = useState<{ uid: string; value: TeamAccess | null } | null>(null)
  useEffect(() => {
    if (!uid) return
    let live = true
    void readTeamAccess(uid).then((value) => { if (live) setAccess({ uid, value }) })
    return () => { live = false }
  }, [uid])
  if (!uid) return null
  return access && access.uid === uid ? access.value : 'loading'
}
