// ACC-17e — before an Apple-signed-in account is deleted, Apple asks again and
// the account's Sign in with Apple token is revoked. A cancelled re-prompt
// stops the deletion; a failed revoke never does (it is logged).
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const m = vi.hoisted(() => ({
  user: null as null | { uid: string; providerData: { providerId: string }[] },
  reauth: vi.fn(),
  credentialFromResult: vi.fn(),
  revoke: vi.fn(),
  scopes: [] as string[],
  providerIds: [] as string[],
}))

vi.mock('firebase/auth', () => ({
  OAuthProvider: class {
    providerId: string
    constructor(id: string) { this.providerId = id; m.providerIds.push(id) }
    addScope(s: string) { m.scopes.push(s) }
    static credentialFromResult(r: unknown) { return m.credentialFromResult(r) }
  },
  reauthenticateWithPopup: (...a: unknown[]) => m.reauth(...a),
  revokeAccessToken: (...a: unknown[]) => m.revoke(...a),
  browserPopupRedirectResolver: { resolver: true },
}))
vi.mock('@/lib/firebase', () => ({
  get auth() { return { get currentUser() { return m.user } } },
}))

const { confirmAppleBeforeDeletion, APPLE_CANCELLED } = await import('../appleRevoke')

const appleUser = () => ({ uid: 'u1', providerData: [{ providerId: 'apple.com' }] })
let warn: ReturnType<typeof vi.spyOn>

beforeEach(() => {
  m.user = appleUser()
  m.reauth.mockReset().mockResolvedValue({ user: m.user })
  m.credentialFromResult.mockReset().mockReturnValue({ accessToken: 'apple-access' })
  m.revoke.mockReset().mockResolvedValue(undefined)
  m.scopes = []
  m.providerIds = []
  warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
})
afterEach(() => warn.mockRestore())

describe('confirmAppleBeforeDeletion', () => {
  it('an account without Apple: nothing is asked, the deletion goes on', async () => {
    m.user = { uid: 'u1', providerData: [{ providerId: 'password' }, { providerId: 'google.com' }] }
    await expect(confirmAppleBeforeDeletion()).resolves.toEqual({ proceed: true, revoked: false })
    expect(m.reauth).not.toHaveBeenCalled()
    expect(m.revoke).not.toHaveBeenCalled()
  })

  it('nobody signed in: nothing is asked (the server refuses the deletion itself)', async () => {
    m.user = null
    await expect(confirmAppleBeforeDeletion()).resolves.toEqual({ proceed: true, revoked: false })
    expect(m.reauth).not.toHaveBeenCalled()
  })

  it('Apple asks again for this same user, then the access token is revoked', async () => {
    await expect(confirmAppleBeforeDeletion()).resolves.toEqual({ proceed: true, revoked: true })
    expect(m.providerIds).toEqual(['apple.com'])
    expect(m.reauth).toHaveBeenCalledWith(m.user, expect.objectContaining({ providerId: 'apple.com' }), expect.anything())
    expect(m.revoke).toHaveBeenCalledWith(expect.anything(), 'apple-access')
    expect(m.reauth.mock.invocationCallOrder[0]!).toBeLessThan(m.revoke.mock.invocationCallOrder[0]!)
  })

  it('an Apple account that also has a password is still revoked', async () => {
    m.user = { uid: 'u1', providerData: [{ providerId: 'password' }, { providerId: 'apple.com' }] }
    await expect(confirmAppleBeforeDeletion()).resolves.toEqual({ proceed: true, revoked: true })
  })

  for (const code of ['auth/popup-closed-by-user', 'auth/cancelled-popup-request', 'auth/user-cancelled']) {
    it(`a cancelled re-prompt (${code}) stops the deletion with a calm message`, async () => {
      m.reauth.mockRejectedValueOnce({ code })
      await expect(confirmAppleBeforeDeletion()).resolves.toEqual({ proceed: false, message: APPLE_CANCELLED })
      expect(m.revoke).not.toHaveBeenCalled()
    })
  }

  it('the calm message is Spanish with its accents', () => {
    expect(APPLE_CANCELLED).toMatch(/No se eliminó tu cuenta/)
    expect(APPLE_CANCELLED).toMatch(/Apple/)
  })

  it('a blocked window stops the deletion and says how to allow it', async () => {
    m.reauth.mockRejectedValueOnce({ code: 'auth/popup-blocked' })
    const r = await confirmAppleBeforeDeletion()
    expect(r.proceed).toBe(false)
    expect(r.proceed === false && r.message).toMatch(/ventanas emergentes/)
    expect(m.revoke).not.toHaveBeenCalled()
  })

  it('a different Apple ID stops the deletion: the account in use must be the one deleted', async () => {
    m.reauth.mockRejectedValueOnce({ code: 'auth/user-mismatch' })
    const r = await confirmAppleBeforeDeletion()
    expect(r.proceed).toBe(false)
    expect(r.proceed === false && r.message).toMatch(/misma cuenta de Apple/)
    expect(m.revoke).not.toHaveBeenCalled()
  })

  it('no connection: the deletion waits, said plainly', async () => {
    m.reauth.mockRejectedValueOnce({ code: 'auth/network-request-failed' })
    const r = await confirmAppleBeforeDeletion()
    expect(r.proceed).toBe(false)
    expect(r.proceed === false && r.message).toMatch(/conexión/)
  })

  it('a failed revoke is logged and never blocks the deletion', async () => {
    m.revoke.mockRejectedValueOnce({ code: 'auth/internal-error' })
    await expect(confirmAppleBeforeDeletion()).resolves.toEqual({ proceed: true, revoked: false })
    expect(warn).toHaveBeenCalled()
  })

  it('no access token back from Apple: logged, the deletion goes on', async () => {
    m.credentialFromResult.mockReturnValueOnce({})
    await expect(confirmAppleBeforeDeletion()).resolves.toEqual({ proceed: true, revoked: false })
    expect(m.revoke).not.toHaveBeenCalled()
    expect(warn).toHaveBeenCalled()
  })

  it('any other re-prompt failure is logged and never locks the person out of deleting', async () => {
    m.reauth.mockRejectedValueOnce({ code: 'auth/internal-error' })
    await expect(confirmAppleBeforeDeletion()).resolves.toEqual({ proceed: true, revoked: false })
    expect(m.revoke).not.toHaveBeenCalled()
    expect(warn).toHaveBeenCalled()
  })

  it('review #2/#3: asked to skip Apple (after a stop), nothing is asked and the deletion goes on, logged', async () => {
    await expect(confirmAppleBeforeDeletion({ skipApple: true })).resolves.toEqual({ proceed: true, revoked: false })
    expect(m.reauth).not.toHaveBeenCalled()
    expect(warn).toHaveBeenCalled()
  })

  it('the log never carries the token', async () => {
    m.revoke.mockRejectedValueOnce(new Error('boom'))
    await confirmAppleBeforeDeletion()
    expect(JSON.stringify(warn.mock.calls)).not.toContain('apple-access')
  })
})
