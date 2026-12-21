import { useState } from 'react'
import { useLocation } from 'react-router-dom'
import { Heart } from 'lucide-react'
import { toast } from 'sonner'
import { useAuthStore } from '@/stores/authStore'
import { useFavoritesStore } from '@/stores/favoritesStore'
import { useDeviceSavesStore } from '@/stores/deviceSavesStore'
import { isAccountReady } from '@/lib/accountReady'
import { favoritesService } from '@/services/favoritesService'
import { Spinner } from '@/app/components/ui'
import { useEntrarStore } from '@/app/features/entrar/entrarStore'
import { useCapabilitySwitchState } from '@/lib/capabilitySwitches'
import { GUARDADOS_SWITCH } from '@/app/features/guardados/guardadosModel'
import { rememberPendingSave, saveGateOpener, useSaveGuestState } from '@/app/features/saveGuest/saveGuest'

interface SaveButtonProps {
  listingId: string
  className?: string
  /** 'card': white heart on a dark circle, over a photo. 'plain': just the
   *  heart — faded red outline, full red once saved — on a white card (the
   *  slim map card; Jerson, 2026-10-25). 'page': the labelled button.
   *  'photo' (WEB-CARD, K20): the one listing card's heart — a 38 px white
   *  circle on the photo, saved = filled Pacific Green. */
  variant?: 'card' | 'plain' | 'page' | 'photo'
  /** DISC-33: a saved heart is brand green (the drawn Guardados), not red. */
  savedTone?: 'green'
}

// One Guardados, the app's store (ADR-046 #1): an empty heart saves and a full
// heart un-saves, in one tap, like the app. No named lists.
// The app's toast with an action stays 8 s (oqupa_toast.dart snackBarWithAction).
const UNDO_TOAST_MS = 8000

