// @vitest-environment jsdom
// ONB-03 — with webEmailSignUp on (and webEmailSignIn), «Crear cuenta» opens
// the three steps inside the same Entrar window instead of leaving for the
// old Crear cuenta page. The window's header carries «Paso n de 3». Once the
// email is confirmed the window moves on by itself: the phone is asked only at
// contact or publish (batch A), so a plain sign-up stays on the page.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'

const h = vi.hoisted(() => ({
  signIn: true,
  signUp: true,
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
  panelProps: null as null | Record<string, (...a: unknown[]) => void> & { startOn?: string; initialEmail?: string },
}))
vi.mock('@/stores/authStore', () => ({ useAuthStore: () => h.auth }))
vi.mock('@/services/authService', () => ({ authService: h.svc }))
vi.mock('@/lib/accountCreation', () => ({ accountCreation: { begin: vi.fn(), end: vi.fn() } }))
vi.mock('@/lib/utils', async (orig) => ({ ...(await orig<typeof import('@/lib/utils')>()), setReturnUrl: h.returnUrl }))
vi.mock('@/app/features/auth/lib/createEmailAccount', () => ({ refreshStoredProfile: vi.fn(async () => {}) }))
vi.mock('@/app/features/listings/contactFunnel', () => ({
  CONTACT_GATE_STEPS: { signedIn: 'signed_in', emailVerified: 'email_verified' }, logContactMilestone: vi.fn(), pendingContactErrand: () => null,
}))
vi.mock('@/app/features/entrar/emailSignIn', async (orig) => ({
  ...(await orig<typeof import('@/app/features/entrar/emailSignIn')>()),
  useEmailSignIn: () => h.signIn,
}))
vi.mock('@/app/features/entrar/emailSignUp', async (orig) => ({
  ...(await orig<typeof import('@/app/features/entrar/emailSignUp')>()),
  useEmailSignUp: () => h.signUp,
}))
// The panel has its own tests; here only what the window does with it.
vi.mock('../SignUpPanel', async () => {
  const { forwardRef, useEffect, useImperativeHandle } = await import('react')
  return {
    default: forwardRef(function FakeSignUp(props: Record<string, unknown>, ref) {
      h.panelProps = props as never
      useImperativeHandle(ref, () => ({ back: () => (props.onBack as () => void)?.(), busy: () => false }))
      const onStepChange = props.onStepChange as (s: string) => void
      const startOn = props.startOn as string | undefined
      useEffect(() => { onStepChange?.(startOn === 'verify' ? 'verify' : 'form') }, [onStepChange, startOn])
      return <div data-testid="signup">{String(props.initialEmail ?? '')}</div>
    }),
  }
})

const { default: EntrarModal } = await import('../EntrarModal')
const { useEntrarStore } = await import('../entrarStore')

function Where() {
  const l = useLocation()
  return <div data-testid="where">{l.pathname + l.search}</div>
}
function renderAt(path = '/explorar?op=venta', open: () => void = () => useEntrarStore.getState().openEntrar()) {
  act(open)
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes><Route path="*" element={<><EntrarModal /><Where /></>} /></Routes>
    </MemoryRouter>,
  )
}
const where = () => screen.getByTestId('where').textContent
function toSignUp() {
  fireEvent.click(screen.getByRole('button', { name: 'Usar mi correo' }))
  fireEvent.click(screen.getByRole('button', { name: 'Crear cuenta' }))
}

beforeEach(() => {
  h.signIn = true
  h.signUp = true
  h.auth.firebaseUser = null
  h.auth.user = null
  h.panelProps = null
  Object.values(h.svc).forEach((f) => f.mockReset())
  h.returnUrl.mockReset()
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) { this.setAttribute('open', '') }
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) { this.removeAttribute('open') }
})
afterEach(() => { cleanup(); act(() => useEntrarStore.getState().closeEntrar()) })

