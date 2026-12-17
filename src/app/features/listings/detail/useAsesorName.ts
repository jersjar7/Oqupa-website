// ALN-05 (w-listing-agent, concept v3.3 «Lo atiende Miguel Castro, asesor") —
// the name of the asesor who attends a listing, read from his PUBLIC profile
// (asesorProfiles/{uid}, the asesor page's own document, under the rules flag
// asesorProfilesRead). A profile that is not public, a refused read or a
// missing one answers null, and the page keeps «Lo atiende un asesor»: the
// name is never taken from anywhere that is not already public.
//
// The read is imported lazily: the listing page never loads it (nor the
// Firebase SDK through it) while the switch is off.
import { useEffect, useState } from 'react'

export function useAsesorName(uid: string | null | undefined): string | null {
  const [found, setFound] = useState<{ uid: string; name: string | null } | null>(null)
  useEffect(() => {
    if (!uid) return
    let live = true
    import('@/app/features/companyPages/services/publicPagesService')
      .then(({ publicPagesService }) => publicPagesService.getProfile(uid))
      .then((p) => { if (live) setFound({ uid, name: p?.name ?? null }) })
      .catch(() => { if (live) setFound({ uid, name: null }) })
    return () => { live = false }
  }, [uid])
  // An answer for another asesor (the listing changed) never shows.
  return uid && found?.uid === uid ? found.name : null
}
