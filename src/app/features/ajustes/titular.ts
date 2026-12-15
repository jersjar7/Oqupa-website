import { useEffect, useState } from 'react'
import { useAuthStore } from '@/stores/authStore'
import type { AccountContext } from '@/app/features/account/accountContext'

/**
 * Whether the signed-in person is the titular of her inmobiliaria
 * (`inmobiliarias/{id}.holderUid`, readable by its members). Only an admin
 * can be titular, so nobody else is asked. 'loading' until read; a failed read
 * is 'unknown', never false (review round 1, M3): the deletion window then
 * says the hand-over rule as a condition.
 */
export type Titular = boolean | 'loading' | 'unknown'

export function useIsTitular(ctx: AccountContext | null): Titular {
  const uid = useAuthStore().firebaseUser?.uid ?? null
  const inmId = ctx?.kind === 'member' && ctx.role === 'admin' ? ctx.inmId : null
  const [read, setRead] = useState<{ key: string; v: boolean | 'unknown' } | null>(null)
  const key = `${uid}/${inmId}`
  useEffect(() => {
    if (!inmId || !uid) return
    let live = true
    void (async () => {
      try {
        const [{ doc, getDoc }, { db }] = await Promise.all([import('firebase/firestore'), import('@/lib/firebase')])
        const snap = await getDoc(doc(db, 'inmobiliarias', inmId))
        if (live) setRead({ key, v: snap.exists() && snap.data()?.holderUid === uid })
      } catch {
        if (live) setRead({ key, v: 'unknown' })
      }
    })()
    return () => { live = false }
  }, [inmId, uid, key])
  if (!inmId || !uid) return false
  return read && read.key === key ? read.v : 'loading'
}
