// DISC-11, hostile review round 2: a number confirmed by SMS whose profile
// save did not finish is remembered in this browser, so the next visit to
// Ajustes finishes it without a new code. Kept only while Firebase still
// holds that number and the profile does not.
export interface PendingPhoneSave {
  e164: string
  /** The profile's "confirmed" mark is missing too. */
  mark: boolean
}

const key = (uid: string) => `oqupa.pendingPhoneSave.${uid}`

export function rememberPhoneSave(uid: string, p: PendingPhoneSave) {
  try { localStorage.setItem(key(uid), JSON.stringify(p)) } catch { /* private window */ }
}

export function forgetPhoneSave(uid: string) {
  try { localStorage.removeItem(key(uid)) } catch { /* private window */ }
}

export function pendingPhoneSave(uid: string, linked: string | null, profileNumber: string | undefined): PendingPhoneSave | null {
  let p: PendingPhoneSave | null = null
  try {
    const raw = localStorage.getItem(key(uid))
    const v = raw ? JSON.parse(raw) : null
    if (v && typeof v.e164 === 'string' && /^\+51 ?9\d{8}$/.test(v.e164)) p = { e164: v.e164, mark: v.mark === true }
  } catch { /* unreadable: nothing pending */ }
  if (!p) return null
  if (linked !== p.e164 || profileNumber === p.e164) {
    forgetPhoneSave(uid)
    return null
  }
  return p
}
