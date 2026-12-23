// F-03b — data for the plain Actividad list.
import { useQueries, useQuery } from '@tanstack/react-query'
import { firestoreService } from '@/services/firestoreService'
import { PROPERTY_TYPE_LABELS } from '@/types/enums'
import { fetchMyActivity } from '../services/activityService'
import type { ActivityEvent } from '../lib/activityDisplay'

/** The person's own personal rows. Off until `enabled` (the page's switch). */
export function useMyActivity(uid: string | null | undefined, enabled: boolean) {
  return useQuery({
    queryKey: ['activity', 'mine', uid],
    queryFn: () => fetchMyActivity(uid!),
    enabled: enabled && !!uid,
    // A refusal by the rules will not change on its own; do not hammer them.
    retry: (count, err) => !['permission-denied', 'failed-precondition'].includes((err as { code?: string } | null)?.code ?? '') && count < 2,
    staleTime: 30 * 1000,
  })
}

export interface ListingName {
  label: string
  /** False when the listing is gone (deleted) — named, not linked. */
  found: boolean
}

/**
 * "Casa en Castilla" for each listing the rows mention. Listings and
 * properties are world-readable, so this reads them like any visitor. While
 * loading the row says "Cargando…"; if a read fails, just "Publicación".
 */
export function useListingNames(events: { target: ActivityEvent['target'] }[] | undefined): Record<string, ListingName> {
  const ids = [...new Set((events ?? []).filter((e) => e.target?.kind === 'listing').map((e) => e.target!.id))]
  const results = useQueries({
    queries: ids.map((id) => ({
      queryKey: ['activity', 'listingName', id],
      queryFn: () => firestoreService.getListingWithProperty(id),
      staleTime: 5 * 60 * 1000,
      retry: 1,
    })),
  })
  const out: Record<string, ListingName> = {}
  ids.forEach((id, i) => {
    const r = results[i]
    if (!r || r.isPending) {
      out[id] = { label: 'Cargando…', found: false }
    } else if (r.isError) {
      out[id] = { label: 'Publicación', found: false }
    } else if (!r.data) {
      out[id] = { label: 'Publicación que ya no existe', found: false }
    } else {
      const { property } = r.data
      const type = PROPERTY_TYPE_LABELS[property.propertyType] ?? 'Publicación'
      const place = property.location?.distrito
      out[id] = { label: place ? `${type} en ${place}` : type, found: true }
    }
  })
  return out
}
