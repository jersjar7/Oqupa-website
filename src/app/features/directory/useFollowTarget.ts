// VAR-12 — Seguir on a public page, with the Directorio's own client (follow.set)
// and button. A visitor gets the sign-in window, as on the Directorio.
import { useEffect, useState } from 'react'
import { useAuthStore } from '@/stores/authStore'
import { useEntrarStore } from '@/app/features/entrar/entrarStore'
import type { DirectoryCard } from './directoryModel'
import { followKey } from './directoryModel'
import { readFollowing, setFollow } from './directoryService'

/** `kind: 'inmobiliaria'` follows `inm_<id>`; `'asesor'` follows his uid. */
export function useFollowTarget(kind: 'inmobiliaria' | 'asesor', id: string) {
  const uid = useAuthStore((s) => s.firebaseUser?.uid ?? null)
  const openEntrar = useEntrarStore((s) => s.openEntrar)
  const key = followKey({ kind, id } as DirectoryCard)
  const [following, setFollowing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<string | null>(null)

  useEffect(() => {
    if (!uid) { setFollowing(false); return }
    let live = true
    void readFollowing(uid).then((k) => { if (live) setFollowing(k.has(key)) })
    return () => { live = false }
  }, [uid, key])

  const toggle = async () => {
    if (!uid) { openEntrar(); return }
    const was = following
    setBusy(true); setNote(null); setFollowing(!was)
    const out = await setFollow(uid, { kind, id } as DirectoryCard, !was)
    if (!out.ok) { setFollowing(was); setNote(out.message) }
    setBusy(false)
  }
  return { following, busy, note, toggle: () => void toggle() }
}