export default function SaveButton({ listingId, className = '', variant = 'card', savedTone }: SaveButtonProps) {
  const authUser = useAuthStore((s) => s.firebaseUser)
  // Until the account is fully set up, hearts save in the browser; the saves
  // move in when it is ready (hostile review 2026-10-25).
  const ready = useAuthStore((s) => isAccountReady(s.firebaseUser, s.user))
  // ONB-02b (switch webSaveGuest): saving needs an account, and any account
  // saves in Guardados — no more saves in the browser (concept C61, C62).
  const saveGuestState = useSaveGuestState()
  const saveGuest = saveGuestState === true
  const firebaseUser = ready || saveGuest ? authUser : null
  const location = useLocation()
  const deviceIds = useDeviceSavesStore((s) => s.ids)
  const toggleDeviceSave = useDeviceSavesStore((s) => s.toggle)
  const savedIds = useFavoritesStore((s) => s.ids)
  const arrived = useFavoritesStore((s) => !!authUser && s.loadedUid === authUser.uid)
  const loadFailed = useFavoritesStore((s) => s.loadFailed === true)
  const [busy, setBusy] = useState(false)
  // DISC-33 (switch guardadosWeb): taking a house out of Guardados offers Deshacer.
  const undoOn = useCapabilitySwitchState(GUARDADOS_SWITCH) === true

  // Someone mid set-up may already have saves in the account from before: a
  // listing there shows saved, and its heart un-saves it there (re-review).
  const inAccount = !!authUser && savedIds.includes(listingId)
  const inDevice = deviceIds.includes(listingId)
  const saved = firebaseUser ? inAccount : inDevice || inAccount

  async function unsave(uid: string) {
    setBusy(true)
    try {
      await favoritesService.remove(uid, listingId)
      // The app's words (favorites_bloc).
      if (undoOn) {
        toast.success('Quitado de Guardados', {
          duration: UNDO_TOAST_MS, // sonner pauses it while hovered or focused
          action: { label: 'Deshacer', onClick: () => { void favoritesService.add(uid, listingId).catch(() => toast.error('No se pudo guardar')) } },
        })
      } else toast.success('Quitado de Guardados')
    } catch {
      toast.error('No se pudo quitar de Guardados. Vuelve a intentarlo.')
    } finally {
      setBusy(false)
    }
  }

  async function handleClick(e: React.MouseEvent) {
    e.preventDefault()
    e.stopPropagation()

    // A visitor (or an account mid set-up): the heart saves and un-saves in
    // this browser. The card after the third save is for visitors only.
    if (!firebaseUser) {
      // ONB-02b: a guest's empty heart asks her to sign in first («Entra para
      // guardar»); the house is saved after sign-in (SaveGuestHost). A house
      // saved in this browser before the change still un-saves there.
      // Before the switches are read, a guest's tap waits (no guess either way).
      if (!authUser && saveGuestState === 'loading') return
      if (saveGuest && !inDevice) {
        const here = location.pathname + location.search + location.hash
        rememberPendingSave(listingId, here)
        useEntrarStore.getState().openEntrar(saveGateOpener(here))
        return
      }
      if (authUser && inAccount && !inDevice) {
        await unsave(authUser.uid)
        return
      }
      toggleDeviceSave(listingId, { canNudge: !authUser })
      return
    }

    // Guardados has not arrived yet: wait rather than guess.
    if (!arrived) {
      // The read failed: say so instead of doing nothing (audit 2026-11-02).
      if (loadFailed) toast.error('No pudimos cargar tus guardados. Vuelve a intentarlo.')
      return
    }

    if (saved) {
      await unsave(firebaseUser.uid)
      return
    }

    setBusy(true)
    try {
      await favoritesService.add(firebaseUser.uid, listingId)
      // "Guardado" on every save, as in the app (audit 2026-11-02).
      toast.success('Guardado')
    } catch {
      toast.error('No se pudo guardar')
    } finally {
      setBusy(false)
    }
  }

  return (
    <button
      onClick={handleClick}
      disabled={busy}
      aria-label={saved ? 'Quitar de Guardados' : 'Guardar propiedad'}
      aria-pressed={saved}
      className={
        variant === 'page'
          ? `inline-flex items-center gap-1.5 rounded-full border px-4 py-1.5 font-sans text-sm font-medium uppercase tracking-wide transition-colors hover:bg-black/5 ${
              saved ? 'border-error/30 text-error' : 'border-border text-text-secondary'
            } ${className}`
          : variant === 'photo'
            ? `flex size-[38px] items-center justify-center rounded-full bg-white/95 text-ink shadow-card transition-transform active:scale-90 ${className}`
          : variant === 'plain'
            ? `flex h-8 w-8 items-center justify-center rounded-full transition-transform active:scale-90 ${className}`
            : `flex h-8 w-8 items-center justify-center rounded-full bg-black/40 backdrop-blur-sm transition-colors hover:bg-black/60 ${className}`
      }
    >
      {busy ? (
        <Spinner size="sm" />
      ) : variant === 'page' ? (
        <>
          <Heart className={`h-4 w-4 ${saved ? 'fill-error text-error' : ''}`} />
          <span>{saved ? 'Guardado' : 'Guardar'}</span>
        </>
      ) : variant === 'photo' ? (
        <Heart strokeWidth={2} className={`h-[19px] w-[19px] transition-colors ${saved ? 'fill-secondary text-secondary' : 'fill-transparent text-ink'}`} />
      ) : variant === 'plain' ? (
        <Heart
          strokeWidth={2.25}
          className={`h-5 w-5 transition-colors ${
            saved ? (savedTone === 'green' ? 'fill-secondary text-secondary' : 'fill-error text-error') : 'fill-transparent text-error/60'
          }`}
        />
      ) : (
        <Heart
          className={`h-4 w-4 transition-colors ${
            saved ? 'fill-error text-error' : 'fill-transparent text-white'
          }`}
        />
      )}
    </button>
  )
}
