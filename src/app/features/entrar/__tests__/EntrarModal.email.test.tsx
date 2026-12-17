// @vitest-environment jsdom
// ONB-02 — with webEmailSignIn on, «Usar mi correo» opens the email step
// inside the same Entrar window (w-email) instead of leaving for the sign-in
// page. A sign-in there follows the window's rules: a finished account stays
// on the page; anything unfinished goes through the steps (email confirmation
// is never skipped).
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor, act } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'

const h = vi.hoisted(() => ({
  on: true,
  auth: {
    firebaseUser: null as { uid: string; emailVerified: boolean } | null,
    user: null as { name?: string; isPhoneVerified?: boolean } | null,
    isLoading: false,
    isInitialized: true,
  },
  svc: {
    signInWithGoogle: vi.fn(),
    signInWithApple: vi.fn(),
    finishNewSocialAccount: vi.fn(),
    abandonNewSocialAccount: vi.fn(),
    loginWithEmailAndPassword: vi.fn(),
    requestPasswordReset: vi.fn(),
  },
  returnUrl: vi.fn(),
}))
vi.mock('@/stores/authStore', () => ({ useAuthStore: () => h.auth }))
vi.mock('@/services/authService', () => ({ authService: h.svc }))
vi.mock('@/lib/accountCreation', () => ({ accountCreation: { begin: vi.fn(), end: vi.fn() } }))
vi.mock('@/lib/utils', async (orig) => ({ ...(await orig<typeof import('@/lib/utils')>()), setReturnUrl: h.returnUrl }))
vi.mock('@/app/features/auth/lib/createEmailAccount', () => ({ refreshStoredProfile: vi.fn(async () => {}) }))
const funnel = vi.hoisted(() => ({ log: vi.fn() }))
vi.mock('@/app/features/listings/contactFunnel', () => ({
  CONTACT_GATE_STEPS: { signedIn: 'signed_in' }, logContactMilestone: funnel.log, pendingContactErrand: () => null,
}))
vi.mock('@/app/features/entrar/emailSignIn', async (orig) => ({
  ...(await orig<typeof import('@/app/features/entrar/emailSignIn')>()),
  useEmailSignIn: () => h.on,
}))

const { default: EntrarModal } = await import('../EntrarModal')
const { useEntrarStore } = await import('../entrarStore')

function Where() {
  const l = useLocation()
  return <div data-testid="where">{l.pathname + l.search}</div>
}
function renderAt(path = '/explorar?op=venta', contact?: Parameters<ReturnType<typeof useEntrarStore.getState>['openEntrar']>[0]) {
  act(() => useEntrarStore.getState().openEntrar(contact))
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes><Route path="*" element={<><EntrarModal /><Where /></>} /></Routes>
    </MemoryRouter>,
  )
}
const where = () => screen.getByTestId('where').textContent

function signsInAs(account: { emailVerified: boolean; name?: string; phone?: boolean }) {
  h.svc.loginWithEmailAndPassword.mockImplementation(async () => {
    h.auth.firebaseUser = { uid: 'u1', emailVerified: account.emailVerified }
    h.auth.user = { name: account.name, isPhoneVerified: account.phone }
    return { uid: 'u1' }
  })
}
function signInByEmail() {
  fireEvent.click(screen.getByRole('button', { name: 'Usar mi correo' }))
  fireEvent.change(screen.getByLabelText('Correo'), { target: { value: 'carmen.silva@example.com' } })
  fireEvent.change(screen.getByLabelText('Contraseña'), { target: { value: 'Secreta1!' } })
  fireEvent.click(screen.getByRole('button', { name: 'Entrar' }))
}

beforeEach(() => {
  h.on = true
  h.auth.firebaseUser = null
  h.auth.user = null
  Object.values(h.svc).forEach((f) => f.mockReset())
  h.returnUrl.mockReset()
  funnel.log.mockReset()
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) { this.setAttribute('open', '') }
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) { this.removeAttribute('open') }
})
afterEach(() => { cleanup(); act(() => useEntrarStore.getState().closeEntrar()) })

describe('«Usar mi correo» inside the Entrar window', () => {
  it('opens the email step over the same page', () => {
    renderAt()
    fireEvent.click(screen.getByRole('button', { name: 'Usar mi correo' }))
    expect(screen.getByRole('heading', { name: 'Entra con tu correo' })).toBeTruthy()
    expect(where()).toBe('/explorar?op=venta')
    expect(useEntrarStore.getState().isOpen).toBe(true)
  })

  it('Atrás goes back to Google, Apple and the email link', () => {
    renderAt()
    fireEvent.click(screen.getByRole('button', { name: 'Usar mi correo' }))
    fireEvent.click(screen.getByRole('button', { name: 'Atrás' }))
    expect(screen.getByRole('button', { name: 'Continuar con Google' })).toBeTruthy()
  })

  it('a finished account stays on the page, the window closed', async () => {
    signsInAs({ emailVerified: true, name: 'Carmen Silva', phone: true })
    renderAt()
    signInByEmail()
    await waitFor(() => expect(useEntrarStore.getState().isOpen).toBe(false))
    expect(where()).toBe('/explorar?op=venta')
    expect(useEntrarStore.getState().lastClose).toBe('signed-in')
  })

  it('an unconfirmed email goes through the steps and comes back here', async () => {
    signsInAs({ emailVerified: false, name: 'Carmen Silva', phone: true })
    renderAt()
    signInByEmail()
    await waitFor(() => expect(where()).toBe('/app/verify'))
    expect(h.returnUrl).toHaveBeenCalledWith('/explorar?op=venta')
  })

  it('from the contact gate the sign-in is counted in the contact funnel', async () => {
    signsInAs({ emailVerified: true, name: 'Carmen Silva', phone: true })
    renderAt('/property/p1', { title: 'Entra para contactar', body: 'Así Lucía sabe quién le escribe.', returnTo: '/property/p1#contactar' })
    signInByEmail()
    await waitFor(() => expect(funnel.log).toHaveBeenCalledWith('signed_in', expect.objectContaining({ at: expect.any(Number) })))
  })

  it('Crear cuenta leaves for creating an account, with this page as the way back', () => {
    renderAt()
    fireEvent.click(screen.getByRole('button', { name: 'Usar mi correo' }))
    fireEvent.click(screen.getByRole('button', { name: 'Crear cuenta' }))
    expect(where()).toBe('/app/register')
    expect(h.returnUrl).toHaveBeenCalledWith('/explorar?op=venta')
    expect(useEntrarStore.getState().isOpen).toBe(false)
  })

  it('every opening starts on Google and Apple', () => {
    renderAt()
    fireEvent.click(screen.getByRole('button', { name: 'Usar mi correo' }))
    act(() => useEntrarStore.getState().closeEntrar())
    act(() => useEntrarStore.getState().openEntrar())
    expect(screen.getByRole('button', { name: 'Continuar con Google' })).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'Entra con tu correo' })).toBeNull()
  })
})

describe('switch off', () => {
  it('the email link leaves for the sign-in page, as before', () => {
    h.on = false
    renderAt()
    fireEvent.click(screen.getByRole('button', { name: 'Continuar con correo' }))
    expect(where()).toBe('/app/login?correo=1')
  })
})
