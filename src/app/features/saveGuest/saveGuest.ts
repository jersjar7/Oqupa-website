// ONB-02b — a guest's ♡ asks them to sign in first (ADR-099 #2, concept C61 ·
// w-saveguest). The heart opens the one Entrar window with the gate's words,
// «Entra para guardar». After she signs in — Google, Apple, «Usar mi correo»
// or a new account, staying on the page or coming back from the account steps
// — the house is saved in Guardados (the app's store, ADR-046 #1) by ONE piece
// of code (SaveGuestHost), and she is on the page she was on. Closing the
// window saves nothing. A house already saved stays saved: never a toggle.
//
// Behind the `webSaveGuest` server switch (config/capabilities, off until
// written true), and only together with `webAccount` (the Entrar window it
// opens). Off, a guest's heart saves in the browser exactly as before. The
// switch decides only what is SHOWN; who may write Guardados stays with the
// rules (users/{uid}/favorites: the signed-in owner only).
//
// The ask is remembered in sessionStorage — this tab only, for 30 minutes —
// because the account steps and the email pages leave the page and come back.
import { useCapabilitySwitch, useCapabilitySwitchState } from '@/lib/capabilitySwitches'
import { isListingId } from '@/lib/listsToGuardados'
import { WEB_ACCOUNT_SWITCH } from '@/app/features/entrar/webAccount'
import type { EntrarClose, EntrarContact } from '@/app/features/entrar/entrarStore'

export const SAVE_GUEST_SWITCH = 'webSaveGuest'

/** On only with the window it opens: webAccount on too. */
export function useSaveGuest(): boolean {
  const on = useCapabilitySwitch(SAVE_GUEST_SWITCH)
  const account = useCapabilitySwitch(WEB_ACCOUNT_SWITCH)
  return on && account
}

/** The same, or 'loading' until both switches have been read: a guest's tap then does nothing rather than guess. */
export function useSaveGuestState(): boolean | 'loading' {
  const on = useCapabilitySwitchState(SAVE_GUEST_SWITCH)
  const account = useCapabilitySwitchState(WEB_ACCOUNT_SWITCH)
  if (on === false || account === false) return false
  if (on === 'loading' || account === 'loading') return 'loading'
  return true
}

/** The approved words (Jerson, ADR-099 #2; concept C61). */
export const SAVE_GATE = {
  title: 'Entra para guardar',
  // As the website's drawing words it (w21_bA.js); the app's says «en la app y en la web».
  body: 'Así tus guardados te esperan en la web y en la app.',
} as const

export function saveGateOpener(returnTo: string): EntrarContact {
  return { ...SAVE_GATE, returnTo, purpose: 'save' }
}

export const PENDING_SAVE_KEY = 'oqupa_save_after_entrar'
/** As long as the way back after sign-in (RETURN_URL_TTL_MS). */
export const PENDING_SAVE_TTL_MS = 30 * 60 * 1000

export interface PendingSave {
  listingId: string
  /** The page she was on: "/explorar?…", "/property/{id}", … */
  returnTo: string
  at: number
  /** null while the window is up; else how it closed (signed in, or left to come back). */
  armed: Exclude<EntrarClose, 'dismissed'> | null
  /** The account signed in when it was armed (null when she left to sign in elsewhere): it saves only there. */
  uid: string | null
}

/** Only a path on this site, never another address: one leading slash, no
 *  backslash, space or control character a browser could read as "//". */
function isOwnPath(path: unknown): path is string {
  if (typeof path !== 'string' || !/^\/(?![/\\])[^\s\\]*$/.test(path)) return false
  for (let i = 0; i < path.length; i++) {
    const c = path.charCodeAt(i)
    if (c < 0x20 || c === 0x7f) return false
  }
  return true
}

/** The pages a person passes through while signing in (where an armed ask waits). */
const SIGN_IN_PATHS = ['/app/login', '/app/register', '/app/verify', '/app/forgot-password', '/app/auth/set-password', '/confirmar']

export function isSignInPath(pathname: string): boolean {
  return SIGN_IN_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`))
}

function write(value: PendingSave) {
  try {
    sessionStorage.setItem(PENDING_SAVE_KEY, JSON.stringify(value))
  } catch {
    /* storage refused: the window still opens; a sign-in that stays on the page is not affected */
  }
}

export function readPendingSave(): PendingSave | null {
  try {
    const raw = sessionStorage.getItem(PENDING_SAVE_KEY)
    if (!raw) return null
    const p = JSON.parse(raw) as Partial<PendingSave>
    const armed = p.armed === 'signed-in' || p.armed === 'steps' || p.armed === 'left' ? p.armed : null
    if (!isListingId(p.listingId) || !isOwnPath(p.returnTo) || typeof p.at !== 'number') return null
    if (Date.now() - p.at > PENDING_SAVE_TTL_MS || p.at > Date.now() + 60_000) return null
    const uid = typeof p.uid === 'string' && p.uid ? p.uid : null
    return { listingId: p.listingId, returnTo: p.returnTo, at: p.at, armed, uid }
  } catch {
    return null
  }
}

/** The heart was tapped: remember which house and where, not yet to be saved. */
export function rememberPendingSave(listingId: string, returnTo: string): void {
  if (!isListingId(listingId) || !isOwnPath(returnTo)) {
    clearPendingSave()
    return
  }
  write({ listingId, returnTo, at: Date.now(), armed: null, uid: null })
}

/** The window closed with a sign-in (or left to finish one): the save may run. */
export function armPendingSave(how: Exclude<EntrarClose, 'dismissed'>, uid: string | null): void {
  const p = readPendingSave()
  if (p) write({ ...p, armed: how, uid })
}

export function clearPendingSave(): void {
  try {
    sessionStorage.removeItem(PENDING_SAVE_KEY)
  } catch {
    /* nothing to clear */
  }
}

/** What the way the window closed means for the remembered save. */
export function outcomeOfClose(how: EntrarClose | null): 'arm' | 'forget' {
  return how === 'signed-in' || how === 'steps' || how === 'left' ? 'arm' : 'forget'
}

/**
 * The one save after sign-in. Adds only — a house already in Guardados stays
 * there and nothing is written (never a toggle off).
 */
export async function runPendingSave({ uid, listingId, savedIds, service }: {
  uid: string
  listingId: string
  savedIds: string[]
  service: { add: (uid: string, listingId: string) => Promise<void> }
}): Promise<'saved' | 'already' | 'failed'> {
  if (savedIds.includes(listingId)) return 'already'
  try {
    await service.add(uid, listingId)
    return 'saved'
  } catch {
    return 'failed'
  }
}
