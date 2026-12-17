// @vitest-environment jsdom
// ONB-03 — the page the confirmation link opens (oqupa.com/confirmar) as batch
// A draws it, behind webEmailSignUp: «Correo confirmado», greeting her by the
// first name, IR AL MAPA and the two small lines (w-emailok); a used or
// expired link reads «Este enlace ya no sirve» with ENTRAR (w-emailok-expired).
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'

const h = vi.hoisted(() => ({
  on: true,
  svc: {
    verifySetPasswordCode: vi.fn(),
    checkEmailVerificationCode: vi.fn(),
    applyEmailVerificationCode: vi.fn(),
    refreshSession: vi.fn(),
  },
  auth: {
    firebaseUser: null as { uid: string; email: string; emailVerified: boolean } | null,
    user: null as { name?: string } | null,
    isLoading: false,
    refreshFirebaseUser: vi.fn(),
  },
  openEntrar: vi.fn(),
  openEntrarAt: vi.fn(),
}))
vi.mock('@/services/authService', () => ({ authService: h.svc }))
vi.mock('@/stores/authStore', () => {
  const useAuthStore = Object.assign(() => h.auth, { getState: () => h.auth })
  return { useAuthStore }
})
vi.mock('@/app/features/entrar/emailSignUp', async (orig) => ({
  ...(await orig<typeof import('@/app/features/entrar/emailSignUp')>()),
  useEmailSignUp: () => h.on,
}))
vi.mock('@/app/features/entrar/entrarStore', () => ({
  useEntrarStore: { getState: () => ({ openEntrar: h.openEntrar, openEntrarAt: h.openEntrarAt }) },
}))

const { default: SetPasswordPage } = await import('../SetPasswordPage')

function Where() {
  const l = useLocation()
  return <div data-testid="where">{l.pathname}</div>
}
function renderConfirmar(search = '?oobCode=GOOD') {
  return render(
    <MemoryRouter initialEntries={[`/confirmar${search}`]}>
      <Routes>
        <Route path="/confirmar" element={<SetPasswordPage mode="verifyEmail" />} />
        <Route path="/app/auth/set-password" element={<SetPasswordPage />} />
        <Route path="*" element={<div />} />
      </Routes>
      <Where />
    </MemoryRouter>,
  )
}
const where = () => screen.getByTestId('where').textContent

beforeEach(() => {
  h.on = true
  Object.values(h.svc).forEach((f) => f.mockReset())
  h.svc.checkEmailVerificationCode.mockResolvedValue('carmen.silva@example.com')
  h.svc.applyEmailVerificationCode.mockResolvedValue(undefined)
  h.auth.firebaseUser = null
  h.auth.user = null
  h.auth.refreshFirebaseUser.mockReset().mockResolvedValue(null)
  h.openEntrar.mockReset()
  h.openEntrarAt.mockReset()
})
afterEach(cleanup)

