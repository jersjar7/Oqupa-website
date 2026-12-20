// PRO-16 — what «Tu perfil y QR» changes, the way the app does (PRO-01, PRO-01b):
//   saveAsesorAbout   «Sobre mí» through the server only (users.aboutMe is the
//                     server's alone — the rules refuse it from any client);
//   users/{uid}       his name and the districts he works in (`name`,
//                     `realtorServiceZones`, as codes), the two keys the owner
//                     may already write; the server rebuilds the profile.
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore'
import { getFunctions, httpsCallable } from 'firebase/functions'
import { db } from '@/lib/firebase'
import { authService } from '@/services/authService'
import { aboutOutcome, type AboutOutcome } from '../lib/asesorProfileLib'

const REGION = 'southamerica-east1'

export async function saveAbout(about: string): Promise<AboutOutcome> {
  try {
    const fn = httpsCallable<{ about: string }, unknown>(getFunctions(undefined, REGION), 'saveAsesorAbout')
    const { data } = await fn({ about })
    return aboutOutcome(data, null)
  } catch (e) {
    return aboutOutcome(null, e ?? new Error('failed'))
  }
}

export interface AccountChanges {
  name?: string
  zones?: string[]
}

/** Writes only what changed. Returns the name as saved (capitalised, ADR-060), or false when it failed. */
export async function saveAccount(uid: string, changes: AccountChanges): Promise<{ name?: string } | false> {
  try {
    let name: string | undefined
    if (changes.zones) {
      await updateDoc(doc(db, 'users', uid), { realtorServiceZones: changes.zones, updatedAt: serverTimestamp() })
    }
    if (changes.name !== undefined) name = await authService.updateUserName(uid, changes.name)
    return { name }
  } catch {
    return false
  }
}
