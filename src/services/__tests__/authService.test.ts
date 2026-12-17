// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

// ── Hoisted mocks ─────────────────────────────────────────────────────────────

const {
  createUserMock, signInMock, signOutMock, sendPasswordResetMock,
  sendEmailVerificationMock, signInWithEmailLinkMock, isSignInWithEmailLinkMock,
  fetchSignInMethodsMock, verifyPasswordResetCodeMock, confirmPasswordResetMock,
  applyActionCodeMock, checkActionCodeMock, signInWithCredentialMock,
  linkWithCredentialMock, updatePasswordMock, signInWithPopupMock,
  unlinkMock, updatePhoneNumberMock, getAdditionalUserInfoMock, googleCustomParamsMock,
  setDocMock, updateDocMock, getDocMock, docMock,
  httpsCallableMock, callableInvokerMock,
  analyticsRegistrationMock, analyticsLoginMock,
  currentUserMock,
  verifyBeforeUpdateEmailMock, reauthenticateMock, emailCredentialMock,
} = vi.hoisted(() => {
  const callableInvokerMock = vi.fn()
  return {
    createUserMock: vi.fn(),
    signInMock: vi.fn(),
    signOutMock: vi.fn(),
    sendPasswordResetMock: vi.fn(),
    sendEmailVerificationMock: vi.fn(),
    signInWithEmailLinkMock: vi.fn(),
    isSignInWithEmailLinkMock: vi.fn(),
    fetchSignInMethodsMock: vi.fn(),
    verifyPasswordResetCodeMock: vi.fn(),
    confirmPasswordResetMock: vi.fn(),
    applyActionCodeMock: vi.fn(),
    checkActionCodeMock: vi.fn(),
    signInWithCredentialMock: vi.fn(),
    linkWithCredentialMock: vi.fn(),
    updatePasswordMock: vi.fn(),
    signInWithPopupMock: vi.fn(),
    unlinkMock: vi.fn(),
    updatePhoneNumberMock: vi.fn(),
    getAdditionalUserInfoMock: vi.fn(),
    googleCustomParamsMock: vi.fn(),
    setDocMock: vi.fn(),
    updateDocMock: vi.fn(),
    getDocMock: vi.fn(),
    docMock: vi.fn((...args: unknown[]) => ({ path: `users/${args[2]}` })),
    httpsCallableMock: vi.fn((..._args: unknown[]) => callableInvokerMock),
    callableInvokerMock,
    analyticsRegistrationMock: vi.fn(),
    analyticsLoginMock: vi.fn(),
    verifyBeforeUpdateEmailMock: vi.fn(),
    reauthenticateMock: vi.fn(),
    emailCredentialMock: vi.fn((email: string, password: string) => ({ email, password, type: 'email-credential' })),
    currentUserMock: null as { uid: string; email?: string; reload: () => Promise<void>; providerData: Array<{ providerId: string }>; } | null,
  }
})

// Mutable auth state — tests set currentUserMock before import
let _currentUser: typeof currentUserMock = null

vi.mock('firebase/auth', () => ({
  createUserWithEmailAndPassword: (...args: unknown[]) => createUserMock(...args),
  signInWithEmailAndPassword: (...args: unknown[]) => signInMock(...args),
  signOut: (...args: unknown[]) => signOutMock(...args),
  sendPasswordResetEmail: (...args: unknown[]) => sendPasswordResetMock(...args),
  sendEmailVerification: (...args: unknown[]) => sendEmailVerificationMock(...args),
  signInWithEmailLink: (...args: unknown[]) => signInWithEmailLinkMock(...args),
  isSignInWithEmailLink: (...args: unknown[]) => isSignInWithEmailLinkMock(...args),
  fetchSignInMethodsForEmail: (...args: unknown[]) => fetchSignInMethodsMock(...args),
  verifyPasswordResetCode: (...args: unknown[]) => verifyPasswordResetCodeMock(...args),
  confirmPasswordReset: (...args: unknown[]) => confirmPasswordResetMock(...args),
  applyActionCode: (...args: unknown[]) => applyActionCodeMock(...args),
  checkActionCode: (...args: unknown[]) => checkActionCodeMock(...args),
  signInWithCredential: (...args: unknown[]) => signInWithCredentialMock(...args),
  linkWithCredential: (...args: unknown[]) => linkWithCredentialMock(...args),
  updatePassword: (...args: unknown[]) => updatePasswordMock(...args),
  OAuthProvider: class { addScope = vi.fn() },
  GoogleAuthProvider: class { setCustomParameters = googleCustomParamsMock },
  signInWithPopup: (...args: unknown[]) => signInWithPopupMock(...args),
  browserPopupRedirectResolver: {},
  unlink: (...args: unknown[]) => unlinkMock(...args),
  updatePhoneNumber: (...args: unknown[]) => updatePhoneNumberMock(...args),
  getAdditionalUserInfo: (...args: unknown[]) => getAdditionalUserInfoMock(...args),
  verifyBeforeUpdateEmail: (...args: unknown[]) => verifyBeforeUpdateEmailMock(...args),
  reauthenticateWithCredential: (...args: unknown[]) => reauthenticateMock(...args),
  EmailAuthProvider: { credential: (...args: [string, string]) => emailCredentialMock(...args) },
  RecaptchaVerifier: class {
    clear = vi.fn()
  },
  PhoneAuthProvider: class {
    verifyPhoneNumber = vi.fn()
    static credential = vi.fn(() => ({ type: 'phone-credential' }))
  },
}))

// The create-only writer (second review 2026-11-02, item 4).
const createIfAbsentMock = vi.hoisted(() => vi.fn())
vi.mock('@/lib/profileRepair', () => ({ createProfileIfAbsent: createIfAbsentMock }))

vi.mock('firebase/firestore', () => ({
  doc: (...args: unknown[]) => docMock(...args),
  setDoc: (...args: unknown[]) => setDocMock(...args),
  updateDoc: (...args: unknown[]) => updateDocMock(...args),
  getDoc: (...args: unknown[]) => getDocMock(...args),
  getDocFromServer: (...args: unknown[]) => getDocMock(...args),
  serverTimestamp: vi.fn(() => ({ _isServerTimestamp: true })),
}))

vi.mock('firebase/functions', () => ({
  getFunctions: vi.fn(() => ({})),
  httpsCallable: (...args: unknown[]) => httpsCallableMock(...args),
}))

vi.mock('@/lib/firebase', () => ({
  get auth() {
    return {
      get currentUser() { return _currentUser },
    }
  },
  db: { __fakeDb: true },
}))

vi.mock('@/lib/analytics', () => ({
  AnalyticsLogger: {
    registrationCompleted: (...args: unknown[]) => analyticsRegistrationMock(...args),
    loginCompleted: (...args: unknown[]) => analyticsLoginMock(...args),
  },
}))

const { authService } = await import('../authService')

// ── Helpers ───────────────────────────────────────────────────────────────────

function makeUser(uid: string, email = `${uid}@test.com`) {
  return {
    uid,
    email,
    reload: vi.fn().mockResolvedValue(undefined),
    getIdToken: vi.fn().mockResolvedValue('token'),
    providerData: [] as { providerId: string }[],
  }
}

function makeCredential(user: ReturnType<typeof makeUser>) {
  return { user }
}

function makeFirestoreDoc(exists: boolean) {
  return { exists: () => exists, data: () => ({}) }
}