describe('w-emailok', () => {
  it('confirms, greets her by the first name, and draws IR AL MAPA and the two lines', async () => {
    h.auth.firebaseUser = { uid: 'u1', email: 'carmen.silva@example.com', emailVerified: false }
    h.auth.user = { name: 'Carmen Rosa Silva Paredes' }
    renderConfirmar()
    expect(await screen.findByRole('heading', { name: 'Correo confirmado' })).toBeTruthy()
    expect(h.svc.applyEmailVerificationCode).toHaveBeenCalledWith('GOOD')
    expect(screen.getByText('Listo, Carmen. Ya puedes guardar casas y seguir inmobiliarias.')).toBeTruthy()
    expect(screen.getByText('¿Creaste tu cuenta en la app? Vuelve a la app: ya lo sabe.')).toBeTruthy()
    expect(screen.getByText('Para contactar o publicar te pediremos tu celular, una sola vez.')).toBeTruthy()
    // This browser is signed in as her: the session learns it at once.
    await waitFor(() => expect(h.svc.refreshSession).toHaveBeenCalled())
    fireEvent.click(screen.getByRole('button', { name: 'Ir al mapa' }))
    expect(where()).toBe('/explorar')
  })

  it('opened where nobody (or somebody else) is signed in: no name, nobody else\'s session touched', async () => {
    h.auth.firebaseUser = { uid: 'u2', email: 'otra@example.com', emailVerified: true }
    h.auth.user = { name: 'Otra Persona' }
    renderConfirmar()
    expect(await screen.findByText('Listo. Ya puedes guardar casas y seguir inmobiliarias.')).toBeTruthy()
    expect(h.svc.refreshSession).not.toHaveBeenCalled()
  })

  it('mode=verifyEmail on the old link page shows the same', async () => {
    render(
      <MemoryRouter initialEntries={['/app/auth/set-password?mode=verifyEmail&oobCode=GOOD']}>
        <Routes><Route path="/app/auth/set-password" element={<SetPasswordPage />} /></Routes>
      </MemoryRouter>,
    )
    expect(await screen.findByRole('heading', { name: 'Correo confirmado' })).toBeTruthy()
  })

  it('an undo-email code is never applied here (still refused by the service)', async () => {
    h.svc.checkEmailVerificationCode.mockRejectedValue(Object.assign(new Error('x'), { code: 'auth/invalid-action-code' }))
    renderConfirmar()
    expect(await screen.findByRole('heading', { name: 'Este enlace ya no sirve' })).toBeTruthy()
    expect(h.svc.applyEmailVerificationCode).not.toHaveBeenCalled()
  })
})

describe('w-emailok-expired', () => {
  beforeEach(() => {
    h.svc.checkEmailVerificationCode.mockRejectedValue(Object.assign(new Error('x'), { code: 'auth/expired-action-code' }))
  })

  it('draws the words and ENTRAR', async () => {
    renderConfirmar()
    expect(await screen.findByRole('heading', { name: 'Este enlace ya no sirve' })).toBeTruthy()
    expect(screen.getByText('Venció, o pediste uno más nuevo. Entra a Oqupa y te enviamos otro.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Entrar' })).toBeTruthy()
  })

  it('a missing code reads the same', async () => {
    renderConfirmar('')
    expect(await screen.findByRole('heading', { name: 'Este enlace ya no sirve' })).toBeTruthy()
  })

  it('ENTRAR, signed out: the Entrar window over the map', async () => {
    renderConfirmar()
    fireEvent.click(await screen.findByRole('button', { name: 'Entrar' }))
    expect(where()).toBe('/explorar')
    expect(h.openEntrar).toHaveBeenCalled()
  })

  it('ENTRAR, signed in and not confirmed: straight to «Revisa tu correo», where REENVIAR is', async () => {
    h.auth.firebaseUser = { uid: 'u1', email: 'carmen.silva@example.com', emailVerified: false }
    renderConfirmar()
    fireEvent.click(await screen.findByRole('button', { name: 'Entrar' }))
    expect(h.openEntrarAt).toHaveBeenCalledWith({ view: 'verify-email' })
    expect(where()).toBe('/explorar')
  })

  it('ENTRAR, signed in and already confirmed: the map', async () => {
    h.auth.firebaseUser = { uid: 'u1', email: 'carmen.silva@example.com', emailVerified: true }
    renderConfirmar()
    fireEvent.click(await screen.findByRole('button', { name: 'Entrar' }))
    expect(where()).toBe('/explorar')
    expect(h.openEntrar).not.toHaveBeenCalled()
    expect(h.openEntrarAt).not.toHaveBeenCalled()
  })
})

describe('switch off', () => {
  it('the old confirmation page, exactly as before', async () => {
    h.on = false
    renderConfirmar()
    expect(await screen.findByText(/correo verificado/i)).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'Correo confirmado' })).toBeNull()
  })
})
