// IA-32 — the administradora's view of the company's AI rows. An active administradora may read every `activity` row of her
// inmobiliaria (rules: `inmId == X`, admin only), which is exactly this query; anyone else is refused as a whole.
import { collection, getDocs, limit, orderBy, query, where } from 'firebase/firestore'
import { db } from '@/lib/firebase'
import { activityFromDoc, type ActivityEvent } from '@/app/features/activity/lib/activityDisplay'

export const TEAM_AI_PAGE = 100

/** The team's newest rows. `activityFromDoc` reads personal rows only, so a company row is read as one (its inmobiliaria is the query's). */
export async function fetchTeamRows(inmId: string): Promise<ActivityEvent[]> {
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(inmId)) throw new Error('fetchTeamRows needs the inmobiliaria')
  const snap = await getDocs(query(collection(db, 'activity'), where('inmId', '==', inmId), orderBy('at', 'desc'), limit(TEAM_AI_PAGE)))
  return snap.docs.map((d) => activityFromDoc(d.id, { ...(d.data() as object), inmId: null })).filter((e): e is ActivityEvent => e !== null)
}