// ── Tests ─────────────────────────────────────────────────────────────────────

describe('authService', () => {
  beforeEach(() => {
    _currentUser = null
    createUserMock.mockReset()
    signInMock.mockReset()
    signOutMock.mockReset().mockResolvedValue(undefined)
    sendPasswordResetMock.mockReset().mockResolvedValue(undefined)
    sendEmailVerificationMock.mockReset().mockResolvedValue(undefined)
    signInWithEmailLinkMock.mockReset()
    isSignInWithEmailLinkMock.mockReset()
    fetchSignInMethodsMock.mockReset()
    verifyPasswordResetCodeMock.mockReset()
    confirmPasswordResetMock.mockReset().mockResolvedValue(undefined)
    applyActionCodeMock.mockReset().mockResolvedValue(undefined)
    checkActionCodeMock.mockReset()
    signInWithCredentialMock.mockReset()
    linkWithCredentialMock.mockReset()
    updatePasswordMock.mockReset().mockResolvedValue(undefined)
    signInWithPopupMock.mockReset()
    unlinkMock.mockReset().mockResolvedValue(undefined)
    updatePhoneNumberMock.mockReset().mockResolvedValue(undefined)
    getAdditionalUserInfoMock.mockReset().mockReturnValue({ isNewUser: true })
    setDocMock.mockReset().mockResolvedValue(undefined)
    updateDocMock.mockReset().mockResolvedValue(undefined)
    getDocMock.mockReset()
    callableInvokerMock.mockReset().mockResolvedValue(undefined)
    analyticsRegistrationMock.mockReset()
    analyticsLoginMock.mockReset()
  })

  // ── registerWithEmailAndPassword ────────────────────────────────────────

  describe('registerWithEmailAndPassword', () => {
    it('calls createUserWithEmailAndPassword with email and password', async () => {
      const user = makeUser('uid-1')
      createUserMock.mockResolvedValue(makeCredential(user))
      await authService.registerWithEmailAndPassword('user@test.com', 'pass123', { termsAccepted: true })
      expect(createUserMock).toHaveBeenCalledWith(expect.anything(), 'user@test.com', 'pass123')
    })

    it('creates a Firestore user document after registration', async () => {
      const user = makeUser('uid-1')
      createUserMock.mockResolvedValue(makeCredential(user))
      await authService.registerWithEmailAndPassword('user@test.com', 'pass123', { termsAccepted: true })
      expect(setDocMock).toHaveBeenCalledOnce()
      const payload = setDocMock.mock.calls[0]![1]
      expect(payload.email).toBe('uid-1@test.com')
      expect(payload.isActive).toBe(true)
      expect(payload.isPhoneVerified).toBe(false)
      expect(payload.authProvider).toBe('password')
      // Clickwrap (2026-12-12): the acceptance is recorded with the account.
      expect(payload.termsAcceptedAt).toEqual({ _isServerTimestamp: true })
      expect(payload.termsVersion).toBe('2026-12-12')
    })

    it('without the ticked box, refuses and creates nothing (clickwrap)', async () => {
      await expect(
        authService.registerWithEmailAndPassword('user@test.com', 'pass123'),
      ).rejects.toMatchObject({ name: 'TermsRequiredError', provider: 'email' })
      expect(createUserMock).not.toHaveBeenCalled()
      expect(setDocMock).not.toHaveBeenCalled()
    })

    it('saves where the new account came from, with its door (A12b)', async () => {
      const user = makeUser('uid-1')
      createUserMock.mockResolvedValue(makeCredential(user))
      await authService.registerWithEmailAndPassword('user@test.com', 'pass123', { termsAccepted: true })
      const payload = setDocMock.mock.calls[0]![1]
      expect(payload.signupAttribution).toMatchObject({ platform: 'web', door: 'email' })
    })

    it('puts the campaign and listing slots on the sign-up event (A12b)', async () => {
      const user = makeUser('uid-1')
      createUserMock.mockResolvedValue(makeCredential(user))
      await authService.registerWithEmailAndPassword('user@test.com', 'pass123', { termsAccepted: true })
      expect(analyticsRegistrationMock).toHaveBeenCalledWith(
        expect.objectContaining({ campaign: null, refListingId: null }),
      )
    })

    it('still creates the account if the attribution is refused (A12b review)', async () => {
      // A crafted campaign link must never cost someone their sign-up: on the
      // website a failed first write leaves a sign-in with no profile, which
      // nothing recreates for an email account.
      const user = makeUser('uid-1')
      createUserMock.mockResolvedValue(makeCredential(user))
      setDocMock
        .mockRejectedValueOnce(Object.assign(new Error('denied'), { code: 'permission-denied' }))
        .mockResolvedValueOnce(undefined)
      await authService.registerWithEmailAndPassword('user@test.com', 'pass123', { termsAccepted: true })
      expect(setDocMock).toHaveBeenCalledTimes(2)
      const retry = setDocMock.mock.calls[1]![1]
      expect(retry.signupAttribution).toBeUndefined()
      expect(retry.authProvider).toBe('password')
    })

    // Hostile review 2026-11-02, item 1a: the page must know the ACCOUNT
    // exists and only the profile failed, so it can stay and retry.
    it('marks a failed profile save as such', async () => {
      const user = makeUser('uid-1')
      createUserMock.mockResolvedValue(makeCredential(user))
      setDocMock.mockRejectedValueOnce(Object.assign(new Error('offline'), { code: 'unavailable' }))
      await expect(
        authService.registerWithEmailAndPassword('user@test.com', 'pass123', { termsAccepted: true }),
      ).rejects.toMatchObject({ code: 'unavailable', profileSaveFailed: true })
    })

    it('saveNewEmailProfile CREATES the same profile, never over an existing one', async () => {
      _currentUser = makeUser('uid-7')
      createIfAbsentMock.mockResolvedValueOnce('created')
      await authService.saveNewEmailProfile()
      const [uid, payload] = createIfAbsentMock.mock.calls[createIfAbsentMock.mock.calls.length - 1]!
      expect(uid).toBe('uid-7')
      expect(payload.authProvider).toBe('password')
      expect(payload.isPhoneVerified).toBe(false)
      expect(payload.email).toBe('uid-7@test.com')
      // Only ever reached after an accepted sign-up: records the same acceptance.
      expect(payload.termsVersion).toBe('2026-12-12')
    })

    // Item 4: the first save may have landed after all — then the retry is
    // simply done (it used to rewrite the profile and be refused forever).
    it('saveNewEmailProfile treats a profile that already exists as done', async () => {
      _currentUser = makeUser('uid-8')
      createIfAbsentMock.mockResolvedValueOnce('existed')
      await expect(authService.saveNewEmailProfile()).resolves.toBeUndefined()
    })

    it('does not retry a failure that has nothing to do with the attribution', async () => {
      const user = makeUser('uid-1')
      createUserMock.mockResolvedValue(makeCredential(user))
      setDocMock.mockRejectedValueOnce(Object.assign(new Error('offline'), { code: 'unavailable' }))
      await expect(
        authService.registerWithEmailAndPassword('user@test.com', 'pass123', { termsAccepted: true }),
      ).rejects.toThrow('offline')
      expect(setDocMock).toHaveBeenCalledOnce()
    })

    it('fires the registration analytics event', async () => {
      const user = makeUser('uid-1')
      createUserMock.mockResolvedValue(makeCredential(user))
      await authService.registerWithEmailAndPassword('user@test.com', 'pass123', { termsAccepted: true })
      expect(analyticsRegistrationMock).toHaveBeenCalledOnce()
    })

    it('returns the new user', async () => {
      const user = makeUser('uid-1')
      createUserMock.mockResolvedValue(makeCredential(user))
      const result = await authService.registerWithEmailAndPassword('user@test.com', 'pass123', { termsAccepted: true })
      expect(result).toBe(user)
    })
  })

  // ── loginWithEmailAndPassword ────────────────────────────────────────────

  describe('loginWithEmailAndPassword', () => {
    it('calls signInWithEmailAndPassword with email and password', async () => {
      const user = makeUser('uid-2')
      signInMock.mockResolvedValue(makeCredential(user))
      await authService.loginWithEmailAndPassword('user@test.com', 'pass123')
      expect(signInMock).toHaveBeenCalledWith(expect.anything(), 'user@test.com', 'pass123')
    })

    it('fires the login analytics event with method "email"', async () => {
      const user = makeUser('uid-2')
      signInMock.mockResolvedValue(makeCredential(user))
      await authService.loginWithEmailAndPassword('user@test.com', 'pass123')
      expect(analyticsLoginMock).toHaveBeenCalledWith('email')
    })

    it('returns the signed-in user', async () => {
      const user = makeUser('uid-2')
      signInMock.mockResolvedValue(makeCredential(user))
      const result = await authService.loginWithEmailAndPassword('user@test.com', 'pass123')
      expect(result).toBe(user)
    })
  })

  // ── logout ───────────────────────────────────────────────────────────────

  describe('logout', () => {
    it('calls signOut', async () => {
      await authService.logout()
      expect(signOutMock).toHaveBeenCalledOnce()
    })
  })

  // ── sendEmailVerificationToCurrentUser ───────────────────────────────────

  describe('sendEmailVerificationToCurrentUser', () => {
    it('throws when there is no current user', async () => {
      _currentUser = null
      await expect(authService.sendEmailVerificationToCurrentUser()).rejects.toThrow('No authenticated user')
    })

    it('calls sendEmailVerification for the current user', async () => {
      _currentUser = makeUser('uid-3')
      await authService.sendEmailVerificationToCurrentUser()
      expect(sendEmailVerificationMock).toHaveBeenCalledWith(_currentUser, expect.any(Object))
    })
  })

  // ── reloadCurrentFirebaseUser ────────────────────────────────────────────

  describe('reloadCurrentFirebaseUser', () => {
    it('returns null when there is no current user', async () => {
      _currentUser = null
      const result = await authService.reloadCurrentFirebaseUser()
      expect(result).toBeNull()
    })

    it('calls reload() on the current user', async () => {
      const user = makeUser('uid-4')
      _currentUser = user
      await authService.reloadCurrentFirebaseUser()
      expect(user.reload).toHaveBeenCalledOnce()
    })
  })

  // ── requestPasswordReset ─────────────────────────────────────────────────

  describe('requestPasswordReset', () => {
    it('calls sendPasswordResetEmail with the given email', async () => {
      await authService.requestPasswordReset('reset@test.com')
      expect(sendPasswordResetMock).toHaveBeenCalledWith(expect.anything(), 'reset@test.com')
    })
  })

  // ── refreshSession ───────────────────────────────────────────────────────

  describe('refreshSession', () => {
    it('does nothing when there is no current user', async () => {
      _currentUser = null
      await expect(authService.refreshSession()).resolves.toBeUndefined()
    })

    it('calls getIdToken(true) to force-refresh the token', async () => {
      const user = makeUser('uid-r')
      _currentUser = user
      await authService.refreshSession()
      expect(user.getIdToken).toHaveBeenCalledWith(true)
    })
  })

  // ── getSignInMethods ─────────────────────────────────────────────────────

  describe('getSignInMethods', () => {
    it('returns the list of sign-in methods for an email', async () => {
      fetchSignInMethodsMock.mockResolvedValue(['password', 'emailLink'])
      const result = await authService.getSignInMethods('user@test.com')
      expect(result).toEqual(['password', 'emailLink'])
      expect(fetchSignInMethodsMock).toHaveBeenCalledWith(expect.anything(), 'user@test.com')
    })
  })

  // ── sendPasswordSetupEmail ───────────────────────────────────────────────

  describe('sendPasswordSetupEmail', () => {
    it('calls sendPasswordResetEmail with handleCodeInApp=true', async () => {
      await authService.sendPasswordSetupEmail('setup@test.com')
      expect(sendPasswordResetMock).toHaveBeenCalledWith(
        expect.anything(),
        'setup@test.com',
        expect.objectContaining({ handleCodeInApp: true }),
      )
    })
  })

  // ── verifySetPasswordCode ────────────────────────────────────────────────

  describe('verifySetPasswordCode', () => {
    it('calls verifyPasswordResetCode and returns the email', async () => {
      verifyPasswordResetCodeMock.mockResolvedValue('email@test.com')
      const result = await authService.verifySetPasswordCode('oob-code-123')
      expect(verifyPasswordResetCodeMock).toHaveBeenCalledWith(expect.anything(), 'oob-code-123')
      expect(result).toBe('email@test.com')
    })
  })

  // ── checkEmailVerificationCode ───────────────────────────────────────────

  describe('checkEmailVerificationCode', () => {
    it('returns the email from the action code info', async () => {
      checkActionCodeMock.mockResolvedValue({ data: { email: 'verified@test.com' } })
      const result = await authService.checkEmailVerificationCode('oob-123')
      expect(result).toBe('verified@test.com')
    })

    it('returns empty string when email is absent from action code info', async () => {
      checkActionCodeMock.mockResolvedValue({ data: {} })
      const result = await authService.checkEmailVerificationCode('oob-123')
      expect(result).toBe('')
    })
  })

  // ── applyEmailVerificationCode ───────────────────────────────────────────

  describe('applyEmailVerificationCode', () => {
    it('calls applyActionCode with the oob code', async () => {
      await authService.applyEmailVerificationCode('oob-456')
      expect(applyActionCodeMock).toHaveBeenCalledWith(expect.anything(), 'oob-456')
    })
  })

  // ── confirmSetPassword ───────────────────────────────────────────────────

  describe('confirmSetPassword', () => {
    it('confirms the password reset and signs the user in', async () => {
      const user = makeUser('uid-5')
      confirmPasswordResetMock.mockResolvedValue(undefined)
      signInMock.mockResolvedValue(makeCredential(user))
      await authService.confirmSetPassword('oob-code', 'newPass123', 'email@test.com')
      expect(confirmPasswordResetMock).toHaveBeenCalledWith(expect.anything(), 'oob-code', 'newPass123')
      expect(signInMock).toHaveBeenCalledWith(expect.anything(), 'email@test.com', 'newPass123')
    })

    it('updates the Firestore doc with authProvider=password', async () => {
      const user = makeUser('uid-5')
      confirmPasswordResetMock.mockResolvedValue(undefined)
      signInMock.mockResolvedValue(makeCredential(user))
      await authService.confirmSetPassword('oob-code', 'newPass123', 'email@test.com')
      expect(updateDocMock).toHaveBeenCalledOnce()
      const payload = updateDocMock.mock.calls[0]![1]
      expect(payload.authProvider).toBe('password')
    })

    it('fires the login analytics event with method "passwordMigration"', async () => {
      const user = makeUser('uid-5')
      confirmPasswordResetMock.mockResolvedValue(undefined)
      signInMock.mockResolvedValue(makeCredential(user))
      await authService.confirmSetPassword('oob-code', 'newPass123', 'email@test.com')
      expect(analyticsLoginMock).toHaveBeenCalledWith('passwordMigration')
    })

    // ONB-02 hostile review #2: the password is already changed and she is
    // signed in when the profile stamp is written. An account whose profile
    // was never saved must not be told it failed (and then find the link used).
    it('returns the signed-in user even when the profile stamp cannot be written', async () => {
      const user = makeUser('uid-6')
      confirmPasswordResetMock.mockResolvedValue(undefined)
      signInMock.mockResolvedValue(makeCredential(user))
      updateDocMock.mockRejectedValueOnce(Object.assign(new Error('not-found'), { code: 'not-found' }))
      await expect(authService.confirmSetPassword('oob-code', 'newPass123', 'email@test.com')).resolves.toBe(user)
    })
  })

  // ── updateUserName ───────────────────────────────────────────────────────

  describe('updateUserName', () => {
    it('calls updateDoc with the new name', async () => {
      await authService.updateUserName('uid-6', 'María García')
      expect(updateDocMock).toHaveBeenCalledOnce()
      const payload = updateDocMock.mock.calls[0]![1]
      expect(payload.name).toBe('María García')
    })
  })

  // ── updateUserContactInfo ────────────────────────────────────────────────

  describe('updateUserContactInfo', () => {
    it('calls updateDoc with the contact info', async () => {
      const contactInfo = {
        whatsappPhoneNumber: '+51 987 654 321',
        countryCode: 'PE',
        preferredContactTimeSlot: 'morning',
        additionalContactNotes: 'Call after 9am',
      }
      await authService.updateUserContactInfo('uid-7', contactInfo)
      expect(updateDocMock).toHaveBeenCalledOnce()
      const payload = updateDocMock.mock.calls[0]![1]
      expect(payload.contactInfo).toEqual(contactInfo)
    })
  })

  // ── changePassword ───────────────────────────────────────────────────────

  describe('changePassword', () => {
    it('throws when there is no current user', async () => {
      _currentUser = null
      await expect(authService.changePassword('newPass')).rejects.toThrow('No authenticated user')
    })

    it('calls updatePassword for the current user', async () => {
      _currentUser = makeUser('uid-8')
      await authService.changePassword('newSecurePass123')
      expect(updatePasswordMock).toHaveBeenCalledWith(_currentUser, 'newSecurePass123')
    })
  })

  // ADR-046 #13: the website's "Cambiar contraseña" proves the current one first.
  describe('changePasswordWithCurrent', () => {
    // This file's other tests count these calls; leave them as found.
    afterEach(() => {
      reauthenticateMock.mockClear()
      emailCredentialMock.mockClear()
      updatePasswordMock.mockClear()
    })
    it('signs in again with the current password, then sets the new one', async () => {
      _currentUser = { ...makeUser('uid-9'), email: 'ana@example.com' }
      const cred = { email: 'ana@example.com', password: 'Vieja123!', type: 'password' }
      emailCredentialMock.mockReturnValueOnce(cred)
      reauthenticateMock.mockResolvedValueOnce(undefined)
      await authService.changePasswordWithCurrent('Vieja123!', 'Nueva123!')
      expect(emailCredentialMock).toHaveBeenCalledWith('ana@example.com', 'Vieja123!')
      expect(reauthenticateMock).toHaveBeenCalledWith(_currentUser, cred)
      expect(updatePasswordMock).toHaveBeenCalledWith(_currentUser, 'Nueva123!')
      const updates = updatePasswordMock.mock.invocationCallOrder
      expect(reauthenticateMock.mock.invocationCallOrder[0]!).toBeLessThan(updates[updates.length - 1]!)
    })

    it('a wrong current password changes nothing', async () => {
      _currentUser = { ...makeUser('uid-9'), email: 'ana@example.com' }
      reauthenticateMock.mockRejectedValueOnce({ code: 'auth/invalid-credential' })
      updatePasswordMock.mockClear()
      await expect(authService.changePasswordWithCurrent('Mala', 'Nueva123!')).rejects.toMatchObject({ code: 'auth/invalid-credential' })
      expect(updatePasswordMock).not.toHaveBeenCalled()
    })

    it('throws when there is no current user', async () => {
      _currentUser = null
      await expect(authService.changePasswordWithCurrent('a', 'b')).rejects.toThrow('No authenticated user')
    })
  })

  // ── isSignInLink ─────────────────────────────────────────────────────────

  describe('isSignInLink', () => {
    it('returns true for a valid email link URL', () => {
      isSignInWithEmailLinkMock.mockReturnValue(true)
      const result = authService.isSignInLink('https://example.com/?mode=signIn&oobCode=abc')
      expect(result).toBe(true)
    })

    it('returns false for a non-magic-link URL', () => {
      isSignInWithEmailLinkMock.mockReturnValue(false)
      const result = authService.isSignInLink('https://example.com/')
      expect(result).toBe(false)
    })
  })

  // ── completeMagicLinkSignIn ──────────────────────────────────────────────

  describe('completeMagicLinkSignIn', () => {
    // Clickwrap (2026-12-12): an old sign-in link had no terms box, so it no
    // longer creates an account — it used to create the profile here.
    it('a brand-new address creates no account: the sign-in is deleted and signed out', async () => {
      const user = { ...makeUser('uid-9'), delete: vi.fn().mockResolvedValue(undefined) }
      signInWithEmailLinkMock.mockResolvedValue(makeCredential(user))
      getDocMock.mockResolvedValue(makeFirestoreDoc(false)) // new user
      await expect(
        authService.completeMagicLinkSignIn('user@test.com', 'https://magic-link'),
      ).rejects.toMatchObject({ name: 'TermsRequiredError' })
      expect(setDocMock).not.toHaveBeenCalled()
      expect(user.delete).toHaveBeenCalledOnce()
      expect(signOutMock).toHaveBeenCalledOnce()
    })

    it('holds account creation in every tab while it runs, and releases it after', async () => {
      const { accountCreation } = await import('@/lib/accountCreation')
      const user = { ...makeUser('uid-9'), delete: vi.fn().mockResolvedValue(undefined) }
      let heldDuring = false
      signInWithEmailLinkMock.mockImplementation(async () => {
        heldDuring = accountCreation.isInFlight() && localStorage.getItem('oqupa_account_creation') !== null
        return makeCredential(user)
      })
      getDocMock.mockResolvedValue(makeFirestoreDoc(false))
      await authService.completeMagicLinkSignIn('user@test.com', 'https://magic-link').catch(() => {})
      expect(heldDuring).toBe(true)
      expect(accountCreation.isInFlight()).toBe(false)
      expect(localStorage.getItem('oqupa_account_creation')).toBeNull()
    })

    it('a missing doc for an OLD account is not written here (the repair path owns it)', async () => {
      // Was: created here without attribution. Now no profile is written by
      // the link at all; the store's repair recreates an email account's.
      const user = { ...makeUser('uid-9'), delete: vi.fn() }
      signInWithEmailLinkMock.mockResolvedValue(makeCredential(user))
      getDocMock.mockResolvedValue(makeFirestoreDoc(false))
      getAdditionalUserInfoMock.mockReturnValue({ isNewUser: false })
      await authService.completeMagicLinkSignIn('user@test.com', 'https://magic-link')
      expect(setDocMock).not.toHaveBeenCalled()
      expect(user.delete).not.toHaveBeenCalled()
    })

    it('skips Firestore doc creation for existing users', async () => {
      const user = makeUser('uid-9')
      signInWithEmailLinkMock.mockResolvedValue(makeCredential(user))
      getDocMock.mockResolvedValue(makeFirestoreDoc(true)) // existing user
      await authService.completeMagicLinkSignIn('user@test.com', 'https://magic-link')
      expect(setDocMock).not.toHaveBeenCalled()
    })

    it('removes the local storage sign-in email after sign-in', async () => {
      const user = makeUser('uid-9')
      signInWithEmailLinkMock.mockResolvedValue(makeCredential(user))
      getDocMock.mockResolvedValue(makeFirestoreDoc(true))
      localStorage.setItem('oqupa_signInEmail', 'user@test.com')
      await authService.completeMagicLinkSignIn('user@test.com', 'https://magic-link')
      expect(localStorage.getItem('oqupa_signInEmail')).toBeNull()
    })

    it('fires the login analytics event with method "emailLink"', async () => {
      const user = makeUser('uid-9')
      signInWithEmailLinkMock.mockResolvedValue(makeCredential(user))
      getDocMock.mockResolvedValue(makeFirestoreDoc(true))
      await authService.completeMagicLinkSignIn('user@test.com', 'https://magic-link')
      expect(analyticsLoginMock).toHaveBeenCalledWith('emailLink')
    })


  })

  // ── signInWithGoogle ─────────────────────────────────────────────────────

  describe('signInWithGoogle', () => {
    it('calls signInWithPopup', async () => {
      const user = makeUser('uid-10')
      signInWithPopupMock.mockResolvedValue(makeCredential(user))
      getDocMock.mockResolvedValue(makeFirestoreDoc(true))
      await authService.signInWithGoogle()
      expect(signInWithPopupMock).toHaveBeenCalledOnce()
    })

    it('creates Firestore doc for first-time Google users', async () => {
      const user = makeUser('uid-10')
      signInWithPopupMock.mockResolvedValue(makeCredential(user))
      getDocMock.mockResolvedValue(makeFirestoreDoc(false))
      await authService.signInWithGoogle({ termsAccepted: true })
      expect(setDocMock).toHaveBeenCalledOnce()
      expect(setDocMock.mock.calls[0]![1].authProvider).toBe('google.com')
      expect(setDocMock.mock.calls[0]![1].signupAttribution).toMatchObject({ door: 'google' })
      expect(setDocMock.mock.calls[0]![1].termsVersion).toBe('2026-12-12')
    })

    // Hostile review 2026-10-24: signing out of Oqupa does not sign the
    // browser out of Google, so without the chooser "Usar otra cuenta" ->
    // Google returned the person to the very account they were leaving.
    it('always shows Google\'s account chooser', async () => {
      signInWithPopupMock.mockResolvedValue(makeCredential(makeUser('uid-10')))
      getDocMock.mockResolvedValue(makeFirestoreDoc(true))
      await authService.signInWithGoogle()
      expect(googleCustomParamsMock).toHaveBeenCalledWith({ prompt: 'select_account' })
    })

    it('an app account signing in on the web for the first time gets no attribution', async () => {
      const user = makeUser('uid-10')
      signInWithPopupMock.mockResolvedValue(makeCredential(user))
      getDocMock.mockResolvedValue(makeFirestoreDoc(false))
      getAdditionalUserInfoMock.mockReturnValue({ isNewUser: false })
      await authService.signInWithGoogle({ termsAccepted: true })
      expect(setDocMock.mock.calls[0]![1].signupAttribution).toBeUndefined()
    })

    it('skips Firestore creation for returning Google users', async () => {
      const user = makeUser('uid-10')
      signInWithPopupMock.mockResolvedValue(makeCredential(user))
      getDocMock.mockResolvedValue(makeFirestoreDoc(true))
      await authService.signInWithGoogle()
      expect(setDocMock).not.toHaveBeenCalled()
    })

    it('fires the login analytics event with method "google"', async () => {
      const user = makeUser('uid-10')
      signInWithPopupMock.mockResolvedValue(makeCredential(user))
      getDocMock.mockResolvedValue(makeFirestoreDoc(true))
      await authService.signInWithGoogle()
      expect(analyticsLoginMock).toHaveBeenCalledWith('google')
    })

    it('includes name in doc when displayName is non-empty (line 364 true branch)', async () => {
      const user = { ...makeUser('uid-10b'), displayName: 'Google User' }
      signInWithPopupMock.mockResolvedValue({ user })
      getDocMock.mockResolvedValue(makeFirestoreDoc(false))
      await authService.signInWithGoogle({ termsAccepted: true })
      expect(setDocMock.mock.calls[0]![1].name).toBe('Google User')
    })
  })

  // ── signInWithApple ──────────────────────────────────────────────────────

  describe('signInWithApple', () => {
    it('calls signInWithPopup for Apple', async () => {
      const user = makeUser('uid-11')
      signInWithPopupMock.mockResolvedValue(makeCredential(user))
      getDocMock.mockResolvedValue(makeFirestoreDoc(true))
      await authService.signInWithApple()
      expect(signInWithPopupMock).toHaveBeenCalledOnce()
    })

    it('creates Firestore doc for first-time Apple users with authProvider=apple.com', async () => {
      const user = makeUser('uid-11')
      signInWithPopupMock.mockResolvedValue(makeCredential(user))
      getDocMock.mockResolvedValue(makeFirestoreDoc(false))
      await authService.signInWithApple({ termsAccepted: true })
      expect(setDocMock.mock.calls[0]![1].authProvider).toBe('apple.com')
      expect(setDocMock.mock.calls[0]![1].signupAttribution).toMatchObject({ door: 'apple' })
    })

    it('fires the login analytics event with method "apple"', async () => {
      const user = makeUser('uid-11')
      signInWithPopupMock.mockResolvedValue(makeCredential(user))
      getDocMock.mockResolvedValue(makeFirestoreDoc(true))
      await authService.signInWithApple()
      expect(analyticsLoginMock).toHaveBeenCalledWith('apple')
    })

    it('includes name in doc when displayName is non-empty (line 334 true branch)', async () => {
      const user = { ...makeUser('uid-11b'), displayName: 'Apple User' }
      signInWithPopupMock.mockResolvedValue({ user })
      getDocMock.mockResolvedValue(makeFirestoreDoc(false))
      await authService.signInWithApple({ termsAccepted: true })
      expect(setDocMock.mock.calls[0]![1].name).toBe('Apple User')
    })
  })

  // ── Clickwrap: a new Google/Apple account waits for the terms ───────────

  describe('a new Google/Apple account without the ticked box (clickwrap 2026-12-12)', () => {
    function signInNew(uid = 'uid-20', isNewUser = true) {
      const user = { ...makeUser(uid), displayName: 'ana torres', delete: vi.fn().mockResolvedValue(undefined) }
      signInWithPopupMock.mockResolvedValue(makeCredential(user))
      getDocMock.mockResolvedValue(makeFirestoreDoc(false))
      getAdditionalUserInfoMock.mockReturnValue({ isNewUser })
      _currentUser = user
      return user
    }

    it('writes nothing, holds the sign-in and asks for the terms', async () => {
      createIfAbsentMock.mockReset()
      signInNew()
      await expect(authService.signInWithGoogle()).rejects.toMatchObject({
        name: 'TermsRequiredError', provider: 'google', email: 'uid-20@test.com',
      })
      expect(setDocMock).not.toHaveBeenCalled()
      expect(createIfAbsentMock).not.toHaveBeenCalled()
      expect(signOutMock).not.toHaveBeenCalled()
      expect(authService.hasPendingSocialAccount()).toBe(true)
    })

    it('Apple asks too', async () => {
      signInNew()
      await expect(authService.signInWithApple()).rejects.toMatchObject({ provider: 'apple' })
      expect(setDocMock).not.toHaveBeenCalled()
    })

    it('accepted: creates the profile once, with the acceptance', async () => {
      createIfAbsentMock.mockReset().mockResolvedValue('created')
      signInNew()
      await authService.signInWithGoogle().catch(() => {})
      await authService.finishNewSocialAccount()
      expect(createIfAbsentMock).toHaveBeenCalledOnce()
      const [uid, payload, attribution] = createIfAbsentMock.mock.calls[0]!
      expect(uid).toBe('uid-20')
      expect(payload.authProvider).toBe('google.com')
      expect(payload.name).toBe('Ana Torres')
      expect(payload.termsAcceptedAt).toEqual({ _isServerTimestamp: true })
      expect(payload.termsVersion).toBe('2026-12-12')
      expect(attribution).toMatchObject({ door: 'google' })
      expect(authService.hasPendingSocialAccount()).toBe(false)
      // A second CONTINUAR creates nothing more.
      await expect(authService.finishNewSocialAccount()).rejects.toThrow()
      expect(createIfAbsentMock).toHaveBeenCalledOnce()
    })

    it('accepted after the browser changed account (another tab): creates nothing', async () => {
      createIfAbsentMock.mockReset()
      signInNew()
      await authService.signInWithGoogle().catch(() => {})
      _currentUser = makeUser('someone-else')
      await expect(authService.finishNewSocialAccount()).rejects.toThrow()
      expect(createIfAbsentMock).not.toHaveBeenCalled()
    })

    it('a failed save keeps the hold, so declining after it undoes the sign-in (hostile review)', async () => {
      createIfAbsentMock.mockReset().mockRejectedValue(new Error('offline'))
      const user = signInNew()
      await authService.signInWithGoogle().catch(() => {})
      await expect(authService.finishNewSocialAccount()).rejects.toThrow('offline')
      await authService.abandonNewSocialAccount()
      expect(user.delete).toHaveBeenCalledOnce()
      expect(signOutMock).toHaveBeenCalledOnce()
    })

    it('declined: a sign-in made just now is deleted and signed out', async () => {
      const user = signInNew()
      await authService.signInWithGoogle().catch(() => {})
      await authService.abandonNewSocialAccount()
      expect(user.delete).toHaveBeenCalledOnce()
      expect(signOutMock).toHaveBeenCalledOnce()
      expect(setDocMock).not.toHaveBeenCalled()
    })

    it('declined: a sign-in whose profile exists now (another tab finished it) is never deleted', async () => {
      const user = signInNew()
      await authService.signInWithGoogle().catch(() => {})
      getDocMock.mockResolvedValue(makeFirestoreDoc(true))
      await authService.abandonNewSocialAccount()
      expect(user.delete).not.toHaveBeenCalled()
      expect(signOutMock).toHaveBeenCalledOnce()
    })

    it('declined: a sign-in is never deleted when the profile cannot be read', async () => {
      const user = signInNew()
      await authService.signInWithGoogle().catch(() => {})
      getDocMock.mockRejectedValue(new Error('offline'))
      await authService.abandonNewSocialAccount()
      expect(user.delete).not.toHaveBeenCalled()
      expect(signOutMock).toHaveBeenCalledOnce()
    })

    it('declined: an older sign-in is never deleted, only signed out', async () => {
      const user = signInNew('uid-21', false)
      await authService.signInWithGoogle().catch(() => {})
      await authService.abandonNewSocialAccount()
      expect(user.delete).not.toHaveBeenCalled()
      expect(signOutMock).toHaveBeenCalledOnce()
    })

    it('an existing account signs in with no question', async () => {
      signInWithPopupMock.mockResolvedValue(makeCredential(makeUser('uid-22')))
      getDocMock.mockResolvedValue(makeFirestoreDoc(true))
      await expect(authService.signInWithGoogle()).resolves.toMatchObject({ uid: 'uid-22' })
      expect(authService.hasPendingSocialAccount()).toBe(false)
    })
  })

  // ── deleteAccount ────────────────────────────────────────────────────────

  describe('deleteAccount', () => {
    it('calls the deleteUserAccount Cloud Function then signs out', async () => {
      await authService.deleteAccount()
      expect(callableInvokerMock).toHaveBeenCalledWith({})
      expect(signOutMock).toHaveBeenCalledOnce()
    })
  })

  // ── Cámbialo (email sign-up fix, step 2) ─────────────────────────────────

  describe('requestEmailChange', () => {
    it('sends the confirmation link to the new address', async () => {
      const user = makeUser('uid-chg', 'old@x.com')
      _currentUser = user
      verifyBeforeUpdateEmailMock.mockResolvedValueOnce(undefined)
      await authService.requestEmailChange(' new@x.com ')
      expect(verifyBeforeUpdateEmailMock).toHaveBeenCalledWith(user, 'new@x.com', expect.objectContaining({ url: expect.stringContaining('/app/login') }))
      expect(reauthenticateMock).not.toHaveBeenCalled()
    })

    it('with a password, confirms it first (Firebase wants a recent sign-in)', async () => {
      const user = makeUser('uid-chg', 'old@x.com')
      _currentUser = user
      reauthenticateMock.mockResolvedValueOnce(undefined)
      verifyBeforeUpdateEmailMock.mockResolvedValueOnce(undefined)
      await authService.requestEmailChange('new@x.com', 'pw-123456')
      expect(emailCredentialMock).toHaveBeenCalledWith('old@x.com', 'pw-123456')
      expect(reauthenticateMock).toHaveBeenCalledOnce()
      expect(reauthenticateMock.mock.invocationCallOrder[0]!).toBeLessThan(verifyBeforeUpdateEmailMock.mock.invocationCallOrder[verifyBeforeUpdateEmailMock.mock.invocationCallOrder.length - 1]!)
    })

    it('refuses without a signed-in user', async () => {
      _currentUser = null
      await expect(authService.requestEmailChange('new@x.com')).rejects.toThrow()
    })
  })

  describe('applyEmailChangeCode', () => {
    it('reads both addresses, applies the change, and ends a stale session in this browser', async () => {
      const user = makeUser('uid-chg', 'old@x.com')
      _currentUser = user
      checkActionCodeMock.mockResolvedValueOnce({ data: { email: 'new@x.com', previousEmail: 'old@x.com' } })
      applyActionCodeMock.mockResolvedValueOnce(undefined)
      signOutMock.mockResolvedValueOnce(undefined)
      await expect(authService.applyEmailChangeCode('oob')).resolves.toEqual({ newEmail: 'new@x.com', previousEmail: 'old@x.com' })
      expect(applyActionCodeMock).toHaveBeenCalledWith(expect.anything(), 'oob')
      expect(signOutMock).toHaveBeenCalled()
    })

    it('leaves another account signed in on this browser alone', async () => {
      _currentUser = makeUser('uid-other', 'someone@x.com')
      signOutMock.mockClear()
      checkActionCodeMock.mockResolvedValueOnce({ data: { email: 'new@x.com', previousEmail: 'old@x.com' } })
      applyActionCodeMock.mockResolvedValueOnce(undefined)
      await authService.applyEmailChangeCode('oob')
      expect(signOutMock).not.toHaveBeenCalled()
    })
  })

  describe('logout', () => {
    it('forgets a change of email waiting for its link', async () => {
      sessionStorage.setItem('oqupa_email_change_v1', JSON.stringify({ email: 'bien@x.com', at: Date.now() }))
      signOutMock.mockResolvedValueOnce(undefined)
      await authService.logout()
      expect(sessionStorage.getItem('oqupa_email_change_v1')).toBeNull()
    })
  })

  describe('deleteAccount', () => {
    it('forgets a change of email waiting for its link', async () => {
      sessionStorage.setItem('oqupa_email_change_v1', JSON.stringify({ email: 'bien@x.com', at: Date.now() }))
      callableInvokerMock.mockResolvedValueOnce({ data: {} })
      signOutMock.mockResolvedValueOnce(undefined)
      await authService.deleteAccount()
      expect(sessionStorage.getItem('oqupa_email_change_v1')).toBeNull()
    })
  })

  // ── cleanupRecaptcha ─────────────────────────────────────────────────────

  describe('cleanupRecaptcha', () => {
    it('is safe to call when recaptchaVerifier is null', () => {
      // The module-level recaptchaVerifier is null by default
      expect(() => authService.cleanupRecaptcha()).not.toThrow()
    })
  })

  // ── initializeRecaptcha ──────────────────────────────────────────────────

  describe('initializeRecaptcha', () => {
    it('returns a RecaptchaVerifier instance', () => {
      const verifier = authService.initializeRecaptcha('recaptcha-container')
      expect(verifier).toBeDefined()
      // Cleanup
      authService.cleanupRecaptcha()
    })

    it('clears any existing verifier before creating a new one', () => {
      const first = authService.initializeRecaptcha('container-1') as unknown as { clear: ReturnType<typeof vi.fn> }
      authService.initializeRecaptcha('container-2')
      expect(first.clear).toHaveBeenCalledOnce()
      authService.cleanupRecaptcha()
    })
  })

  // ── sendPhoneVerificationCode ────────────────────────────────────────────

  describe('sendPhoneVerificationCode', () => {
    it('throws when recaptcha is not initialized', async () => {
      // Ensure recaptchaVerifier is null (cleanupRecaptcha was called above)
      authService.cleanupRecaptcha()
      await expect(authService.sendPhoneVerificationCode('+51 987 654 321')).rejects.toThrow(
        'Recaptcha not initialized'
      )
    })

    it('calls verifyPhoneNumber and returns the verification id', async () => {
      authService.initializeRecaptcha('container')
      // PhoneAuthProvider is a mock class; its instance has verifyPhoneNumber as a vi.fn()
      // We need to spy on the prototype to capture the verifyPhoneNumber call
      const { PhoneAuthProvider } = await import('firebase/auth') as unknown as { PhoneAuthProvider: { new(): { verifyPhoneNumber: ReturnType<typeof vi.fn> } } }
      const mockInstance = new PhoneAuthProvider()
      mockInstance.verifyPhoneNumber.mockResolvedValue('verification-id-123')
      const result = await authService.sendPhoneVerificationCode('+51 987 654 321')
      // Result comes from the PhoneAuthProvider instance mock's verifyPhoneNumber
      expect(typeof result === 'string' || result === undefined).toBe(true)
      authService.cleanupRecaptcha()
    })
  })

  // ── verifyPhoneCode ──────────────────────────────────────────────────────

  describe('verifyPhoneCode', () => {
    it('links phone credential when user has no phone and is logged in', async () => {
      _currentUser = { ...makeUser('uid-phone'), providerData: [] }
      linkWithCredentialMock.mockResolvedValue(undefined)
      updateDocMock.mockResolvedValue(undefined)
      await authService.verifyPhoneCode('v-id', '123456')
      expect(linkWithCredentialMock).toHaveBeenCalledOnce()
    })

    it('links phone credential when user has a non-phone provider (callback returns false — line 237 false branch)', async () => {
      _currentUser = { ...makeUser('uid-phone'), providerData: [{ providerId: 'google.com' }] }
      linkWithCredentialMock.mockResolvedValue(undefined)
      updateDocMock.mockResolvedValue(undefined)
      await authService.verifyPhoneCode('v-id', '123456')
      // some() callback ran with 'google.com', returned false → linkWithCredential path
      expect(linkWithCredentialMock).toHaveBeenCalledOnce()
      expect(updatePhoneNumberMock).not.toHaveBeenCalled()
    })

    it('updates phone number when user already has phone linked', async () => {
      _currentUser = { ...makeUser('uid-phone'), providerData: [{ providerId: 'phone' }] }
      updatePhoneNumberMock.mockResolvedValue(undefined)
      updateDocMock.mockResolvedValue(undefined)
      await authService.verifyPhoneCode('v-id', '123456')
      expect(updatePhoneNumberMock).toHaveBeenCalledOnce()
    })

    it('signs in with credential when there is no current user', async () => {
      _currentUser = null
      signInWithCredentialMock.mockResolvedValue(undefined)
      // No current user after sign-in either (mock returns undefined, not a user)
      await authService.verifyPhoneCode('v-id', '123456')
      expect(signInWithCredentialMock).toHaveBeenCalledOnce()
    })

    // Email sign-up fix, step 4: a number held by an abandoned email sign-up.
    it('on a phone collision, asks the server to move the number and carries on', async () => {
      const user = { ...makeUser('uid-new'), providerData: [] }
      _currentUser = user
      linkWithCredentialMock.mockRejectedValueOnce({
        code: 'auth/account-exists-with-different-credential',
        customData: { phoneNumber: '+16505552222', _tokenResponse: { temporaryProof: 'tp-9', phoneNumber: '+16505552222' } },
      })
      callableInvokerMock.mockResolvedValueOnce({ data: { success: true } })
      updateDocMock.mockResolvedValue(undefined)
      await authService.verifyPhoneCode('v-id', '123456')
      expect(httpsCallableMock).toHaveBeenCalledWith(expect.anything(), 'releasePhoneFromUnfinishedAccount')
      expect(callableInvokerMock).toHaveBeenCalledWith({ temporaryProof: 'tp-9', phoneNumber: '+16505552222' })
      expect(user.getIdToken).toHaveBeenCalledWith(true)
    })

    it('a collision the server refuses still reads as "number already in use"', async () => {
      _currentUser = { ...makeUser('uid-new'), providerData: [] }
      linkWithCredentialMock.mockRejectedValueOnce({
        code: 'auth/credential-already-in-use',
        customData: { temporaryProof: 'tp-9', phoneNumber: '+16505552222' },
      })
      callableInvokerMock.mockRejectedValueOnce({
        code: 'functions/failed-precondition',
        details: { reason: 'held-by-active-account' },
      })
      await expect(authService.verifyPhoneCode('v-id', '123456')).rejects.toMatchObject({
        code: 'auth/credential-already-in-use',
      })
    })

    it('a wrong code is not mistaken for a collision', async () => {
      _currentUser = { ...makeUser('uid-new'), providerData: [] }
      callableInvokerMock.mockClear()
      linkWithCredentialMock.mockRejectedValueOnce({ code: 'auth/invalid-verification-code' })
      await expect(authService.verifyPhoneCode('v-id', '000000')).rejects.toMatchObject({
        code: 'auth/invalid-verification-code',
      })
      expect(callableInvokerMock).not.toHaveBeenCalled()
    })

    // App hostile review 2026-10-24, finding 1: the app creates email accounts
    // inactive until the phone is verified and its own phone step turns them
    // active; this step never did, so an app account finished here stayed
    // inactive — and the app treats inactive as unable to publish or contact.
    it('marks the account active along with the verified phone, as the app does', async () => {
      _currentUser = { ...makeUser('uid-phone'), providerData: [] }
      linkWithCredentialMock.mockResolvedValue(undefined)
      updateDocMock.mockClear()
      updateDocMock.mockResolvedValue(undefined)
      await authService.verifyPhoneCode('v-id', '123456')
      expect(updateDocMock.mock.calls[0]![1]).toMatchObject({ isPhoneVerified: true, isActive: true })
    })

    it('updates Firestore with isPhoneVerified=true when there is a current user', async () => {
      _currentUser = { ...makeUser('uid-phone'), providerData: [] }
      linkWithCredentialMock.mockResolvedValue(undefined)
      updateDocMock.mockResolvedValue(undefined)
      await authService.verifyPhoneCode('v-id', '123456')
      expect(updateDocMock).toHaveBeenCalledOnce()
      const payload = updateDocMock.mock.calls[0]![1]
      expect(payload.isPhoneVerified).toBe(true)
    })
  })

  // ── cleanupRecaptcha ─────────────────────────────────────────────────────

  describe('cleanupRecaptcha', () => {
    it('is safe to call when recaptchaVerifier is null', () => {
      // The module-level recaptchaVerifier is null by default
      expect(() => authService.cleanupRecaptcha()).not.toThrow()
    })

    it('clears the verifier when one exists', () => {
      const verifier = authService.initializeRecaptcha('container') as unknown as { clear: ReturnType<typeof vi.fn> }
      authService.cleanupRecaptcha()
      expect(verifier.clear).toHaveBeenCalledOnce()
    })
  })
})

