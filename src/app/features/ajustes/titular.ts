import { useEffect, useState } from 'react'
import { useAuthStore } from '@/stores/authStore'
import type { AccountContext } from '@/app/features/account/accountContext'

/**
 * Whether the signed-in person is the titular of her inmobiliaria
 * (`inmobiliarias/{id}.holderUid`, readable by its members). Only an admin
 * can be titular, so nobody else is asked. A failed read answers false: the
 * deletion window then shows the ordinary lines, and the server decides.
 */
export function useIsTitular(ctx: AccountContext | null): boolean {
  const uid = useAuthStore().firebaseUser?.uid ?? null
  const inmId = ctx?.kind === 'member' && ctx.role === 'admin' ? ctx.inmId : null
  const [titular, setTitular] = useState(false)
  useEffect(() => {
    setTitular(false)
    if (!inmId || !uid) return
    let live = true
    void (async () => {
      try {
        const [{ doc, getDoc }, { db }] = await Promise.all([import('firebase/firestore'), import('@/lib/firebase')])
        const snap = await getDoc(doc(db, 'inmobiliarias', inmId))
        if (live) setTitular(snap.exists() && snap.data()?.holderUid === uid)
      } catch {
        // Unknown: the ordinary lines.
      }
    })()
    return () => { live = false }
  }, [inmId, uid])
  return titular
}
