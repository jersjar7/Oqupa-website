// @vitest-environment jsdom
// ONB-04 — w-verifygate (concept C61): an account whose email is not
// confirmed presses Contactar. The same step as «Revisa tu correo» (ONB-03),
// with the gate's words: «Confirma tu correo», REENVIAR CORREO, Cámbialo; the
// (x) closes it. It moves on by itself only when Firebase says confirmed.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor, act } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

const h = vi.hoisted(() => ({
  svc: {
    sendEmailVerificationToCurrentUser: vi.fn(),
    requestEmailChange: vi.fn(),
    refreshSession: vi.fn(),
    updateUserName: vi.fn(),
  },
  create: vi.fn(),
  toast: vi.fn(),
  auth: {
    firebaseUser: null as null | { uid: string; email: string; emailVerified: boolean },
    refreshFirebaseUser: vi.fn(),
  },
  remember: vi.fn(),
}))
vi.mock('@/services/authService', () => ({ authService: h.svc }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: () => h.auth }))
vi.mock('@/app/features/auth/lib/createEmailAccount', () => ({
  createEmailAccount: h.create,
  isProfileSaveFailure: (e: unknown) => Boolean(e && typeof e === 'object' && 'profileSaveFailed' in e),
}))
vi.mock('@/app/features/auth/components/ProfileSaveRetry', () => ({ default: () => <p>retry</p> }))
vi.mock('@/app/features/ajustes/accountToast', () => ({ accountToast: h.toast }))
vi.mock('@/lib/emailChange', async (orig) => ({
  ...(await orig<typeof import('@/lib/emailChange')>()),
  rememberPendingEmailChange: h.remember,
}))

const { default: SignUpPanel } = await import('../SignUpPanel')

const EMAIL = 'carmen.silva@example.com'

function renderPanel(props: Partial<Parameters<typeof SignUpPanel>[0]> = {}) {
  const cb = {
    onSignIn: vi.fn(),
    onForgot: vi.fn(),
    onConfirmed: vi.fn(),
    onNotNow: vi.fn(),
    onStepChange: vi.fn(),
    onSessionEnded: vi.fn(),
  }
  const utils = render(
    <MemoryRouter>
      <SignUpPanel {...cb} {...props} />
    </MemoryRouter>,
  )
  return { ...utils, ...cb }
}
const type = (label: string | RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))

beforeEach(() => {
  Object.values(h.svc).forEach((f) => f.mockReset())
  h.create.mockReset()
  h.toast.mockReset()
  h.remember.mockReset()
  h.auth.firebaseUser = null
  h.auth.refreshFirebaseUser.mockReset().mockImplementation(async () => h.auth.firebaseUser)
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('w-verifygate', () => {
  function gate() {
    h.auth.firebaseUser = { uid: 'u1', email: EMAIL, emailVerified: false }
    return renderPanel({ startOn: 'verify', gate: true })
  }

  it('draws the gate: «Confirma tu correo», the line with the address, REENVIAR CORREO and Cámbialo', () => {
    gate()
    expect(screen.getByRole('heading', { name: 'Confirma tu correo' })).toBeTruthy()
    const line = screen.getByText(/Para contactar y publicar/)
    expect(line.textContent).toBe(`Para contactar y publicar, abre el enlace que te enviamos a ${EMAIL}.`)
    expect(screen.getByRole('button', { name: 'Reenviar correo' })).toBeTruthy()
    expect(screen.getByText('¿No es tu correo?')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Cámbialo' })).toBeTruthy()
  })

  it('has none of step 3\'s other lines: no «Revisa tu correo», no spam line, no «Ahora no»', () => {
    gate()
    expect(screen.queryByRole('heading', { name: 'Revisa tu correo' })).toBeNull()
    expect(screen.queryByText('Si no lo ves, mira en Spam o Promociones.')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Ahora no' })).toBeNull()
  })

  it('REENVIAR CORREO sends the link again, with the countdown', async () => {
    h.svc.sendEmailVerificationToCurrentUser.mockResolvedValue(undefined)
    gate()
    click('Reenviar correo')
    await waitFor(() => expect(h.svc.sendEmailVerificationToCurrentUser).toHaveBeenCalledTimes(1))
    expect(await screen.findByRole('button', { name: /Reenviar en 1:00|Reenviar en 0:59/ })).toBeTruthy()
  })

  it('moves on only once Firebase says confirmed, the session refreshed first', async () => {
    const { onConfirmed } = gate()
    act(() => { window.dispatchEvent(new Event('focus')) })
    await act(async () => {})
    expect(onConfirmed).not.toHaveBeenCalled()
    h.auth.firebaseUser = { uid: 'u1', email: EMAIL, emailVerified: true }
    act(() => { window.dispatchEvent(new Event('focus')) })
    await waitFor(() => expect(onConfirmed).toHaveBeenCalledWith('u1'))
    expect(h.svc.refreshSession).toHaveBeenCalled()
    // No name is invented: the gate never had one.
    expect(h.svc.updateUserName).not.toHaveBeenCalled()
  })

  it('Cámbialo opens Cambia tu correo; CANCELAR comes back to the gate', () => {
    gate()
    click('Cámbialo')
    expect(screen.getByRole('heading', { name: 'Cambia tu correo' })).toBeTruthy()
    click('Cancelar')
    expect(screen.getByRole('heading', { name: 'Confirma tu correo' })).toBeTruthy()
  })

  it('after a change, the gate names the new address', async () => {
    h.svc.requestEmailChange.mockResolvedValue(undefined)
    gate()
    click('Cámbialo')
    type('Correo', 'carmen.nueva@example.com')
    click('Enviar enlace')
    expect(await screen.findByRole('heading', { name: 'Confirma tu correo' })).toBeTruthy()
    expect(screen.getByText(/Para contactar y publicar/).textContent).toContain('carmen.nueva@example.com')
  })
})