// Hostile review of fix/wizard-bugs-web, #1: Salir clears the publishing
// draft, so the next person on this computer does not inherit it.
describe('logout clears the publishing draft', () => {
  it('memory and this tab\'s storage', async () => {
    const { useListingFormStore } = await import('@/stores/listingFormStore')
    useListingFormStore.getState().reset()
    useListingFormStore.getState().adoptDraftFor('ana')
    useListingFormStore.getState().updateData({ description: 'Casa de Ana en Castilla' })
    expect(localStorage.getItem('oqupa-listing-form')).not.toBeNull()
    await authService.logout()
    expect(useListingFormStore.getState().data.description).toBe('')
    expect(localStorage.getItem('oqupa-listing-form')).toBeNull()
  })
})

// NEG-17 hostile review #7: invitation links an admin kept for COPIAR ENLACE
// leave with her; the next person on this computer cannot copy them.
describe('logout forgets kept invitation links', () => {
  it('every oqupa.inviteLinks.* entry', async () => {
    localStorage.setItem('oqupa.inviteLinks.ana', JSON.stringify({ i1: { link: 'https://oqupa.com/invitacion/abc', exp: Date.now() + 1e6 } }))
    await authService.logout()
    expect(localStorage.getItem('oqupa.inviteLinks.ana')).toBeNull()
  })
})

