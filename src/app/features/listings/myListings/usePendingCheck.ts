// PUB-21b — «¿Sigue disponible?» as a card in Mis propiedades (concept E18
// w-stillavail). The question is the server's sharedHouseCheck notice (LST-03)
// in her own notifications (rules: her own records only); the answer is the
// listing's `availabilityConfirmedAt`, written by every channel. Read once a
// minute at most, only with `sharedHouses` on and a listing on a house.
import { useQuery } from '@tanstack/react-query'
import { collection, getDocs, limit, query, where } from 'firebase/firestore'
import { db } from '@/lib/firebase'
import { useCapabilitySwitch } from '@/lib/capabilitySwitches'
import { parseNotification } from '@/app/features/notifications/notificationsService'
import type { Listing } from '@/types/listing'
import { pendingCheck } from './sharedLines'

const MAX_NOTICES = 20

async function readCheckNotices(uid: string) {
  // One equality filter: no composite index; sorted here.
  const snap = await getDocs(query(collection(db, 'users', uid, 'notifications'), where('type', '==', 'sharedHouseCheck'), limit(MAX_NOTICES)))
  return snap.docs.map((d) => parseNotification(d.id, d.data() as Record<string, unknown>))
}

/** The listing whose question waits for her, or null. */
export function usePendingCheck(uid: string | undefined, listings: Listing[]): string | null {
  const on = useCapabilitySwitch('sharedHouses')
  const any = listings.some((l) => !!l.houseId)
  const q = useQuery({
    queryKey: ['sharedHouseChecks', uid],
    queryFn: () => readCheckNotices(uid!),
    enabled: on && !!uid && any,
    staleTime: 60_000,
    retry: false,
  })
  if (!on || !q.data) return null
  return pendingCheck(listings.map((l) => ({
    id: l.id, status: l.status, availability: l.availability, operationType: l.operationType, availabilityConfirmedAt: l.availabilityConfirmedAt,
  })), q.data)
}
