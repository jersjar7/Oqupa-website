// PRO-12 — Ajustes · «Nombre y foto» (C67), the page behind «Cambiar foto»
// on Ajustes: the photo row and its states (C68–C73, L93). The four DNI name
// fields drawn under the photo are ACC-18's and join this card when it is
// built; until then the name is still changed where it always was.
//
// Behind `profilePhoto` (and `webAccount`, which owns Ajustes): off, this
// address goes back to Ajustes (or Mi perfil), exactly as before.
import { useCallback, useMemo } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useAuthStore } from '@/stores/authStore'
import { Spinner } from '@/app/components/ui'
import BackLink from '@/app/components/ui/BackLink'
import { useWebAccountState } from '@/app/features/entrar/webAccount'
import AjustesShell from '@/app/features/ajustes/AjustesShell'
import ProfilePhotoEditor from './ProfilePhotoEditor'
import { createProfilePhotoGateway } from './profilePhotoService'
import { ownPhotoRef, useProfilePhotoSwitchState } from './profilePhotoSwitch'
import { PHOTO_WORDS as W } from './profilePhotoWords'

export default function NombreYFotoPage() {
  const web = useWebAccountState()
  const on = useProfilePhotoSwitchState()
  const { firebaseUser, user, isInitialized, isLoading, setUser } = useAuthStore()
  const location = useLocation()
  const uid = firebaseUser?.uid
  const gateway = useMemo(() => (uid ? createProfilePhotoGateway(uid) : null), [uid])

  // The header, the side menu and Ajustes show the new photo at once.
  const onSaved = useCallback((photoKey: string | null) => {
    const current = useAuthStore.getState().user
    if (!current || current.id !== uid) return
    setUser(photoKey ? { ...current, photoKey } : { ...current, photoKey: undefined, photoUrl: undefined })
  }, [uid, setUser])

  if (web === false) return <Navigate to="/app/profile" replace />
  if (on === false) return <Navigate to="/ajustes" replace />
  if (web === 'loading' || on === 'loading' || !isInitialized || isLoading) {
    return <div className="flex min-h-[50vh] items-center justify-center"><Spinner size="lg" /></div>
  }
  if (!firebaseUser) return <Navigate to="/app/login" state={{ from: location }} replace />
  if (!user) return <Navigate to="/app/verify" replace />
  // An unfinished account finishes its steps first, as on Ajustes.
  if (!firebaseUser.emailVerified || !user.name?.trim()) return <Navigate to="/app/verify" replace />
  if (!gateway) return null

  const name = user.name?.trim() || user.email

  return (
    <AjustesShell activeTo="/ajustes">
      <BackLink to="/ajustes">{W.back}</BackLink>
      <h2 className="mt-2.5 font-serif text-[22px] font-normal text-ink">{W.pageTitle}</h2>
      <div className="mt-3.5 w-full max-w-[640px] rounded-2xl border border-border bg-white p-5 shadow-card sm:p-6">
        <ProfilePhotoEditor
          key={uid}
          name={name}
          photoKey={ownPhotoRef(user, true)}
          gateway={gateway}
          onSaved={onSaved}
        />
      </div>
    </AjustesShell>
  )
}
