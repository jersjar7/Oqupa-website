// F-03b — reading a person's own Actividad rows (platform spec 05 §1.2).
//
// The rules open `activity` to a client only for PERSONAL rows the reader is
// in (`inmId == null`, `auth.uid in visibleTo`) and only while the
// `activityRead` rules flag is on (config/rulesFlags; off on production until
// PROD-2). Firestore refuses a query as a whole unless its filters guarantee
// every row passes, so this query asks exactly that and nothing wider.
// Needs the composite index activity: inmId ASC, visibleTo CONTAINS, at DESC
// (firestore.indexes.json in the platform repo).
import { collection, getDocs, limit, orderBy, query, where } from 'firebase/firestore'
import { db } from '@/lib/firebase'
import { activityFromDoc, type ActivityEvent } from '../lib/activityDisplay'

export const ACTIVITY_PAGE_SIZE = 50

/** The newest personal rows the person may read, newest first. */
export async function fetchMyActivity(uid: string): Promise<ActivityEvent[]> {
  if (!uid) throw new Error('fetchMyActivity needs the signed-in person')
  const q = query(
    collection(db, 'activity'),
    where('inmId', '==', null),
    where('visibleTo', 'array-contains', uid),
    orderBy('at', 'desc'),
    limit(ACTIVITY_PAGE_SIZE),
  )
  const snap = await getDocs(q)
  return snap.docs
    .map((d) => activityFromDoc(d.id, d.data()))
    .filter((e): e is ActivityEvent => e !== null)
}
