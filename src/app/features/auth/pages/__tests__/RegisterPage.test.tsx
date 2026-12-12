// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

// ── Mocks ───────────────────────────────────────────────────────────────────

const mockNavigate = vi.hoisted(() => vi.fn())

vi.mock('react-router-dom', async (importOriginal) => {
  const mod = await importOriginal<typeof import('react-router-dom')>()
  return { ...mod, useNavigate: () => mockNavigate }
})

const mockAuthService = vi.hoisted(() => ({
  registerWithEmailAndPassword: vi.fn(),
  saveNewEmailProfile: vi.fn(),
  sendEmailVerificationToCurrentUser: vi.fn(),
  signInWithGoogle: vi.fn(),
}))

vi.mock('@/services/authService', () => ({
  authService: mockAuthService,
}))

const mockToast = vi.hoisted(() => ({ error: vi.fn(), success: vi.fn() }))
vi.mock('sonner', () => ({ toast: mockToast }))

// The real module first, so messages added later need no stand-in here.
vi.mock('@/lib/authErrors', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/authErrors')>()),
  getRegisterAuthError: vi.fn((err: unknown) => {
    const code = err && typeof err === 'object' && 'code' in err
      ? (err as { code: string }).code
      : ''
    if (code === 'auth/email-already-in-use') {
      return { message: 'Ya existe una cuenta con ese correo. Inicia sesión en su lugar.', isRetryable: false }
    }
    if (code === 'auth/weak-password') {
      return { message: 'La contraseña es muy débil. Usa al menos 6 caracteres.', isRetryable: true }
    }
    return { message: 'No pudimos crear tu cuenta. Intenta de nuevo.', isRetryable: true }
  }),
}))

vi.mock('@/app/components/ui', () => ({
  Input: ({ label, error, revealToggle: _rt, ...props }: any) => (
    <>
      <input aria-label={label} {...props} />
      {error && <span role="alert">{error}</span>}
    </>
  ),
  Button: ({ children, isLoading, ...props }: any) => (
    <button {...props}>{children}</button>
  ),
}))

// ── Import after mocks ──────────────────────────────────────────────────────


// The store the account helper refreshes once the profile is saved.
vi.mock('@/stores/authStore', () => ({
  useAuthStore: { getState: () => ({ refreshUser: () => Promise.resolve(), ensureProfile: () => Promise.resolve() }) },
}))

// Metrics plan A10: the contact-funnel helpers, so these tests see which
// milestones the page reports (the helpers themselves are tested on their own).
const mockFunnel = vi.hoisted(() => ({
  errand: { at: 123 },
  pendingContactErrand: vi.fn(),
  logContactMilestone: vi.fn(),
}))
vi.mock('@/app/features/listings/contactFunnel', () => ({
  CONTACT_GATE_STEPS: {
    signedIn: 'signed_in',
    phoneCodeSent: 'phone_code_sent',
    phoneVerified: 'phone_verified',
    emailVerified: 'email_verified',
  },
  pendingContactErrand: mockFunnel.pendingContactErrand,
  logContactMilestone: mockFunnel.logContactMilestone,
}))

import RegisterPage from '../RegisterPage'

// ── Helpers ─────────────────────────────────────────────────────────────────

// Google first, email behind "Continuar con correo" (email sign-up fix, step
// 1). Most tests here are about the form, so they open it first.
function renderClosed(entry = '/app/register') {
  return render(
    <MemoryRouter initialEntries={[entry]}>
      <RegisterPage />
    </MemoryRouter>
  )
}

// Clickwrap (2026-12-12): every way in waits for the terms box.
function tickTerms() {
  fireEvent.click(screen.getByRole('checkbox', { name: /acepto los términos/i }))
}

function renderPage() {
  const r = renderClosed()
  tickTerms()
  fireEvent.click(screen.getByRole('button', { name: /continuar con correo/i }))
  return r
}

function fillForm({
  email = 'new@example.com',
  password = 'Password1!',
}: {
  email?: string
  password?: string
} = {}) {
  fireEvent.change(screen.getByRole('textbox', { name: /correo/i }), {
    target: { value: email },
  })
  fireEvent.change(screen.getByLabelText(/^contraseña$/i), {
    target: { value: password },
  })
}

// ── Tests ───────────────────────────────────────────────────────────────────