describe('Crear cuenta inside the Entrar window', () => {
  it('opens step 1 in the same window, with «Paso 1 de 3» in its header', () => {
    renderAt()
    toSignUp()
    expect(screen.getByTestId('signup')).toBeTruthy()
    expect(screen.getByText('Paso 1 de 3')).toBeTruthy()
    expect(where()).toBe('/explorar?op=venta')
    expect(useEntrarStore.getState().isOpen).toBe(true)
  })

  it('switch off: leaves for the Crear cuenta page, as before', () => {
    h.signUp = false
    renderAt()
    toSignUp()
    expect(screen.queryByTestId('signup')).toBeNull()
    expect(where()).toBe('/app/register')
  })

  it('«Crear mi cuenta con este correo» hands the address over', () => {
    h.svc.loginWithEmailAndPassword.mockRejectedValue(Object.assign(new Error('x'), { code: 'auth/invalid-credential' }))
    renderAt()
    fireEvent.click(screen.getByRole('button', { name: 'Usar mi correo' }))
    fireEvent.change(screen.getByLabelText('Correo'), { target: { value: 'carmen.silva@example.com' } })
    fireEvent.change(screen.getByLabelText('Contraseña'), { target: { value: 'Secreta1!' } })
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }))
    return screen.findByText('Crear mi cuenta con este correo').then((el) => {
      fireEvent.click(el)
      expect(screen.getByTestId('signup').textContent).toBe('carmen.silva@example.com')
    })
  })

  it('Atrás on step 1 goes back to «Entra con tu correo»', () => {
    renderAt()
    toSignUp()
    act(() => h.panelProps!.onBack!())
    expect(screen.getByRole('heading', { name: 'Entra con tu correo' })).toBeTruthy()
  })

  it('«Entrar» from the panel opens «Entra con tu correo» with the address', () => {
    renderAt()
    toSignUp()
    act(() => h.panelProps!.onSignIn!('carmen.silva@example.com'))
    expect(screen.getByRole('heading', { name: 'Entra con tu correo' })).toBeTruthy()
    expect((screen.getByLabelText('Correo') as HTMLInputElement).value).toBe('carmen.silva@example.com')
  })

  it('«¿Olvidaste tu contraseña?» opens Olvidé with the address', () => {
    renderAt()
    toSignUp()
    act(() => h.panelProps!.onForgot!('carmen.silva@example.com'))
    expect(screen.getByRole('heading', { name: '¿Olvidaste tu contraseña?' })).toBeTruthy()
    expect((screen.getByLabelText('Correo') as HTMLInputElement).value).toBe('carmen.silva@example.com')
  })

  it('step 3: the (x) is «Ahora no» — the window closes, the account stays', () => {
    renderAt()
    toSignUp()
    act(() => h.panelProps!.onStepChange!('verify'))
    expect(screen.getByText('Paso 3 de 3')).toBeTruthy()
    // No Atrás on step 3.
    expect(screen.queryByRole('button', { name: 'Atrás' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar' }))
    expect(useEntrarStore.getState().isOpen).toBe(false)
    expect(useEntrarStore.getState().lastClose).toBe('dismissed')
    expect(h.svc.abandonNewSocialAccount).not.toHaveBeenCalled()
  })

  it('confirmed: a plain sign-up stays on the page, signed in — no phone asked here', () => {
    renderAt()
    toSignUp()
    h.auth.firebaseUser = { uid: 'u1', emailVerified: true }
    h.auth.user = { name: 'Carmen Rosa Silva Paredes', isPhoneVerified: false }
    act(() => h.panelProps!.onConfirmed!('u1'))
    expect(useEntrarStore.getState().isOpen).toBe(false)
    expect(useEntrarStore.getState().lastClose).toBe('signed-in')
    expect(where()).toBe('/explorar?op=venta')
  })

  it('confirmed, from the contact gate: back on the listing, which asks for the phone', () => {
    renderAt('/property/p1', () => useEntrarStore.getState().openEntrar({ title: 'Entra para contactar', body: 'x', returnTo: '/property/p1#contactar' }))
    toSignUp()
    act(() => h.panelProps!.onConfirmed!('u1'))
    expect(useEntrarStore.getState().lastClose).toBe('signed-in')
    expect(where()).toBe('/property/p1')
  })

  it('confirmed, from PUBLICAR: on to publishing', () => {
    renderAt('/explorar', () => useEntrarStore.getState().openEntrar({ title: 'Entra para publicar', body: 'x', returnTo: '/publicar', purpose: 'publish' }))
    toSignUp()
    act(() => h.panelProps!.onConfirmed!('u1'))
    expect(where()).toBe('/publicar')
  })

  it('the change link ended the session: «Entra con tu correo» with the new address and the notice', () => {
    renderAt()
    toSignUp()
    act(() => h.panelProps!.onSessionEnded!('carmen.silva@gmail.com'))
    expect(screen.getByRole('heading', { name: 'Entra con tu correo' })).toBeTruthy()
    expect((screen.getByLabelText('Correo') as HTMLInputElement).value).toBe('carmen.silva@gmail.com')
    expect(screen.getByText('Tu correo cambió. Entra con tu nuevo correo y tu contraseña.')).toBeTruthy()
  })

  it('opened straight at step 3 (the expired link\'s ENTRAR, signed in)', () => {
    renderAt('/confirmar', () => useEntrarStore.getState().openEntrarAt({ view: 'verify-email' }))
    expect(screen.getByTestId('signup')).toBeTruthy()
    expect(h.panelProps!.startOn).toBe('verify')
    expect(screen.getByText('Paso 3 de 3')).toBeTruthy()
  })

  it('opened straight at step 1 with an address (the old Crear cuenta page)', () => {
    renderAt('/explorar', () => useEntrarStore.getState().openEntrarAt({ view: 'signup', email: 'carmen.silva@example.com' }))
    expect(screen.getByTestId('signup').textContent).toBe('carmen.silva@example.com')
  })
})
