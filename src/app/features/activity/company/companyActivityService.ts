// ACT-CO — reading the company rows of Actividad (platform spec 05 §1.2).
//
// Two queries, each exactly what the rules allow (a query the rules cannot
// prove is refused as a whole):
//   own   inmId == X AND actor.uid == <uid>              — any active member:
//         the rows SHE made, nothing of a colleague's (the rules check the
//         actor, so a row that merely names her in `visibleTo` is never hers).
//   team  inmId == X                                      — an active ADMIN
//         of X only; everyone else is refused.
// Needs the composite indexes (inmId, actor.uid, at) and (inmId, at)
// (firestore.indexes.json in the platform repo).
import { collection, getDocs, limit, orderBy, query, where } from 'firebase/firestore'
import { db } from '@/lib/firebase'
import { companyEventFromDoc, type CompanyEvent } from './companyEvents'

export const COMPANY_ACTIVITY_PAGE = 100

const read = (snap: { docs: { id: string; data: () => unknown }[] }): CompanyEvent[] =>
  snap.docs.map((d) => companyEventFromDoc(d.id, d.data())).filter((e): e is CompanyEvent => e !== null)

/** What this person changed in the inmobiliaria's listings, newest first. */
export async function fetchMyCompanyActivity(inmId: string, uid: string): Promise<CompanyEvent[]> {
  if (!inmId || !uid) throw new Error('fetchMyCompanyActivity needs the inmobiliaria and the signed-in person')
  // Also kept here: a row whose actor is not her is never shown as hers.
  return (read(await getDocs(query(
    collection(db, 'activity'),
    where('inmId', '==', inmId),
    where('actor.uid', '==', uid),
    orderBy('at', 'desc'),
    limit(COMPANY_ACTIVITY_PAGE),
  )))).filter((e) => e.actorUid === uid)
}

/** Everything the team changed (administradora only), newest first. */
export async function fetchTeamCompanyActivity(inmId: string): Promise<CompanyEvent[]> {
  if (!inmId) throw new Error('fetchTeamCompanyActivity needs the inmobiliaria')
  return read(await getDocs(query(
    collection(db, 'activity'),
    where('inmId', '==', inmId),
    orderBy('at', 'desc'),
    limit(COMPANY_ACTIVITY_PAGE),
  )))
}
