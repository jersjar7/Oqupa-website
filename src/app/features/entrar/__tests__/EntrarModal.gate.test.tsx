// @vitest-environment jsdom
// ONB-04 — w-verifygate (concept C61) lives in the Entrar window: opened from
// the contact gate straight on the unconfirmed-email step, with the gate's
// words, no «Paso 3 de 3». Once confirmed it closes as signed in, so the
// listing carries on with the phone over itself. The (x) only closes it.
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

const GATE = { title: 'Confirma tu correo', body: '', returnTo: '/property/p1#contactar' }
const openGate = () => useEntrarStore.getState().openEntrarAt({ view: 'verify-gate' }, GATE)

describe('w-verifygate in the Entrar window', () => {
  it('opens on the unconfirmed-email step, as the gate, with no step count', () => {
    h.auth.firebaseUser = { uid: 'u1', emailVerified: false }
    renderAt('/property/p1', openGate)
    expect(screen.getByTestId('signup')).toBeTruthy()
    expect(h.panelProps!.startOn).toBe('verify')
    expect((h.panelProps as unknown as { gate?: boolean }).gate).toBe(true)
    expect(screen.queryByText('Paso 3 de 3')).toBeNull()
    expect(screen.getByRole('dialog', { name: 'Confirma tu correo' })).toBeTruthy()
  })

  it('does not need the sign-up switch: the step is for an account that already exists', () => {
    h.signUp = false
    h.auth.firebaseUser = { uid: 'u1', emailVerified: false }
    renderAt('/property/p1', openGate)
    expect((h.panelProps as unknown as { gate?: boolean }).gate).toBe(true)
  })

  it('confirmed: closes as signed in, still on the listing', () => {
    h.auth.firebaseUser = { uid: 'u1', emailVerified: false }
    renderAt('/property/p1', openGate)
    act(() => h.panelProps!.onConfirmed!('u1'))
    expect(useEntrarStore.getState().isOpen).toBe(false)
    expect(useEntrarStore.getState().lastClose).toBe('signed-in')
    expect(where()).toBe('/property/p1')
  })

  it('the (x) only closes it: dismissed, the account kept', () => {
    h.auth.firebaseUser = { uid: 'u1', emailVerified: false }
    renderAt('/property/p1', openGate)
    fireEvent.click(screen.getByRole('button', { name: /cerrar/i }))
    expect(useEntrarStore.getState().lastClose).toBe('dismissed')
  })

  it('the store keeps the contact opener with the start', () => {
    act(openGate)
    expect(useEntrarStore.getState().contact).toEqual(GATE)
    expect(useEntrarStore.getState().start).toEqual({ view: 'verify-gate' })
  })
})
