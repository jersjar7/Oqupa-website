// @vitest-environment jsdom
// ONB-02 — «Usar mi correo» (w-email), the neutral mismatch (w-email-nomatch),
// Olvidé mi contraseña (w-forgot) and its reply (w-forgot-sent).
// ADR-026: nothing on these screens says whether an address has an account.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'

const h = vi.hoisted(() => ({
  svc: { loginWithEmailAndPassword: vi.fn(), requestPasswordReset: vi.fn() },
  toast: { success: vi.fn(), error: vi.fn() },
}))
vi.mock('@/services/authService', () => ({ authService: h.svc }))
vi.mock('sonner', () => ({ toast: h.toast }))

const { default: EmailSignInPanel } = await import('../EmailSignInPanel')

const fail = (code: string) => Object.assign(new Error(code), { code })

function renderPanel(props: Partial<Parameters<typeof EmailSignInPanel>[0]> = {}) {
  const onSignedIn = vi.fn()
  const onCreateAccount = vi.fn()
  const utils = render(<EmailSignInPanel onSignedIn={onSignedIn} onCreateAccount={onCreateAccount} {...props} />)
  return { ...utils, onSignedIn, onCreateAccount }
}
function type(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
}
async function signIn(email: string, password: string) {
  type('Correo', email)
  type('Contraseña', password)
  fireEvent.click(screen.getByRole('button', { name: 'Entrar' }))
}

beforeEach(() => {
  Object.values(h.svc).forEach((f) => f.mockReset())
  h.toast.success.mockReset()
  h.toast.error.mockReset()
})
afterEach(cleanup)

