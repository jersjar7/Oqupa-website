import { useCallback } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { invalidateListingQueries } from '@/lib/listingQueries'

/** After a choice or a stop: the listing, Mis propiedades and the offers read again. */
export function useAsesorRefresh(listingId: string) {
  const queryClient = useQueryClient()
  return useCallback(() => {
    void invalidateListingQueries(queryClient, listingId)
    void queryClient.invalidateQueries({ queryKey: ['leads'] })
  }, [queryClient, listingId])
}