describe('RegisterPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockAuthService.registerWithEmailAndPassword.mockResolvedValue({
      uid: 'uid-123',
    })
    mockAuthService.sendEmailVerificationToCurrentUser.mockResolvedValue(undefined)
  })

  describe('rendering', () => {
    // ADR-046 #9: one password box, as in the app — no "Confirma la contraseña".
    it('renders email and ONE password field', () => {
      renderPage()
      expect(screen.getByRole('textbox', { name: /correo/i })).toBeDefined()
      expect(screen.getByLabelText(/^contraseña$/i)).toBeDefined()
      expect(screen.queryByLabelText(/confirma la contraseña/i)).toBeNull()
    })

    it('renders the submit button', () => {
      renderPage()
      expect(screen.getByRole('button', { name: /crear cuenta/i })).toBeDefined()
    })

    it('renders a link back to login for users who already have an account', () => {
      renderPage()
      const link = screen.getByRole('link', { name: /inicia sesión/i })
      expect(link.getAttribute('href')).toBe('/app/login')
    })

    it('renders terms and privacy links', () => {
      renderPage()
      expect(screen.getByRole('link', { name: /términos/i })).toBeDefined()
      expect(screen.getByRole('link', { name: /privacidad/i })).toBeDefined()
    })
  })

  describe('successful registration', () => {
    it('calls registerWithEmailAndPassword with email and password', async () => {
      renderPage()
      fillForm()
      fireEvent.submit(document.querySelector('form')!)
      await waitFor(() => {
        expect(mockAuthService.registerWithEmailAndPassword).toHaveBeenCalledWith(
          'new@example.com',
          'Password1!',
          // Clickwrap (2026-12-12): the ticked box travels with the request.
          { termsAccepted: true },
        )
      })
    })

    it('sends the email-verification action link after creating the account', async () => {
      renderPage()
      fillForm()
      fireEvent.submit(document.querySelector('form')!)
      await waitFor(() => {
        expect(mockAuthService.sendEmailVerificationToCurrentUser).toHaveBeenCalled()
      })
    })

    it('navigates to /app/verify after success', async () => {
      renderPage()
      fillForm()
      fireEvent.submit(document.querySelector('form')!)
      await waitFor(() => {
        expect(mockNavigate).toHaveBeenCalledWith('/app/verify', { replace: true })
      })
    })

    it('still navigates to /app/verify when sendEmailVerification fails (resend lives in pipeline)', async () => {
      mockAuthService.sendEmailVerificationToCurrentUser.mockRejectedValueOnce(
        new Error('network')
      )
      renderPage()
      fillForm()
      fireEvent.submit(document.querySelector('form')!)
      await waitFor(() => {
        expect(mockNavigate).toHaveBeenCalledWith('/app/verify', { replace: true })
      })
      expect(mockToast.error).toHaveBeenCalled()
    })
  })

  describe('client-side validation', () => {
    it('blocks submit when password is too short', async () => {
      renderPage()
      fillForm({ password: '12345' })
      fireEvent.submit(document.querySelector('form')!)
      await waitFor(() => {
        expect(screen.getByText(/al menos 8/i)).toBeDefined()
      })
      expect(mockAuthService.registerWithEmailAndPassword).not.toHaveBeenCalled()
    })

    it('blocks submit when email is invalid', async () => {
      renderPage()
      fillForm({ email: 'not-an-email' })
      fireEvent.submit(document.querySelector('form')!)
      await waitFor(() => {
        expect(screen.getByText(/correo válido/i)).toBeDefined()
      })
      expect(mockAuthService.registerWithEmailAndPassword).not.toHaveBeenCalled()
    })
  })

  describe('error handling', () => {
    it('shows mapped error for email-already-in-use', async () => {
      mockAuthService.registerWithEmailAndPassword.mockRejectedValueOnce({
        code: 'auth/email-already-in-use',
      })
      renderPage()
      fillForm()
      fireEvent.submit(document.querySelector('form')!)
      await waitFor(() => {
        expect(screen.getByText(/ya existe una cuenta/i)).toBeDefined()
      })
      expect(mockNavigate).not.toHaveBeenCalled()
    })

    it('shows mapped error for weak-password from server', async () => {
      mockAuthService.registerWithEmailAndPassword.mockRejectedValueOnce({
        code: 'auth/weak-password',
      })
      renderPage()
      fillForm()
      fireEvent.submit(document.querySelector('form')!)
      await waitFor(() => {
        expect(screen.getByText(/muy débil/i)).toBeDefined()
      })
    })

    it('does not navigate when registration fails', async () => {
      mockAuthService.registerWithEmailAndPassword.mockRejectedValueOnce({
        code: 'auth/network-request-failed',
      })
      renderPage()
      fillForm()
      fireEvent.submit(document.querySelector('form')!)
      await waitFor(() => {
        expect(screen.getByText(/no pudimos crear/i)).toBeDefined()
      })
      expect(mockNavigate).not.toHaveBeenCalled()
      expect(mockAuthService.sendEmailVerificationToCurrentUser).not.toHaveBeenCalled()
    })
  })
})

