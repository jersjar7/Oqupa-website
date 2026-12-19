// ONB-02b — the one place a guest's ♡ is saved after sign-in. Every way in
// (Google, Apple, «Usar mi correo», a new account, the account steps) ends by
// closing the Entrar window with how it closed; this host listens for that,
// and once the account's Guardados has arrived it saves the house — adding
// only, never un-saving — and, if she left the page to sign in, brings the
// house's card back into view on the page she came back to.
import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { toast } from 'sonner'
import { useAuthStore } from '@/stores/authStore'
import { useFavoritesStore } from '@/stores/favoritesStore'
import { favoritesService } from '@/services/favoritesService'
import { accountCreation } from '@/lib/accountCreation'
import { useEntrarStore } from '@/app/features/entrar/entrarStore'
import {
  PENDING_SAVE_TTL_MS,
  armPendingSave,
  clearPendingSave,
  isSignInPath,
  outcomeOfClose,
  readPendingSave,
  runPendingSave,
  useSaveGuest,
} from './saveGuest'

/** How long to look for the card while the list is still loading. */
const SCROLL_TRIES = 20
const SCROLL_EVERY_MS = 250

function cardOf(listingId: string): HTMLElement | null {
  const cards = document.querySelectorAll<HTMLElement>('[data-listing-id]')
  for (const card of cards) if (card.getAttribute('data-listing-id') === listingId) return card
  return null
}

export default function SaveGuestHost() {
  const on = useSaveGuest()
  const uid = useAuthStore((s) => s.firebaseUser?.uid ?? null)
  const loadedUid = useFavoritesStore((s) => s.loadedUid)
  const savedIds = useFavoritesStore((s) => s.ids)
  const location = useLocation()
  const here = location.pathname + location.search + location.hash
  const running = useRef(false)
  const [armedAt, setArmedAt] = useState(0)
  const [bringBack, setBringBack] = useState<{ listingId: string; returnTo: string; at: number } | null>(null)

  // A page loaded with an ask whose window never closed (reloaded, or the tab
  // restored, mid-ask): that is not a sign-in — forget it.
  useEffect(() => {
    const p = readPendingSave()
    if (p && !p.armed) clearPendingSave()
  }, [])

  // How the «Entra para guardar» window closed decides the ask.
  useEffect(() => useEntrarStore.subscribe((state, prev) => {
    if (prev.contact?.purpose !== 'save' || !prev.isOpen) return
    if (state.isOpen) {
      // Replaced by another opener (contact, publish): this ask is over.
      if (state.contact?.purpose !== 'save') clearPendingSave()
      return
    }
    const how = state.lastClose
    if (how && how !== 'dismissed' && outcomeOfClose(how) === 'arm') {
      // Tied to the account that signed in here (none yet when she left for the sign-in page).
      armPendingSave(how, useAuthStore.getState().firebaseUser?.uid ?? null)
      setArmedAt(Date.now())
    } else {
      clearPendingSave()
    }
  }), [])

  // An ask armed by leaving to sign in waits only on the sign-in pages and on
  // its own page; wandering anywhere else drops it, so nobody who signs in
  // later in this tab gets a save they never asked for (hostile review r1 #1).
  useEffect(() => {
    const p = readPendingSave()
    if (!p || !p.armed || p.armed === 'signed-in') return
    if (isSignInPath(location.pathname) || here === p.returnTo) return
    clearPendingSave()
  }, [location.pathname, here])

  // The save, once: signed in, the window closed by a sign-in, Guardados arrived.
  useEffect(() => {
    if (!on || !uid || loadedUid !== uid || running.current) return
    const p = readPendingSave()
    if (!p || !p.armed) return
    // Asked by another account in this tab: never saved here.
    if (p.uid && p.uid !== uid) {
      clearPendingSave()
      return
    }
    // A new account still being made (terms, profile): wait for it to finish.
    if (accountCreation.isInFlight()) return
    running.current = true
    // One ask, one save: forgotten before the write, so nothing repeats it.
    clearPendingSave()
    void runPendingSave({ uid, listingId: p.listingId, savedIds, service: favoritesService })
      .then((result) => {
        if (result === 'failed') {
          toast.error('No se pudo guardar')
          return
        }
        // The app's word on every save; an already-saved house is in Guardados too.
        toast.success('Guardado')
        if (p.armed !== 'signed-in') setBringBack({ listingId: p.listingId, returnTo: p.returnTo, at: Date.now() })
      })
      .finally(() => {
        running.current = false
      })
  }, [on, uid, loadedUid, savedIds, armedAt])

  // Back on the page she left to sign in: the house's card in view (the map
  // keeps its own view; a listing page is the house itself).
  useEffect(() => {
    if (!bringBack) return
    if (Date.now() - bringBack.at > PENDING_SAVE_TTL_MS) {
      setBringBack(null)
      return
    }
    if (here !== bringBack.returnTo) return
    let tries = 0
    let timer: ReturnType<typeof setTimeout> | undefined
    const look = () => {
      const card = cardOf(bringBack.listingId)
      if (card) {
        card.scrollIntoView?.({ block: 'center' })
        setBringBack(null)
        return
      }
      tries += 1
      if (tries < SCROLL_TRIES) timer = setTimeout(look, SCROLL_EVERY_MS)
      else setBringBack(null)
    }
    look()
    return () => clearTimeout(timer)
  }, [bringBack, here])

  return null
}
