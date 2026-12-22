// @vitest-environment jsdom
// VAR-04 — the Entrar flow as a page (m-w-signin, m-w-google): Google goes by
// redirect and is finished on the page it comes back to; a new account stops
// at the terms sheet; signing in goes on to the way back; × and «Ahora no»
// leave for Tú; the window version is untouched.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'

const h = vi.hoisted(() => ({
  auth: {
    firebaseUser: null as { uid: string; emailVerified: boolean } | null,
    user: null as { name?: string; isPhoneVerified?: boolean } | null,
    isLoading: false,
    isInitialized: true,
  },
  returning: false,
  svc: {
    startGoogleRedirect: vi.fn(),
    completeGoogleRedirect: vi.fn(),
    redirectReturning: vi.fn(),
    signInWithGoogle: vi.fn(),
    signInWithApple: vi.fn(),
    finishNewSocialAccount: vi.fn(),
    abandonNewSocialAccount: vi.fn(),
  },
  account: { begin: vi.fn(), end: vi.fn() },
}))
vi.mock('@/stores/authStore', () => ({ useAuthStore: () => h.auth }))
vi.mock('@/services/authService', () => ({ authService: h.svc }))
vi.mock('@/lib/accountCreation', () => ({ accountCreation: h.account }))
vi.mock('@/app/features/auth/lib/createEmailAccount', () => ({ refreshStoredProfile: vi.fn(async () => {}) }))
vi.mock('@/app/features/listings/contactFunnel', () => ({
  CONTACT_GATE_STEPS: { signedIn: 'signed_in', emailVerified: 'email_verified' }, logContactMilestone: vi.fn(), pendingContactErrand: () => null,
}))
vi.mock('@/app/features/entrar/emailSignIn', async (orig) => ({ ...(await orig<typeof import('@/app/features/entrar/emailSignIn')>()), useEmailSignIn: () => true }))
vi.mock('@/app/features/entrar/emailSignUp', async (orig) => ({ ...(await orig<typeof import('@/app/features/entrar/emailSignUp')>()), useEmailSignUp: () => true }))
vi.mock('@/app/features/phoneContact/phoneContact', () => ({ usePhoneContact: () => false }))
vi.mock('@/app/components/shell/PublicTabBar', () => ({ default: () => <nav data-testid="tabs" /> }))

const { default: EntrarModal } = await import('../EntrarModal')
type EntrarPageMode = import('../EntrarModal').EntrarPageMode

function Where() {
  const l = useLocation()
  return <div data-testid="where">{l.pathname + l.search}</div>
}
function renderPage(page: EntrarPageMode) {
  return render(
    <MemoryRouter initialEntries={['/entrar']}>
      <Routes><Route path="*" element={<><EntrarModal page={page} /><Where /></>} /></Routes>
    </MemoryRouter>,
  )
}
const PAGE = { returnTo: '/publicar', dismissTo: '/tu' }

beforeEach(() => {
  h.auth.firebaseUser = null
  h.auth.user = null
  h.returning = false
  Object.values(h.svc).forEach((f) => f.mockReset())
  h.svc.redirectReturning.mockImplementation(() => h.returning)
  h.svc.abandonNewSocialAccount.mockResolvedValue(undefined)
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) { this.setAttribute('open', '') }
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) { this.removeAttribute('open') }
  h.account.begin.mockReset()
  h.account.end.mockReset()
})
afterEach(cleanup)

describe('the page, as the drawn Entrar (L43)', () => {
  it('is a page, not a window: the three ways in, the tabs, the logo, no terms line', () => {
    renderPage(PAGE)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.getByRole('heading', { name: 'Entra a Oqupa' })).toBeTruthy()
    expect(screen.getByText('Para guardar, contactar y publicar. Mirar el mapa no necesita cuenta.')).toBeTruthy()
    expect(screen.getByRole('button', { name: /Continuar con Google/ })).toBeTruthy()
    expect(screen.getByRole('button', { name: /Continuar con Apple/ })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Usar mi correo' })).toBeTruthy()
    expect(screen.getByTestId('tabs')).toBeTruthy()
    expect(screen.queryByText(/Términos/)).toBeNull()
  })

  it('«Usar mi correo» is the email page: ← and «Entrar», no tabs; ← goes back to the three ways', () => {
    renderPage(PAGE)
    fireEvent.click(screen.getByRole('button', { name: 'Usar mi correo' }))
    expect(screen.getByText('Entrar', { selector: 'span' })).toBeTruthy()
    expect(screen.queryByTestId('tabs')).toBeNull()
    expect(screen.getByRole('button', { name: 'Atrás' })).toBeTruthy()
  })

  it('can open straight on the email step (?correo=1)', () => {
    renderPage({ ...PAGE, startOn: 'email' })
    expect(screen.getByText('Entrar', { selector: 'span' })).toBeTruthy()
  })

  it('opens straight on Crear cuenta, step 1 of 3, no tabs (L85)', () => {
    renderPage({ ...PAGE, startOn: 'signup' })
    expect(screen.getByText('Paso 1 de 3')).toBeTruthy()
    expect(screen.queryByTestId('tabs')).toBeNull()
  })
})

describe('Google goes by redirect on the page (L44 m-w-google)', () => {
  it('leaves for Google; no popup is opened', async () => {
    h.svc.startGoogleRedirect.mockResolvedValue(undefined)
    renderPage(PAGE)
    fireEvent.click(screen.getByRole('button', { name: /Continuar con Google/ }))
    await waitFor(() => expect(h.svc.startGoogleRedirect).toHaveBeenCalled())
    expect(h.svc.signInWithGoogle).not.toHaveBeenCalled()
  })

  it('Apple keeps its popup', async () => {
    h.svc.signInWithApple.mockRejectedValue({ code: 'auth/popup-closed-by-user' })
    renderPage(PAGE)
    fireEvent.click(screen.getByRole('button', { name: /Continuar con Apple/ }))
    await waitFor(() => expect(h.svc.signInWithApple).toHaveBeenCalled())
    expect(h.svc.startGoogleRedirect).not.toHaveBeenCalled()
  })

  it('coming back signed in as a finished account: goes on to the way back', async () => {
    h.returning = true
    h.svc.completeGoogleRedirect.mockResolvedValue({ uid: 'u1' })
    h.auth.firebaseUser = { uid: 'u1', emailVerified: true }
    h.auth.user = { name: 'Carmen', isPhoneVerified: true }
    renderPage(PAGE)
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/publicar'))
    expect(h.account.end).toHaveBeenCalled()
  })

  it('coming back as a new account: the terms sheet opens and nothing is created before it is accepted', async () => {
    h.returning = true
    const { TermsRequiredError } = await import('@/lib/termsAcceptance')
    h.svc.completeGoogleRedirect.mockRejectedValue(new TermsRequiredError('google', 'carmen@example.com'))
    renderPage(PAGE)
    await waitFor(() => expect(screen.getByRole('dialog')).toBeTruthy())
    expect(h.svc.finishNewSocialAccount).not.toHaveBeenCalled()
    // Held: the creation stays "in flight" so the profile guard does not sign it out.
    expect(h.account.end).not.toHaveBeenCalled()
  })

  it('a page opened normally finishes nothing', () => {
    renderPage(PAGE)
    expect(h.svc.completeGoogleRedirect).not.toHaveBeenCalled()
  })
})
