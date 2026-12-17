// PRO-12 — the website edits the profile photo as drawn (concept C68–C73,
// L93) behind the same switch as the app (PRO-02): `profilePhoto` in
// config/capabilities, on only when literally `true`. Off, nothing changes.
import { useCapabilitySwitch, useCapabilitySwitchState } from '@/lib/capabilitySwitches'
import type { User } from '@/types/user'

export const PROFILE_PHOTO_SWITCH = 'profilePhoto'

/** «Nombre y foto», under Ajustes · Cuenta (C67), where the photo is changed. */
export const NOMBRE_Y_FOTO = '/ajustes/nombre-y-foto'

export function useProfilePhotoSwitch(): boolean {
  return useCapabilitySwitch(PROFILE_PHOTO_SWITCH)
}

export function useProfilePhotoSwitchState(): boolean | 'loading' {
  return useCapabilitySwitchState(PROFILE_PHOTO_SWITCH)
}

/**
 * The account's own photo: the R2 key the app and the website save, else the
 * old photoUrl — the rule every other reader follows (the app's converter,
 * owner-identity.js, agent-profiles.js). Off, the website keeps reading only
 * photoUrl, as before.
 */
export function ownPhotoRef(user: Pick<User, 'photoKey' | 'photoUrl'> | null | undefined, on: boolean): string | undefined {
  if (!user) return undefined
  if (!on) return user.photoUrl || undefined
  return user.photoKey || user.photoUrl || undefined
}

export function useOwnPhotoRef(user: Pick<User, 'photoKey' | 'photoUrl'> | null | undefined): string | undefined {
  return ownPhotoRef(user, useProfilePhotoSwitch())
}
