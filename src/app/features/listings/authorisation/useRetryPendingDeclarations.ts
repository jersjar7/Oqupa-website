// LST-04 — sends, silently, a declaration this browser could not deliver
// (two failures, or the tab closed mid-call). Used by Mi panel and the
// publish page, once when the page opens. Only with the switch on: off, the
// server refuses anyway. Everything is loaded lazily, so a page that uses
// this pulls in no Firebase until it runs, and nothing here can break it.
import { useEffect } from 'react'
import { LISTING_AUTHORISATION_SWITCH } from './listingAuthorisation'

export async function retryPendingForSignedInPerson(): Promise<void> {
  try {
    const [{ useAuthStore }, svc] = await Promise.all([import('@/stores/authStore'), import('./authorisationService')])
    const uid = useAuthStore.getState().user?.id
    if (!uid || svc.pendingDeclarations(uid).length === 0) return
    const { isSwitchOn, readCapabilitySwitches } = await import('@/lib/capabilitySwitches')
    if (!isSwitchOn(await readCapabilitySwitches(), LISTING_AUTHORISATION_SWITCH)) return
    await svc.retryPendingDeclarations(uid)
  } catch {
    // Silent by design: the next visit tries again.
  }
}

export function useRetryPendingDeclarations() {
  useEffect(() => {
    void retryPendingForSignedInPerson()
  }, [])
}