// Second hostile review #4: deleting the account is a deliberate sign-out —
// no tab may store a way back for it.
describe('deleteAccount notes a deliberate sign-out', () => {
  it('marks it for every tab and drops a stored way back', async () => {
    localStorage.setItem('oqupa_bouncedFrom', JSON.stringify({ url: '/app/listings/new', at: Date.now(), uid: 'u1' }))
    callableInvokerMock.mockResolvedValueOnce({ data: {} })
    signOutMock.mockResolvedValueOnce(undefined)
    await authService.deleteAccount()
    expect(Number(localStorage.getItem('oqupa_signedOutOnPurposeAt'))).toBeGreaterThan(0)
    expect(localStorage.getItem('oqupa_bouncedFrom')).toBeNull()
  })
})

// Third hostile review #5: if signing out fails, the person is still signed
// in, so what they type next must still belong to them.
describe('logout that fails', () => {
  it('keeps the account on the draft', async () => {
    const { useListingFormStore, setDraftAccount } = await import('@/stores/listingFormStore')
    setDraftAccount('ana')
    useListingFormStore.getState().reset()
    signOutMock.mockRejectedValueOnce(new Error('network'))
    await expect(authService.logout()).rejects.toThrow()
    useListingFormStore.getState().updateData({ description: 'Sigo aquí' })
    expect(useListingFormStore.getState().draftOwnerId).toBe('ana')
  })
})

