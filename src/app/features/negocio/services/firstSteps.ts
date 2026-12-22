// NEG-28 — what «Primeros pasos» needs besides the team and the listings Resumen already reads: whether the page has
// its cover, the page address, and whether any group exists. A failed read is «not done» / unknown, never an error.
import { listGroups } from './groupsService'
import { newIdempotencyKey } from '@/app/features/inmobiliaria/services/membershipService'
import type { FirstStepFlags } from '../components/PrimerosPasos'

export async function readFirstStepFlags(inmId: string): Promise<FirstStepFlags> {
  const page = (async () => {
    try {
      const [{ doc, getDoc }, { db }] = await Promise.all([import('firebase/firestore'), import('@/lib/firebase')])
      const snap = await getDoc(doc(db, 'inmobiliarias', inmId))
      const d = snap.exists() ? (snap.data() as Record<string, unknown>) : {}
      return {
        cover: typeof d.coverKey === 'string' && d.coverKey.length > 0,
        slug: typeof d.slug === 'string' && /^[a-z0-9-]{1,80}$/.test(d.slug) ? d.slug : null,
      }
    } catch {
      return { cover: false, slug: null }
    }
  })()
  const groups = listGroups(inmId, newIdempotencyKey()).then((o) => o.ok && o.groups.length > 0).catch(() => false)
  const [p, g] = await Promise.all([page, groups])
  return { cover: p.cover, slug: p.slug, groups: g }
}
