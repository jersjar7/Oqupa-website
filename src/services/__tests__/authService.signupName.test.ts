// @vitest-environment jsdom
// ONB-03 hostile review r1 #1 — whoever types an address on Crear cuenta has
// not proved it is hers yet, so creating the account writes no name: a name
// written then would stay on the real owner's account after she takes it back
// with «¿Olvidaste tu contraseña?». The name typed on step 2 is saved once
// the email is confirmed (SignUpPanel), through updateUserName.
import { describe, it, expect, vi, beforeEach } from 'vitest'

const m = vi.hoisted(() => ({
  setDoc: vi.fn(),
  updateDoc: vi.fn(),
  getDoc: vi.fn(),
  signInWithPopup: vi.fn(),
  signInWithEmailLink: vi.fn(),
  updateProfile: vi.fn(),
  createUser: vi.fn(),
  createProfileIfAbsent: vi.fn(),
  currentUser: null as null | { uid: string; displayName: string | null },
}))

vi.mock('firebase/auth', () => ({
  OAuthProvider: class { addScope = vi.fn() },
  GoogleAuthProvider: class { setCustomParameters = vi.fn() },
  createUserWithEmailAndPassword: (...a: unknown[]) => m.createUser(...a),
  signInWithPopup: (...a: unknown[]) => m.signInWithPopup(...a),
  signInWithEmailLink: (...a: unknown[]) => m.signInWithEmailLink(...a),
  browserPopupRedirectResolver: {},
  getAdditionalUserInfo: () => ({ isNewUser: true }),
  updateProfile: (...a: unknown[]) => m.updateProfile(...a),
  RecaptchaVerifier: class { clear = vi.fn() },
  PhoneAuthProvider: class { verifyPhoneNumber = vi.fn() },
  EmailAuthProvider: { credential: vi.fn() },
  signOut: vi.fn(() => Promise.resolve()),
}))
vi.mock('firebase/firestore', () => ({
  doc: (..._a: unknown[]) => ({ path: 'users/x' }),
  setDoc: (...a: unknown[]) => m.setDoc(...a),
  updateDoc: (...a: unknown[]) => m.updateDoc(...a),
  getDoc: (...a: unknown[]) => m.getDoc(...a),
  serverTimestamp: () => ({ _ts: true }),
}))
vi.mock('firebase/functions', () => ({ getFunctions: vi.fn(() => ({})), httpsCallable: vi.fn(() => vi.fn()) }))
vi.mock('@/lib/profileRepair', () => ({ createProfileIfAbsent: (...a: unknown[]) => m.createProfileIfAbsent(...a) }))
vi.mock('@/lib/firebase', () => ({
  get auth() { return { get currentUser() { return m.currentUser } } },
  db: {},
}))
vi.mock('@/lib/analytics', () => ({
  AnalyticsLogger: { registrationCompleted: vi.fn(), loginCompleted: vi.fn() },
}))

const { authService } = await import('../authService')

const newUser = () => ({ uid: 'u1', email: 'carmen@example.com', displayName: null, providerData: [] })

beforeEach(() => {
  m.setDoc.mockReset().mockResolvedValue(undefined)
  m.updateProfile.mockReset().mockResolvedValue(undefined)
  m.createProfileIfAbsent.mockReset().mockResolvedValue(undefined)
  m.createUser.mockReset().mockResolvedValue({ user: newUser() })
  m.currentUser = null
})

describe('registerWithEmailAndPassword writes no name', () => {
  it('the profile has the terms acceptance and no name key; the sign-in profile is not renamed', async () => {
    await authService.registerWithEmailAndPassword('carmen@example.com', 'Secreta1!', { termsAccepted: true })
    expect(m.setDoc).toHaveBeenCalledTimes(1)
    const data = m.setDoc.mock.calls[0]![1]
    expect('name' in data).toBe(false)
    expect(data.termsAcceptedAt).toBeDefined()
    expect(m.updateProfile).not.toHaveBeenCalled()
  })

  it('«Reintentar» after a failed save writes no name either', async () => {
    m.currentUser = { uid: 'u1', displayName: null }
    await authService.saveNewEmailProfile()
    expect('name' in m.createProfileIfAbsent.mock.calls[0]![1]).toBe(false)
  })
})

describe('updateUserName — the name once the email is confirmed', () => {
  it('saves it capitalized and renames the sign-in profile', async () => {
    m.updateDoc.mockReset().mockResolvedValue(undefined)
    m.currentUser = { uid: 'u1', displayName: null }
    await expect(authService.updateUserName('u1', 'carmen rosa silva paredes')).resolves.toBe('Carmen Rosa Silva Paredes')
    expect(m.updateDoc.mock.calls[0]![1].name).toBe('Carmen Rosa Silva Paredes')
    expect(m.updateProfile).toHaveBeenCalledWith(expect.objectContaining({ uid: 'u1' }), { displayName: 'Carmen Rosa Silva Paredes' })
  })
})