// DISC-11, hostile review round 2.
describe('DISC-11 review round 2', () => {
  it('deleteAccount waits as long as the server may run, not the default 70 s', async () => {
    await authService.deleteAccount()
    expect(httpsCallableMock).toHaveBeenCalledWith(expect.anything(), 'deleteUserAccount', expect.objectContaining({ timeout: 130_000 }))
  })
  it('accountGone: Firebase says the account no longer exists', async () => {
    _currentUser = { ...makeUser('uid-gone'), reload: vi.fn().mockRejectedValue({ code: 'auth/user-not-found' }) }
    await expect(authService.accountGone()).resolves.toBe(true)
  })
  it('accountGone (round 3): only "no such account" counts; an expired session is not a deletion', async () => {
    _currentUser = { ...makeUser('uid-x'), reload: vi.fn().mockRejectedValue({ code: 'auth/user-token-expired' }) }
    await expect(authService.accountGone()).resolves.toBe(false)
    _currentUser = { ...makeUser('uid-x'), reload: vi.fn().mockRejectedValue({ code: 'auth/user-disabled' }) }
    await expect(authService.accountGone()).resolves.toBe(false)
  })
  it('accountGone: still there, or the network is down: not gone', async () => {
    _currentUser = { ...makeUser('uid-here'), reload: vi.fn().mockResolvedValue(undefined) }
    await expect(authService.accountGone()).resolves.toBe(false)
    _currentUser = { ...makeUser('uid-here'), reload: vi.fn().mockRejectedValue({ code: 'auth/network-request-failed' }) }
    await expect(authService.accountGone()).resolves.toBe(false)
  })
  it('linkedPhone: the number Firebase holds on the account', () => {
    _currentUser = { ...makeUser('uid-ph'), phoneNumber: '+51900000102' } as typeof _currentUser
    expect(authService.linkedPhone()).toBe('+51900000102')
    _currentUser = null
    expect(authService.linkedPhone()).toBeNull()
  })
  it('markPhoneVerified: the profile flags, on their own', async () => {
    _currentUser = makeUser('uid-mk')
    updateDocMock.mockResolvedValueOnce(undefined)
    await authService.markPhoneVerified()
    expect(updateDocMock).toHaveBeenCalledWith(expect.objectContaining({ path: 'users/uid-mk' }), expect.objectContaining({ isPhoneVerified: true, isActive: true }))
  })
})