describe('RegisterPage — contact funnel (A10)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockFunnel.pendingContactErrand.mockReturnValue(mockFunnel.errand)
    mockAuthService.registerWithEmailAndPassword.mockResolvedValue({ uid: 'u' })
    mockAuthService.sendEmailVerificationToCurrentUser.mockResolvedValue(undefined)
  })

  it('reports signed_in once the account is created', async () => {
    renderPage()
    fillForm()
    fireEvent.submit(document.querySelector('form')!)
    await waitFor(() =>
      expect(mockFunnel.logContactMilestone).toHaveBeenCalledWith('signed_in', mockFunnel.errand),
    )
  })

  it('reports signed_in after Google', async () => {
    mockAuthService.signInWithGoogle.mockResolvedValue({ uid: 'g' })
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: /continuar con google/i }))
    await waitFor(() =>
      expect(mockFunnel.logContactMilestone).toHaveBeenCalledWith('signed_in', mockFunnel.errand),
    )
  })

  it('reports nothing when creating the account fails', async () => {
    mockAuthService.registerWithEmailAndPassword.mockRejectedValue({ code: 'auth/weak-password' })
    renderPage()
    fillForm()
    fireEvent.submit(document.querySelector('form')!)
    await waitFor(() => expect(mockAuthService.registerWithEmailAndPassword).toHaveBeenCalled())
    expect(mockFunnel.logContactMilestone).not.toHaveBeenCalled()
  })
})

describe('RegisterPage — Google first (email sign-up fix, step 1)', () => {
  beforeEach(() => vi.clearAllMocks())

  it('shows Google and a "Continuar con correo" button, with the email form closed', () => {
    renderClosed()
    expect(screen.getByRole('button', { name: /continuar con google/i })).toBeDefined()
    expect(screen.getByRole('button', { name: /continuar con correo/i })).toBeDefined()
    expect(screen.queryByRole('textbox', { name: /correo/i })).toBeNull()
  })

  it('opens the form, already filled, when the person arrives with their email', () => {
    renderClosed('/app/register?email=a%40b.co')
    expect((screen.getByRole('textbox', { name: /correo/i }) as HTMLInputElement).value).toBe('a@b.co')
    expect(screen.queryByRole('button', { name: /continuar con correo/i })).toBeNull()
  })
})

describe('RegisterPage — feature audit 2026-11-02', () => {
  beforeEach(() => vi.clearAllMocks())

  // Was ADR-046 #8's passive line ("Al continuar aceptas…"). Clickwrap
  // (Jerson, 2026-12-12): this door asks for an active tick instead.
  it('asks for one unticked box, with both links, and no passive line', () => {
    renderClosed()
    expect(screen.queryByTestId('terms-line')).toBeNull()
    const boxes = screen.getAllByRole('checkbox')
    expect(boxes).toHaveLength(1)
    expect(boxes[0]!.getAttribute('aria-checked')).toBe('false')
    expect(screen.getByTestId('terms-checkbox').textContent).toBe(
      'Acepto los Términos y la Política\u00A0de\u00A0privacidad de\u00A0Oqupa.',
    )
    expect(screen.getByRole('link', { name: 'Términos' }).getAttribute('href')).toBe('/terms')
    expect(screen.getByRole('link', { name: /Política.de.privacidad/ }).getAttribute('href')).toBe('/privacy')
    expect(document.body.textContent).not.toMatch(/Meta|Analytics/)
  })

  // ADR-046 #7: ñ, accents and spaces are accepted.
  it('creates the account with a password that has ñ and a space', async () => {
    mockAuthService.registerWithEmailAndPassword.mockResolvedValue({ uid: 'u' })
    mockAuthService.sendEmailVerificationToCurrentUser.mockResolvedValue(undefined)
    renderPage()
    fillForm({ password: 'Contraseña 1!' })
    fireEvent.submit(document.querySelector('form')!)
    await waitFor(() =>
      expect(mockAuthService.registerWithEmailAndPassword).toHaveBeenCalledWith('new@example.com', 'Contraseña 1!', { termsAccepted: true }),
    )
  })

  it('shows the hints in words', () => {
    renderPage()
    fillForm({ password: 'a' })
    expect(screen.getByText('una mayúscula')).toBeDefined()
  })
})

