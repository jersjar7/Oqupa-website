// @vitest-environment jsdom
// ONB-02 — the sign-in page's email step and Olvidé mi contraseña as pages,
// for every door that still arrives at an address (a guard's redirect, the
// link after a change of email, an old bookmark). Behind webEmailSignIn.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'

const h = vi.hoisted(() => ({
  on: true,
  svc: {
    loginWithEmailAndPassword: vi.fn(),
    requestPasswordReset: vi.fn(),
    signInWithGoogle: vi.fn(),
    abandonNewSocialAccount: vi.fn(async () => {}),
  },
}))
vi.mock('@/services/authService', () => ({ authService: h.svc }))
vi.mock('@/stores/authStore', () => ({
  useAuthStore: { getState: () => ({ refreshUser: () => Promise.resolve(), ensureProfile: () => Promise.resolve() }) },
}))
vi.mock('@/app/features/listings/contactFunnel', () => ({
  CONTACT_GATE_STEPS: { signedIn: 'signed_in' }, pendingContactErrand: () => null, logContactMilestone: vi.fn(),
}))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('@/app/features/entrar/emailSignIn', async (orig) => ({
  ...(await orig<typeof import('@/app/features/entrar/emailSignIn')>()),
  useEmailSignIn: () => h.on,
}))

const { default: PasswordLoginPage } = await import('../PasswordLoginPage')
const { default: ForgotPasswordPage } = await import('../ForgotPasswordPage')

function Where() {
  const l = useLocation()
  const s = l.state as { email?: string } | null
  return <div data-testid="where">{l.pathname + l.search + (s?.email ? ` state:${s.email}` : '')}</div>
}
function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/app/login" element={<PasswordLoginPage />} />
        <Route path="/app/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="*" element={<div />} />
      </Routes>
      <Where />
    </MemoryRouter>,
  )
}
const where = () => screen.getByTestId('where').textContent
const fail = (code: string) => Object.assign(new Error(code), { code })

beforeEach(() => {
  h.on = true
  Object.values(h.svc).forEach((f) => f.mockReset())
})
afterEach(cleanup)

describe('/app/login?correo=1', () => {
  it('is the drawn email step', () => {
    renderAt('/app/login?correo=1')
    expect(screen.getByRole('heading', { name: 'Entra con tu correo' })).toBeTruthy()
  })

  it('after a change of email it starts with the new address and says why', () => {
    renderAt('/app/login?correo=1&cambio=1&email=nuevo%40example.com')
    expect((screen.getByLabelText('Correo') as HTMLInputElement).value).toBe('nuevo@example.com')
    expect(screen.getByText('Tu correo cambió. Entra con tu nuevo correo y tu contraseña.')).toBeTruthy()
  })

  it('Atrás goes to Google and the email link', () => {
    renderAt('/app/login?correo=1')
    fireEvent.click(screen.getByRole('button', { name: 'Atrás' }))
    expect(where()).toBe('/app/login')
  })

  it('«Crear mi cuenta con este correo» hands the address over out of the address bar', async () => {
    h.svc.loginWithEmailAndPassword.mockRejectedValue(fail('auth/invalid-credential'))
    renderAt('/app/login?correo=1')
    fireEvent.change(screen.getByLabelText('Correo'), { target: { value: 'carmen.silva@example.com' } })
    fireEvent.change(screen.getByLabelText('Contraseña'), { target: { value: 'Secreta1!' } })
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }))
    await screen.findByText('El correo y la contraseña no coinciden.')
    fireEvent.click(screen.getByRole('button', { name: /Crear mi cuenta con este correo/ }))
    expect(where()).toBe('/app/register state:carmen.silva@example.com')
  })

  it('without ?correo=1 the page is as before', () => {
    renderAt('/app/login')
    expect(screen.getByRole('heading', { name: 'Entra a Oqupa' })).toBeTruthy()
  })
})

describe('/app/forgot-password', () => {
  it('is the drawn forgot step, and its reply', async () => {
    h.svc.requestPasswordReset.mockRejectedValue(fail('auth/user-not-found'))
    renderAt('/app/forgot-password')
    expect(screen.getByRole('heading', { name: '¿Olvidaste tu contraseña?' })).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Correo'), { target: { value: 'nadie@example.com' } })
    fireEvent.click(screen.getByRole('button', { name: 'Enviar enlace' }))
    expect(await screen.findByRole('heading', { name: 'Revisa tu correo' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Volver a entrar' }))
    await waitFor(() => expect(where()).toBe('/app/login?correo=1'))
  })

  it('switch off: the page as before', () => {
    h.on = false
    renderAt('/app/forgot-password')
    expect(screen.getByRole('heading', { name: 'Crear o recuperar contraseña' })).toBeTruthy()
  })
})

// COV-07 — w-forgot-offline (C83): no connection while asking for the link.
// One red line with its (!) under the field; the address itself is fine, so
// the field is not marked, and ENVIAR ENLACE works again.
describe('w-forgot-offline', () => {
  it('says so under the field and keeps the address', async () => {
    h.svc.requestPasswordReset.mockRejectedValue(fail('auth/network-request-failed'))
    renderAt('/app/forgot-password')
    fireEvent.change(screen.getByLabelText('Correo'), { target: { value: 'carmen.silva@example.com' } })
    fireEvent.click(screen.getByRole('button', { name: 'Enviar enlace' }))
    const line = await screen.findByRole('alert')
    expect(line.textContent).toBe('Error de conexión a internet. Verifica tu conexión e intenta de nuevo.')
    expect(line.querySelector('svg')).toBeTruthy()
    const field = screen.getByLabelText('Correo') as HTMLInputElement
    expect(field.value).toBe('carmen.silva@example.com')
    expect(field.getAttribute('aria-invalid')).toBeNull()
    h.svc.requestPasswordReset.mockResolvedValue(undefined)
    fireEvent.click(screen.getByRole('button', { name: 'Enviar enlace' }))
    await waitFor(() => expect(h.svc.requestPasswordReset).toHaveBeenCalledTimes(2))
  })

  it('a mistyped address still marks the field, with the (!)', async () => {
    renderAt('/app/forgot-password')
    fireEvent.change(screen.getByLabelText('Correo'), { target: { value: 'carmen' } })
    fireEvent.click(screen.getByRole('button', { name: 'Enviar enlace' }))
    const line = await screen.findByRole('alert')
    expect(line.querySelector('svg')).toBeTruthy()
    expect(screen.getByLabelText('Correo').getAttribute('aria-invalid')).toBe('true')
  })
})
