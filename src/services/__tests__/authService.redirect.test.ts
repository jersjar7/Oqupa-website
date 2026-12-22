// @vitest-environment jsdom
// VAR-04 — Google by redirect. Starting it leaves a note; finishing it does
// what the popup does: an existing account signs in, a new one is NOT created
// until the terms are accepted (clickwrap), and the note is always cleared.
import { describe, it, expect, vi, beforeEach } from 'vitest'

const m = vi.hoisted(() => ({
  signInWithRedirect: vi.fn(),
  getRedirectResult: vi.fn(),
  getDoc: vi.fn(),
  setDoc: vi.fn(),
  getAdditionalUserInfo: vi.fn(),
}))

vi.mock('firebase/auth', () => ({
  GoogleAuthProvider: class { setCustomParameters = vi.fn() },
  OAuthProvider: class { addScope = vi.fn() },
  signInWithPopup: vi.fn(),
  signInWithRedirect: (...a: unknown[]) => m.signInWithRedirect(...a),
  getRedirectResult: (...a: unknown[]) => m.getRedirectResult(...a),
  browserPopupRedirectResolver: {},
  getAdditionalUserInfo: (...a: unknown[]) => m.getAdditionalUserInfo(...a),
  signOut: vi.fn(), updateProfile: vi.fn(), EmailAuthProvider: class {}, PhoneAuthProvider: class {}, RecaptchaVerifier: class {},
  createUserWithEmailAndPassword: vi.fn(), signInWithEmailAndPassword: vi.fn(), sendPasswordResetEmail: vi.fn(), sendEmailVerification: vi.fn(),
  signInWithEmailLink: vi.fn(), isSignInWithEmailLink: vi.fn(), fetchSignInMethodsForEmail: vi.fn(), verifyPasswordResetCode: vi.fn(),
  confirmPasswordReset: vi.fn(), applyActionCode: vi.fn(), checkActionCode: vi.fn(), signInWithCredential: vi.fn(), linkWithCredential: vi.fn(),
  updatePassword: vi.fn(), updatePhoneNumber: vi.fn(), verifyBeforeUpdateEmail: vi.fn(), reauthenticateWithCredential: vi.fn(),
}))
vi.mock('firebase/firestore', () => ({
  doc: vi.fn((...a: unknown[]) => ({ path: String(a[a.length - 1]) })),
  setDoc: (...a: unknown[]) => m.setDoc(...a),
  updateDoc: vi.fn(),
  serverTimestamp: vi.fn(),
  getDoc: (...a: unknown[]) => m.getDoc(...a),
  getDocFromServer: vi.fn(),
}))
vi.mock('firebase/functions', () => ({ getFunctions: vi.fn(), httpsCallable: vi.fn() }))
vi.mock('@/lib/firebase', () => ({ auth: { currentUser: null }, db: {} }))
vi.mock('@/lib/analytics', () => ({ AnalyticsLogger: { loginCompleted: vi.fn(), registrationCompleted: vi.fn() } }))
vi.mock('@/lib/profileRepair', () => ({ createProfileIfAbsent: vi.fn() }))
vi.mock('@/lib/phoneRelease', () => ({ releaseCollidedPhone: vi.fn() }))
vi.mock('@/lib/accountEmails', () => ({ requestServerAccountEmail: vi.fn() }))
vi.mock('@/app/features/inmobiliaria/lib/teamWords', () => ({ forgetAllInviteLinks: vi.fn() }))
vi.mock('@/app/features/ajustes/appleRevoke', () => ({ confirmAppleBeforeDeletion: vi.fn() }))

import { authService } from '../authService'
import { isTermsRequired } from '@/lib/termsAcceptance'
import { clearRedirectMarker, redirectMarked } from '@/lib/redirectSignIn'

const credential = { user: { uid: 'g1', email: 'carmen@example.com', displayName: 'Carmen Silva', providerData: [{ providerId: 'google.com' }] } }

beforeEach(() => {
  Object.values(m).forEach((f) => f.mockReset())
  clearRedirectMarker()
})

describe('Google by redirect', () => {
  it('leaves a note, then goes to Google', async () => {
    m.signInWithRedirect.mockResolvedValue(undefined)
    await authService.startGoogleRedirect()
    expect(m.signInWithRedirect).toHaveBeenCalledTimes(1)
    expect(authService.redirectReturning()).toBe(true)
  })

  it('finds nothing when the page was opened normally', async () => {
    m.getRedirectResult.mockResolvedValue(null)
    expect(await authService.completeGoogleRedirect()).toBeNull()
    expect(m.setDoc).not.toHaveBeenCalled()
  })

  it('signs in an existing account, and clears the note', async () => {
    await authService.startGoogleRedirect().catch(() => {})
    m.getRedirectResult.mockResolvedValue(credential)
    m.getDoc.mockResolvedValue({ exists: () => true })
    const user = await authService.completeGoogleRedirect()
    expect(user?.uid).toBe('g1')
    expect(redirectMarked()).toBe(false)
    expect(m.setDoc).not.toHaveBeenCalled()
  })

  it('a new account is held for the terms: nothing is created', async () => {
    m.getRedirectResult.mockResolvedValue(credential)
    m.getDoc.mockResolvedValue({ exists: () => false })
    const err = await authService.completeGoogleRedirect().catch((e: unknown) => e)
    expect(isTermsRequired(err)).toBe(true)
    expect(m.setDoc).not.toHaveBeenCalled()
  })

  it('clears the note when Google refuses', async () => {
    await authService.startGoogleRedirect().catch(() => {})
    m.getRedirectResult.mockRejectedValue({ code: 'auth/account-exists-with-different-credential' })
    await expect(authService.completeGoogleRedirect()).rejects.toBeTruthy()
    expect(redirectMarked()).toBe(false)
  })
})