// Hostile review 2026-11-02, item 1a — the orphan-account reproduction: the
// account is created, the profile save fails (offline). The page stays,
// says why, and "Reintentar" finishes the job; the email waits for it.
describe('RegisterPage — offline at the moment the account is created', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockAuthService.registerWithEmailAndPassword.mockRejectedValue(
      Object.assign(new Error('offline'), { code: 'unavailable', profileSaveFailed: true }),
    )
    mockAuthService.sendEmailVerificationToCurrentUser.mockResolvedValue(undefined)
  })

  it('stays, says why, and sends no email yet', async () => {
    renderPage()
    fillForm()
    fireEvent.submit(document.querySelector('form')!)
    await waitFor(() => expect(screen.getByRole('button', { name: /reintentar/i })).toBeDefined())
    expect(screen.getByText(/tu cuenta quedó creada/i)).toBeDefined()
    expect(mockNavigate).not.toHaveBeenCalled()
    expect(mockAuthService.sendEmailVerificationToCurrentUser).not.toHaveBeenCalled()
  })

  it('"Reintentar" saves the profile, sends the email and moves on', async () => {
    mockAuthService.saveNewEmailProfile.mockResolvedValue(undefined)
    renderPage()
    fillForm()
    fireEvent.submit(document.querySelector('form')!)
    fireEvent.click(await screen.findByRole('button', { name: /reintentar/i }))
    await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith('/app/verify', { replace: true }))
    expect(mockAuthService.saveNewEmailProfile).toHaveBeenCalled()
    expect(mockAuthService.sendEmailVerificationToCurrentUser).toHaveBeenCalled()
  })
})

// Clickwrap (Jerson, 2026-12-12): no account without an active tick.
describe('RegisterPage — the terms box gates every way in', () => {
  beforeEach(() => vi.clearAllMocks())

  it('Google and correo are disabled until the box is ticked, then enabled', () => {
    renderClosed()
    const google = screen.getByRole('button', { name: /continuar con google/i }) as HTMLButtonElement
    const correo = screen.getByRole('button', { name: /continuar con correo/i }) as HTMLButtonElement
    expect(google.disabled).toBe(true)
    expect(correo.disabled).toBe(true)
    fireEvent.click(google)
    expect(mockAuthService.signInWithGoogle).not.toHaveBeenCalled()
    tickTerms()
    expect(google.disabled).toBe(false)
    expect(correo.disabled).toBe(false)
  })

  it('unticking closes the gate again', () => {
    renderClosed()
    tickTerms()
    tickTerms()
    expect((screen.getByRole('button', { name: /continuar con google/i }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('the links open the pages without ticking the box', () => {
    renderClosed()
    fireEvent.click(screen.getByRole('link', { name: 'Términos' }))
    expect(screen.getByRole('checkbox').getAttribute('aria-checked')).toBe('false')
  })

  it('ticked, Google carries the acceptance', async () => {
    mockAuthService.signInWithGoogle.mockResolvedValue({ uid: 'g' })
    renderClosed()
    tickTerms()
    fireEvent.click(screen.getByRole('button', { name: /continuar con google/i }))
    await waitFor(() =>
      expect(mockAuthService.signInWithGoogle).toHaveBeenCalledWith({ termsAccepted: true }),
    )
  })

  it('Crear cuenta is disabled once the box is unticked again', () => {
    renderPage()
    tickTerms()
    expect((screen.getByRole('button', { name: /crear cuenta/i }) as HTMLButtonElement).disabled).toBe(true)
  })
})
