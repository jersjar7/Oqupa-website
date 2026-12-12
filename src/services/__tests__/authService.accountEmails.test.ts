// @vitest-environment jsdom
// PUB-11: the three account emails ask our server first (Oqupa's layout, from
// equipo@oqupa.com) and send Firebase's email exactly as today when the server
// does not take the request (switch off). Verification stays required either
// way: only who writes the email changes.
import { describe, it, expect, vi, beforeEach } from 'vitest'

const m = vi.hoisted(() => ({
  server: vi.fn(),
  sendEmailVerification: vi.fn(),
  sendPasswordResetEmail: vi.fn(),
  verifyBeforeUpdateEmail: vi.fn(),
  reauthenticate: vi.fn(),
  currentUser: null as null | { uid: string; email: string; getIdToken: ReturnType<typeof vi.fn> },
}))

vi.mock('@/lib/accountEmails', () => ({ requestServerAccountEmail: (...a: unknown[]) => m.server(...a) }))
vi.mock('firebase/auth', () => ({
  OAuthProvider: class { addScope = vi.fn() },
  GoogleAuthProvider: class { setCustomParameters = vi.fn() },
  browserPopupRedirectResolver: {},
  RecaptchaVerifier: class { clear = vi.fn() },
  PhoneAuthProvider: class { verifyPhoneNumber = vi.fn() },
  EmailAuthProvider: { credential: (email: string, password: string) => ({ email, password }) },
  sendEmailVerification: (...a: unknown[]) => m.sendEmailVerification(...a),
  sendPasswordResetEmail: (...a: unknown[]) => m.sendPasswordResetEmail(...a),
  verifyBeforeUpdateEmail: (...a: unknown[]) => m.verifyBeforeUpdateEmail(...a),
  reauthenticateWithCredential: (...a: unknown[]) => m.reauthenticate(...a),
}))
vi.mock('firebase/firestore', () => ({
  doc: vi.fn(), setDoc: vi.fn(), updateDoc: vi.fn(), getDoc: vi.fn(), serverTimestamp: vi.fn(),
}))
vi.mock('firebase/functions', () => ({ getFunctions: vi.fn(() => ({})), httpsCallable: vi.fn(() => vi.fn()) }))
vi.mock('@/lib/profileRepair', () => ({ createProfileIfAbsent: vi.fn() }))
vi.mock('@/lib/firebase', () => ({
  get auth() { return { get currentUser() { return m.currentUser } } },
  db: {},
}))
vi.mock('@/lib/analytics', () => ({ AnalyticsLogger: { registrationCompleted: vi.fn(), loginCompleted: vi.fn() } }))

const { authService } = await import('../authService')

beforeEach(() => {
  m.server.mockReset()
  m.sendEmailVerification.mockReset().mockResolvedValue(undefined)
  m.sendPasswordResetEmail.mockReset().mockResolvedValue(undefined)
  m.verifyBeforeUpdateEmail.mockReset().mockResolvedValue(undefined)
  m.reauthenticate.mockReset().mockResolvedValue(undefined)
  m.currentUser = { uid: 'u1', email: 'carmen@example.com', getIdToken: vi.fn().mockResolvedValue('t') }
})

describe('sendEmailVerificationToCurrentUser', () => {
  it('server takes it: our email, and no Firebase email', async () => {
    m.server.mockResolvedValue(true)
    await authService.sendEmailVerificationToCurrentUser()
    expect(m.server).toHaveBeenCalledWith('verifyEmail')
    expect(m.sendEmailVerification).not.toHaveBeenCalled()
  })

  it('switch off: Firebase\'s email exactly as today', async () => {
    m.server.mockResolvedValue(false)
    await authService.sendEmailVerificationToCurrentUser()
    expect(m.sendEmailVerification).toHaveBeenCalledTimes(1)
    expect(m.sendEmailVerification.mock.calls[0]![1]).toEqual({ url: 'http://localhost:5173/app/verify', handleCodeInApp: false })
  })

  it('a person-facing refusal (too many tries) reaches the page, and Firebase is not asked as well', async () => {
    m.server.mockRejectedValue(Object.assign(new Error('x'), { code: 'auth/too-many-requests' }))
    await expect(authService.sendEmailVerificationToCurrentUser()).rejects.toMatchObject({ code: 'auth/too-many-requests' })
    expect(m.sendEmailVerification).not.toHaveBeenCalled()
  })

  it('signed out: refused before asking anyone', async () => {
    m.currentUser = null
    await expect(authService.sendEmailVerificationToCurrentUser()).rejects.toThrow()
    expect(m.server).not.toHaveBeenCalled()
  })
})

describe('requestPasswordReset', () => {
  it('server takes it: no Firebase email', async () => {
    m.server.mockResolvedValue(true)
    await authService.requestPasswordReset('carmen@example.com')
    expect(m.server).toHaveBeenCalledWith('passwordReset', { email: 'carmen@example.com' })
    expect(m.sendPasswordResetEmail).not.toHaveBeenCalled()
  })

  it('switch off: Firebase\'s email exactly as today', async () => {
    m.server.mockResolvedValue(false)
    await authService.requestPasswordReset('carmen@example.com')
    expect(m.sendPasswordResetEmail).toHaveBeenCalledWith(expect.anything(), 'carmen@example.com')
  })
})

describe('requestEmailChange', () => {
  it('with a password: signs in again, refreshes the token, then asks the server for the new address', async () => {
    m.server.mockResolvedValue(true)
    await authService.requestEmailChange(' nuevo@example.com ', 'Clave123!')
    expect(m.reauthenticate).toHaveBeenCalledTimes(1)
    expect(m.currentUser!.getIdToken).toHaveBeenCalledWith(true)
    expect(m.server).toHaveBeenCalledWith('emailChange', { newEmail: 'nuevo@example.com' })
    expect(m.verifyBeforeUpdateEmail).not.toHaveBeenCalled()
    expect(m.reauthenticate.mock.invocationCallOrder[0]).toBeLessThan(m.server.mock.invocationCallOrder[0]!)
  })

  it('switch off: Firebase\'s verifyBeforeUpdateEmail exactly as today', async () => {
    m.server.mockResolvedValue(false)
    await authService.requestEmailChange('nuevo@example.com')
    expect(m.verifyBeforeUpdateEmail).toHaveBeenCalledWith(m.currentUser, 'nuevo@example.com', {
      url: 'http://localhost:5173/app/login?correo=1', handleCodeInApp: false,
    })
  })

  it('the server asks for the password: the page gets requires-recent-login, as from Firebase', async () => {
    m.server.mockRejectedValue(Object.assign(new Error('x'), { code: 'auth/requires-recent-login' }))
    await expect(authService.requestEmailChange('nuevo@example.com')).rejects.toMatchObject({ code: 'auth/requires-recent-login' })
    expect(m.verifyBeforeUpdateEmail).not.toHaveBeenCalled()
  })
})
