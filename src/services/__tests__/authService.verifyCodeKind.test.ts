// @vitest-environment jsdom
// PUB-11, hostile review round 2 #4: /confirmar (and mode=verifyEmail on the
// link page) applies a code only when Firebase says it IS an email
// confirmation. An "undo email change" code (RECOVER_EMAIL), sent to the
// old — possibly mistyped, possibly a stranger's — address, must never be
// applied through this door; the link page already refuses it under its own
// mode (hostile review 2026-10-24, finding 1).
import { describe, it, expect, vi, beforeEach } from 'vitest'

const m = vi.hoisted(() => ({ checkActionCode: vi.fn(), applyActionCode: vi.fn() }))
vi.mock('firebase/auth', () => ({
  OAuthProvider: class { addScope = vi.fn() },
  GoogleAuthProvider: class { setCustomParameters = vi.fn() },
  browserPopupRedirectResolver: {},
  RecaptchaVerifier: class { clear = vi.fn() },
  PhoneAuthProvider: class { verifyPhoneNumber = vi.fn() },
  EmailAuthProvider: { credential: vi.fn() },
  checkActionCode: (...a: unknown[]) => m.checkActionCode(...a),
  applyActionCode: (...a: unknown[]) => m.applyActionCode(...a),
}))
vi.mock('firebase/firestore', () => ({ doc: vi.fn(), setDoc: vi.fn(), updateDoc: vi.fn(), getDoc: vi.fn(), serverTimestamp: vi.fn() }))
vi.mock('firebase/functions', () => ({ getFunctions: vi.fn(() => ({})), httpsCallable: vi.fn(() => vi.fn()) }))
vi.mock('@/lib/profileRepair', () => ({ createProfileIfAbsent: vi.fn() }))
vi.mock('@/lib/firebase', () => ({ auth: { currentUser: null }, db: {} }))
vi.mock('@/lib/analytics', () => ({ AnalyticsLogger: { registrationCompleted: vi.fn(), loginCompleted: vi.fn() } }))

const { authService } = await import('../authService')

beforeEach(() => { m.checkActionCode.mockReset(); m.applyActionCode.mockReset() })

describe('checkEmailVerificationCode only accepts an email-confirmation code', () => {
  it('VERIFY_EMAIL: returns the address', async () => {
    m.checkActionCode.mockResolvedValue({ operation: 'VERIFY_EMAIL', data: { email: 'c@example.com' } })
    await expect(authService.checkEmailVerificationCode('X')).resolves.toBe('c@example.com')
  })

  it.each(['RECOVER_EMAIL', 'VERIFY_AND_CHANGE_EMAIL', 'PASSWORD_RESET', 'EMAIL_SIGNIN', 'REVERT_SECOND_FACTOR_ADDITION'])(
    '%s: refused, so the page never applies it',
    async (operation) => {
      m.checkActionCode.mockResolvedValue({ operation, data: { email: 'c@example.com' } })
      await expect(authService.checkEmailVerificationCode('X')).rejects.toThrow()
      expect(m.applyActionCode).not.toHaveBeenCalled()
    },
  )
})

// Round 3 #1: the email-change step of the link page applies only an
// email-change code. An undo code sent to the old address, edited into
// mode=verifyAndChangeEmail, must not restore that address.
describe('applyEmailChangeCode only accepts an email-change code', () => {
  it('VERIFY_AND_CHANGE_EMAIL: applied', async () => {
    m.checkActionCode.mockResolvedValue({ operation: 'VERIFY_AND_CHANGE_EMAIL', data: { email: 'n@example.com', previousEmail: 'o@example.com' } })
    await expect(authService.applyEmailChangeCode('X')).resolves.toEqual({ newEmail: 'n@example.com', previousEmail: 'o@example.com' })
    expect(m.applyActionCode).toHaveBeenCalledTimes(1)
  })

  it.each(['RECOVER_EMAIL', 'VERIFY_EMAIL', 'PASSWORD_RESET'])('%s: refused, never applied', async (operation) => {
    m.checkActionCode.mockResolvedValue({ operation, data: { email: 'o@example.com', previousEmail: 'n@example.com' } })
    await expect(authService.applyEmailChangeCode('X')).rejects.toThrow()
    expect(m.applyActionCode).not.toHaveBeenCalled()
  })
})
