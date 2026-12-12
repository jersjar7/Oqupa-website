// @vitest-environment node
// PUB-11: the account emails ("Confirma tu correo en Oqupa", "Restablece tu
// contraseña", "Confirma tu nuevo correo") are sent by our server on Oqupa's
// layout when its `accountEmails` switch is on. The website asks the server
// first; when the server does not take the request (switch off, or it cannot
// be reached) the caller sends Firebase's email exactly as today, so the
// person always gets a link. An answer the person must see (too many tries,
// address taken, sign in again) comes back as the Firebase code the pages
// already handle.
import { describe, it, expect, vi, beforeEach } from 'vitest'

const m = vi.hoisted(() => ({ invoke: vi.fn(), httpsCallable: vi.fn() }))
vi.mock('firebase/functions', () => ({
  getFunctions: vi.fn(() => ({ region: 'southamerica-east1' })),
  httpsCallable: (...a: unknown[]) => m.httpsCallable(...a),
}))

const { requestServerAccountEmail } = await import('../accountEmails')

beforeEach(() => {
  m.invoke.mockReset()
  m.httpsCallable.mockReset().mockReturnValue(m.invoke)
})

describe('requestServerAccountEmail', () => {
  it('calls requestAccountEmail in southamerica-east1 with the kind and the fields', async () => {
    m.invoke.mockResolvedValue({ data: { handled: true } })
    await expect(requestServerAccountEmail('emailChange', { newEmail: 'n@example.com' })).resolves.toBe(true)
    expect(m.httpsCallable.mock.calls[0]![1]).toBe('requestAccountEmail')
    expect(m.invoke).toHaveBeenCalledWith({ kind: 'emailChange', newEmail: 'n@example.com' })
  })

  it('switch off ({handled: false}): false, so the caller sends Firebase\'s email', async () => {
    m.invoke.mockResolvedValue({ data: { handled: false } })
    await expect(requestServerAccountEmail('verifyEmail')).resolves.toBe(false)
  })

  it('anything but handled: true counts as not handled', async () => {
    m.invoke.mockResolvedValue({ data: {} })
    await expect(requestServerAccountEmail('verifyEmail')).resolves.toBe(false)
    m.invoke.mockResolvedValue(undefined)
    await expect(requestServerAccountEmail('verifyEmail')).resolves.toBe(false)
  })

  it('the server unreachable or failing without a person-facing answer: false (Firebase sends instead)', async () => {
    m.invoke.mockRejectedValue(Object.assign(new Error('internal'), { code: 'functions/internal' }))
    await expect(requestServerAccountEmail('passwordReset', { email: 'a@example.com' })).resolves.toBe(false)
    m.invoke.mockRejectedValue(Object.assign(new Error('not found'), { code: 'functions/not-found' }))
    await expect(requestServerAccountEmail('passwordReset', { email: 'a@example.com' })).resolves.toBe(false)
  })

  it.each([
    ['auth/too-many-requests'],
    ['auth/requires-recent-login'],
    ['auth/email-already-in-use'],
    ['auth/invalid-new-email'],
    ['auth/invalid-email'],
  ])('a person-facing answer (%s) is thrown with that Firebase code', async (authCode) => {
    m.invoke.mockRejectedValue(Object.assign(new Error('x'), { code: 'functions/failed-precondition', details: { authCode } }))
    await expect(requestServerAccountEmail('emailChange', { newEmail: 'n@example.com' })).rejects.toMatchObject({ code: authCode })
  })

  it('a code that is not an auth/ code is not trusted as one', async () => {
    m.invoke.mockRejectedValue(Object.assign(new Error('x'), { code: 'functions/internal', details: { authCode: '<script>' } }))
    await expect(requestServerAccountEmail('verifyEmail')).resolves.toBe(false)
  })
})