describe('w-email', () => {
  it('draws the email step: title, two fields, the forgot link, ENTRAR and Crear cuenta', () => {
    renderPanel()
    expect(screen.getByRole('heading', { name: 'Entra con tu correo' })).toBeTruthy()
    expect(screen.getByLabelText('Correo')).toBeTruthy()
    expect((screen.getByLabelText('Contraseña') as HTMLInputElement).type).toBe('password')
    expect(screen.getByRole('button', { name: '¿Olvidaste tu contraseña?' })).toBeTruthy()
    expect(screen.getByText('¿Primera vez en Oqupa?')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Crear cuenta' })).toBeTruthy()
    // No terms line here: the one checkbox is at account creation (batch A note 1).
    expect(screen.queryByText(/Al continuar aceptas/)).toBeNull()
  })

  it('signs in and hands over the account', async () => {
    h.svc.loginWithEmailAndPassword.mockResolvedValue({ uid: 'u1' })
    const { onSignedIn } = renderPanel()
    await signIn(' carmen.silva@example.com ', 'Secreta1!')
    await waitFor(() => expect(onSignedIn).toHaveBeenCalledWith('u1'))
    // Passwords are never trimmed; the address is.
    expect(h.svc.loginWithEmailAndPassword).toHaveBeenCalledWith('carmen.silva@example.com', 'Secreta1!')
  })

  it('asks for a valid address and a password before trying', async () => {
    renderPanel()
    await signIn('carmen@', '')
    expect(await screen.findByText('Ingresa un correo válido.')).toBeTruthy()
    expect(screen.getByText('Escribe tu contraseña.')).toBeTruthy()
    expect(h.svc.loginWithEmailAndPassword).not.toHaveBeenCalled()
  })

  it('Crear cuenta goes to creating an account, with no address handed over', () => {
    const { onCreateAccount } = renderPanel()
    fireEvent.click(screen.getByRole('button', { name: 'Crear cuenta' }))
    expect(onCreateAccount).toHaveBeenCalledWith(null)
  })

  it('starts with the address it was given', () => {
    renderPanel({ initialEmail: 'nuevo@example.com', notice: 'Tu correo cambió. Entra con tu nuevo correo y tu contraseña.' })
    expect((screen.getByLabelText('Correo') as HTMLInputElement).value).toBe('nuevo@example.com')
    expect(screen.getByText('Tu correo cambió. Entra con tu nuevo correo y tu contraseña.')).toBeTruthy()
  })
})

describe('w-email-nomatch — the same words for a wrong password and an unknown address', () => {
  async function mismatchText(code: string) {
    h.svc.loginWithEmailAndPassword.mockRejectedValue(fail(code))
    const { container, unmount } = renderPanel()
    await signIn('carmen.silva@example.com', 'Secreta1!')
    await screen.findByText('El correo y la contraseña no coinciden.')
    const text = container.textContent
    unmount()
    return text
  }

  it('reads identically for every "no" Firebase can give', async () => {
    const wrong = await mismatchText('auth/wrong-password')
    const unknown = await mismatchText('auth/user-not-found')
    const invalid = await mismatchText('auth/invalid-credential')
    const invalidLogin = await mismatchText('auth/invalid-login-credentials')
    expect(unknown).toBe(wrong)
    expect(invalid).toBe(wrong)
    expect(invalidLogin).toBe(wrong)
  })

  it('offers both ways forward and the Google or Apple line', async () => {
    h.svc.loginWithEmailAndPassword.mockRejectedValue(fail('auth/invalid-credential'))
    const { onCreateAccount } = renderPanel()
    await signIn('carmen.silva@example.com', 'Secreta1!')
    await screen.findByText('El correo y la contraseña no coinciden.')
    expect(screen.getByText('¿Entraste con Google o Apple? Vuelve y usa ese botón.')).toBeTruthy()
    // The plain links of the first step give way to the two rows.
    expect(screen.queryByRole('button', { name: 'Crear cuenta' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /Crear mi cuenta con este correo/ }))
    expect(onCreateAccount).toHaveBeenCalledWith('carmen.silva@example.com')
  })

  it('the forgot row opens Olvidé mi contraseña with the address typed', async () => {
    h.svc.loginWithEmailAndPassword.mockRejectedValue(fail('auth/invalid-credential'))
    renderPanel()
    await signIn('carmen.silva@example.com', 'Secreta1!')
    await screen.findByText('El correo y la contraseña no coinciden.')
    fireEvent.click(screen.getByRole('button', { name: '¿Olvidaste tu contraseña?' }))
    expect(screen.getByRole('heading', { name: '¿Olvidaste tu contraseña?' })).toBeTruthy()
    expect((screen.getByLabelText('Correo') as HTMLInputElement).value).toBe('carmen.silva@example.com')
  })

  it('too many tries is said as such, without the ways forward', async () => {
    h.svc.loginWithEmailAndPassword.mockRejectedValue(fail('auth/too-many-requests'))
    renderPanel()
    await signIn('carmen.silva@example.com', 'Secreta1!')
    expect(await screen.findByText(/Demasiados intentos/)).toBeTruthy()
    expect(screen.queryByText('El correo y la contraseña no coinciden.')).toBeNull()
    expect(screen.queryByRole('button', { name: /Crear mi cuenta con este correo/ })).toBeNull()
  })
})

describe('w-forgot and w-forgot-sent', () => {
  function openForgot() {
    renderPanel()
    fireEvent.click(screen.getByRole('button', { name: '¿Olvidaste tu contraseña?' }))
  }

  it('draws the forgot step', () => {
    openForgot()
    expect(screen.getByRole('heading', { name: '¿Olvidaste tu contraseña?' })).toBeTruthy()
    expect(screen.getByText('Escribe tu correo y te enviamos un enlace para crear una nueva.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Enviar enlace' })).toBeTruthy()
  })

  async function sentText(outcome: 'ok' | string) {
    if (outcome === 'ok') h.svc.requestPasswordReset.mockResolvedValue(undefined)
    else h.svc.requestPasswordReset.mockRejectedValue(fail(outcome))
    const { container, unmount } = renderPanel({ startOn: 'forgot' })
    type('Correo', 'carmen.silva@example.com')
    fireEvent.click(screen.getByRole('button', { name: 'Enviar enlace' }))
    await screen.findByRole('heading', { name: 'Revisa tu correo' })
    const text = container.textContent
    unmount()
    return text
  }

  it('says the same whether or not the address has an account', async () => {
    const has = await sentText('ok')
    const hasNot = await sentText('auth/user-not-found')
    expect(hasNot).toBe(has)
    expect(has).toContain('Si hay una cuenta con carmen.silva@example.com, te llegó un enlace para crear una contraseña nueva.')
    expect(has).toContain('¿Entraste antes con Google o Apple? No necesitas contraseña: usa ese botón.')
  })

  it('Reenviar correo sends again and says so; Volver a entrar goes back to the email step', async () => {
    h.svc.requestPasswordReset.mockResolvedValue(undefined)
    renderPanel({ startOn: 'forgot' })
    type('Correo', 'carmen.silva@example.com')
    fireEvent.click(screen.getByRole('button', { name: 'Enviar enlace' }))
    await screen.findByRole('heading', { name: 'Revisa tu correo' })
    fireEvent.click(screen.getByRole('button', { name: 'Reenviar correo' }))
    await waitFor(() => expect(h.svc.requestPasswordReset).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(h.toast.success).toHaveBeenCalledWith('Te enviamos otro enlace.', expect.anything()))
    fireEvent.click(screen.getByRole('button', { name: 'Volver a entrar' }))
    expect(screen.getByRole('heading', { name: 'Entra con tu correo' })).toBeTruthy()
    expect((screen.getByLabelText('Correo') as HTMLInputElement).value).toBe('carmen.silva@example.com')
  })

  it('too many tries stays on the step and says so', async () => {
    h.svc.requestPasswordReset.mockRejectedValue(fail('auth/too-many-requests'))
    renderPanel({ startOn: 'forgot' })
    type('Correo', 'carmen.silva@example.com')
    fireEvent.click(screen.getByRole('button', { name: 'Enviar enlace' }))
    expect(await screen.findByText(/Demasiados intentos/)).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'Revisa tu correo' })).toBeNull()
  })

  it('a bad address is caught before sending', async () => {
    renderPanel({ startOn: 'forgot' })
    type('Correo', 'carmen@')
    fireEvent.click(screen.getByRole('button', { name: 'Enviar enlace' }))
    expect(await screen.findByText('Ingresa un correo válido.')).toBeTruthy()
    expect(h.svc.requestPasswordReset).not.toHaveBeenCalled()
  })
})
