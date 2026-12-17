// @vitest-environment jsdom
// ONB-03 — the website's Crear cuenta asks the name (four fields, batch A)
// before the account is created, so the profile is written once with it:
// capitalized (ADR-060), with the terms acceptance, and the sign-in profile's
// copy follows. Without a name the profile is written exactly as before.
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

describe('registerWithEmailAndPassword with the name step\'s name', () => {
  it('writes the profile once, with the name capitalized and the terms accepted', async () => {
    await authService.registerWithEmailAndPassword('carmen@example.com', 'Secreta1!', { termsAccepted: true, name: 'carmen rosa silva paredes' })
    expect(m.setDoc).toHaveBeenCalledTimes(1)
    const data = m.setDoc.mock.calls[0]![1]
    expect(data.name).toBe('Carmen Rosa Silva Paredes')
    expect(data.termsAcceptedAt).toBeDefined()
    expect(m.updateProfile).toHaveBeenCalledWith(expect.objectContaining({ uid: 'u1' }), { displayName: 'Carmen Rosa Silva Paredes' })
  })

  it('without a name, the profile has no name key, as before', async () => {
    await authService.registerWithEmailAndPassword('carmen@example.com', 'Secreta1!', { termsAccepted: true })
    expect('name' in m.setDoc.mock.calls[0]![1]).toBe(false)
    expect(m.updateProfile).not.toHaveBeenCalled()
  })

  it('a blank name is no name', async () => {
    await authService.registerWithEmailAndPassword('carmen@example.com', 'Secreta1!', { termsAccepted: true, name: '   ' })
    expect('name' in m.setDoc.mock.calls[0]![1]).toBe(false)
  })

  it('still refuses without the ticked box, creating nothing', async () => {
    await expect(authService.registerWithEmailAndPassword('carmen@example.com', 'Secreta1!', { name: 'Carmen Silva Paredes' })).rejects.toBeTruthy()
    expect(m.createUser).not.toHaveBeenCalled()
  })

  it('«Reintentar» after a failed save writes the same name', async () => {
    m.setDoc.mockRejectedValueOnce(Object.assign(new Error('x'), { code: 'unavailable' }))
    await expect(authService.registerWithEmailAndPassword('carmen@example.com', 'Secreta1!', { termsAccepted: true, name: 'Carmen Silva Paredes' })).rejects.toMatchObject({ profileSaveFailed: true })
    m.currentUser = { uid: 'u1', displayName: null }
    await authService.saveNewEmailProfile()
    expect(m.createProfileIfAbsent.mock.calls[0]![1].name).toBe('Carmen Silva Paredes')
  })
})
