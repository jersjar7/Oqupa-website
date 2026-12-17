// @vitest-environment jsdom
// DISC-11 (W-C1): Entrar opens over the page the person is on — Google,
// Apple (new on the website), then email as a link. A finished account stays
// on the page; anything unfinished goes through the steps and comes back.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor, act } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'

class TermsRequiredError extends Error {
  provider: string
  email: string | null
  constructor(p: string, e: string | null) { super('terms'); this.provider = p; this.email = e }
}

const h = vi.hoisted(() => ({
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
  },
  returnUrl: vi.fn(),
  begin: vi.fn(),
  end: vi.fn(),
}))
vi.mock('@/stores/authStore', () => ({ useAuthStore: () => h.auth }))
vi.mock('@/services/authService', () => ({ authService: h.svc }))
vi.mock('@/lib/termsAcceptance', () => ({ isTermsRequired: (e: unknown) => e instanceof TermsRequiredError }))
vi.mock('@/lib/accountCreation', () => ({ accountCreation: { begin: h.begin, end: h.end } }))
vi.mock('@/lib/utils', async (orig) => ({ ...(await orig<typeof import('@/lib/utils')>()), setReturnUrl: h.returnUrl }))
vi.mock('@/app/features/auth/lib/createEmailAccount', () => ({ refreshStoredProfile: vi.fn(async () => {}) }))
const funnel = vi.hoisted(() => ({ log: vi.fn(), pending: null as { at: number } | null }))
vi.mock('@/app/features/listings/contactFunnel', () => ({
  CONTACT_GATE_STEPS: { signedIn: 'signed_in' }, logContactMilestone: funnel.log, pendingContactErrand: () => funnel.pending,
}))

const { default: EntrarModal } = await import('../EntrarModal')
const { useEntrarStore } = await import('../entrarStore')

function Where() {
  const l = useLocation()
  return <div data-testid="where">{l.pathname + l.search}</div>
}

function renderAt(path = '/explorar?op=venta') {
  act(() => useEntrarStore.getState().openEntrar())
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes><Route path="*" element={<><EntrarModal /><Where /></>} /></Routes>
    </MemoryRouter>,
  )
}
const where = () => screen.getByTestId('where').textContent

beforeEach(() => {
  h.auth.firebaseUser = null
  h.auth.user = null
  h.auth.isLoading = false
  Object.values(h.svc).forEach((f) => f.mockReset())
  h.returnUrl.mockReset()
  h.begin.mockReset()
  h.end.mockReset()
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) { this.setAttribute('open', '') }
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) { this.removeAttribute('open') }
})
afterEach(() => { cleanup(); act(() => useEntrarStore.getState().closeEntrar()) })

function signsInAs(fn: ReturnType<typeof vi.fn>, account: { emailVerified: boolean; name?: string; phone?: boolean }) {
  fn.mockImplementation(async () => {
    h.auth.firebaseUser = { uid: 'u1', emailVerified: account.emailVerified }
    h.auth.user = { name: account.name, isPhoneVerified: account.phone }
    return { uid: 'u1' }
  })
}

describe('the window', () => {
  it('Google and Apple as matching buttons, email as a link, the terms line', () => {
    renderAt()
    expect(screen.getByRole('heading', { name: 'Entra a Oqupa' })).toBeTruthy()
    const google = screen.getByRole('button', { name: /Continuar con Google/ })
    const apple = screen.getByRole('button', { name: /Continuar con Apple/ })
    // Same size and shape: they differ only in colour.
    const shape = (c: string) => c.split(' ').filter((x) => /^(h-|w-|rounded|text-\[|font-|uppercase|tracking)/.test(x)).sort().join(' ')
    expect(shape(google.className)).toBe(shape(apple.className))
    expect(screen.getByRole('button', { name: 'Continuar con correo' }).className).not.toMatch(/rounded-full/)
    expect(screen.getByTestId('terms-line')).toBeTruthy()
  })
  it('closed: nothing is drawn', () => {
    render(<MemoryRouter><EntrarModal /></MemoryRouter>)
    expect(screen.queryByText('Entra a Oqupa')).toBeNull()
  })
})

describe('Google', () => {
  it('a finished account stays on the page and the window closes', async () => {
    signsInAs(h.svc.signInWithGoogle, { emailVerified: true, name: 'Carla', phone: true })
    renderAt()
    fireEvent.click(screen.getByRole('button', { name: /Continuar con Google/ }))
    await waitFor(() => expect(useEntrarStore.getState().isOpen).toBe(false))
    expect(where()).toBe('/explorar?op=venta')
    expect(h.svc.signInWithGoogle).toHaveBeenCalledWith()
    // Held while signing in, so nothing repairs a profile meanwhile, and released.
    expect(h.begin).toHaveBeenCalled()
    expect(h.end).toHaveBeenCalled()
  })
  it('email not confirmed: the steps, then back here', async () => {
    signsInAs(h.svc.signInWithGoogle, { emailVerified: false, name: 'Carla', phone: true })
    renderAt()
    fireEvent.click(screen.getByRole('button', { name: /Continuar con Google/ }))
    await waitFor(() => expect(where()).toBe('/app/verify'))
    expect(h.returnUrl).toHaveBeenCalledWith('/explorar?op=venta')
    expect(useEntrarStore.getState().isOpen).toBe(false)
  })
  it('waits for the profile before deciding', async () => {
    h.svc.signInWithGoogle.mockImplementation(async () => {
      h.auth.firebaseUser = { uid: 'u1', emailVerified: true }
      h.auth.isLoading = true
      return { uid: 'u1' }
    })
    renderAt()
    fireEvent.click(screen.getByRole('button', { name: /Continuar con Google/ }))
    await waitFor(() => expect(h.svc.signInWithGoogle).toHaveBeenCalled())
    await new Promise((r) => setTimeout(r, 20))
    expect(where()).toBe('/explorar?op=venta')
    expect(useEntrarStore.getState().isOpen).toBe(true)
  })
  it('the person closes Google’s window: no error, nothing changes', async () => {
    h.svc.signInWithGoogle.mockRejectedValue({ code: 'auth/popup-closed-by-user' })
    renderAt()
    fireEvent.click(screen.getByRole('button', { name: /Continuar con Google/ }))
    await waitFor(() => expect(h.end).toHaveBeenCalled())
    expect(screen.queryByRole('alert')).toBeNull()
    expect(useEntrarStore.getState().isOpen).toBe(true)
  })
  it('a blocked popup is said in Spanish', async () => {
    h.svc.signInWithGoogle.mockRejectedValue({ code: 'auth/popup-blocked' })
    renderAt()
    fireEvent.click(screen.getByRole('button', { name: /Continuar con Google/ }))
    expect((await screen.findByRole('alert')).textContent).toMatch(/bloqueó la ventana/)
  })
})

describe('Apple — new on the website', () => {
  it('signs in with Apple; no confirmed phone goes through the steps', async () => {
    signsInAs(h.svc.signInWithApple, { emailVerified: true, name: 'Carla', phone: false })
    renderAt('/property/abc')
    fireEvent.click(screen.getByRole('button', { name: /Continuar con Apple/ }))
    await waitFor(() => expect(where()).toBe('/app/verify'))
    expect(h.svc.signInWithApple).toHaveBeenCalledWith()
    expect(h.returnUrl).toHaveBeenCalledWith('/property/abc')
  })
})

describe('a new account stops at the terms', () => {
  it('ticked and CONTINUAR: the held account is created', async () => {
    h.svc.signInWithApple.mockRejectedValue(new TermsRequiredError('apple', 'nueva@icloud.com'))
    h.svc.finishNewSocialAccount.mockImplementation(async () => {
      h.auth.firebaseUser = { uid: 'u1', emailVerified: true }
      h.auth.user = { name: 'Nueva', isPhoneVerified: false }
      return { uid: 'u1' }
    })
    renderAt()
    fireEvent.click(screen.getByRole('button', { name: /Continuar con Apple/ }))
    expect(await screen.findByText('nueva@icloud.com')).toBeTruthy()
    expect(h.end).not.toHaveBeenCalled()
    fireEvent.click(await screen.findByRole('checkbox', {}, { timeout: 5000 }))
    fireEvent.click(screen.getByRole('button', { name: /^Continuar$/ }))
    await waitFor(() => expect(h.svc.finishNewSocialAccount).toHaveBeenCalled())
    await waitFor(() => expect(where()).toBe('/app/verify'))
    expect(h.end).toHaveBeenCalled()
  })
  it('Cancelar: nothing is created, the held sign-in is undone', async () => {
    h.svc.signInWithGoogle.mockRejectedValue(new TermsRequiredError('google', 'nueva@gmail.com'))
    h.svc.abandonNewSocialAccount.mockResolvedValue(undefined)
    renderAt()
    fireEvent.click(screen.getByRole('button', { name: /Continuar con Google/ }))
    await screen.findByText('nueva@gmail.com')
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    await waitFor(() => expect(h.svc.abandonNewSocialAccount).toHaveBeenCalled())
    expect(h.svc.finishNewSocialAccount).not.toHaveBeenCalled()
    await waitFor(() => expect(h.end).toHaveBeenCalled())
  })
  it('the creation fails: undone, said, never half made', async () => {
    h.svc.signInWithGoogle.mockRejectedValue(new TermsRequiredError('google', 'nueva@gmail.com'))
    h.svc.finishNewSocialAccount.mockRejectedValue({ code: 'permission-denied' })
    h.svc.abandonNewSocialAccount.mockResolvedValue(undefined)
    renderAt()
    fireEvent.click(screen.getByRole('button', { name: /Continuar con Google/ }))
    await screen.findByText('nueva@gmail.com')
    // The terms sheet opens a beat after the address shows — wait for its tick box (raced on the CI runner, 2026-12-17).
    fireEvent.click(await screen.findByRole('checkbox', {}, { timeout: 5000 }))
    fireEvent.click(screen.getByRole('button', { name: /^Continuar$/ }))
    await waitFor(() => expect(h.svc.abandonNewSocialAccount).toHaveBeenCalled())
    expect(await screen.findByRole('alert')).toBeTruthy()
  })
  it('leaving with the terms open undoes the held sign-in', async () => {
    h.svc.signInWithGoogle.mockRejectedValue(new TermsRequiredError('google', 'nueva@gmail.com'))
    h.svc.abandonNewSocialAccount.mockResolvedValue(undefined)
    const r = renderAt()
    fireEvent.click(screen.getByRole('button', { name: /Continuar con Google/ }))
    await screen.findByText('nueva@gmail.com')
    r.unmount()
    await waitFor(() => expect(h.svc.abandonNewSocialAccount).toHaveBeenCalled())
  })
})

describe('email', () => {
  it('opens the email sign-in, with this page as the way back', () => {
    renderAt('/guardados')
    fireEvent.click(screen.getByRole('button', { name: 'Continuar con correo' }))
    expect(where()).toBe('/app/login?correo=1')
    expect(h.returnUrl).toHaveBeenCalledWith('/guardados')
    expect(useEntrarStore.getState().isOpen).toBe(false)
  })
})

describe('review round 1', () => {
  it('L5: while a declined sign-in is being undone, the buttons wait', async () => {
    h.svc.signInWithGoogle.mockRejectedValue(new TermsRequiredError('google', 'nueva@gmail.com'))
    let undone: () => void = () => {}
    h.svc.abandonNewSocialAccount.mockReturnValue(new Promise<void>((r) => { undone = r }))
    renderAt()
    fireEvent.click(screen.getByRole('button', { name: /Continuar con Google/ }))
    await screen.findByText('nueva@gmail.com')
    fireEvent.click(await screen.findByRole('button', { name: 'Cancelar' }))
    await waitFor(() => expect(h.svc.abandonNewSocialAccount).toHaveBeenCalled())
    expect((screen.getByRole('button', { name: /Continuar con Google/ }) as HTMLButtonElement).disabled).toBe(true)
    expect((screen.getByRole('button', { name: /Continuar con Apple/ }) as HTMLButtonElement).disabled).toBe(true)
    await act(async () => { undone() })
    await waitFor(() => expect((screen.getByRole('button', { name: /Continuar con Google/ }) as HTMLButtonElement).disabled).toBe(false))
  })
})

describe('concept C1', () => {
  it('the Oqupa logo heads the window', () => {
    renderAt()
    expect(screen.getByRole('img', { name: 'Oqupa' })).toBeTruthy()
  })
})

describe('DISC-21: opened by the contact gate', () => {
  const contact = { title: 'Entra para contactar', body: 'Confirma tu celular para escribirle a Lucía.', returnTo: '/property/l1#contactar' }
  function renderContact() {
    act(() => useEntrarStore.getState().openEntrar(contact))
    return render(
      <MemoryRouter initialEntries={['/property/l1']}>
        <Routes><Route path="*" element={<><EntrarModal /><Where /></>} /></Routes>
      </MemoryRouter>,
    )
  }
  it('the same window with the gate words', () => {
    renderContact()
    expect(screen.getByRole('heading', { name: 'Entra para contactar' })).toBeTruthy()
    expect(screen.getByText('Confirma tu celular para escribirle a Lucía.')).toBeTruthy()
    expect(screen.getByRole('button', { name: /Continuar con Google/ })).toBeTruthy()
  })
  it('email confirmed, no phone: stays on the listing (the phone is asked over it)', async () => {
    signsInAs(h.svc.signInWithGoogle, { emailVerified: true, name: 'Carla', phone: false })
    renderContact()
    fireEvent.click(screen.getByRole('button', { name: /Continuar con Google/ }))
    await waitFor(() => expect(useEntrarStore.getState().isOpen).toBe(false))
    expect(where()).toBe('/property/l1')
    expect(useEntrarStore.getState().lastClose).toBe('signed-in')
    expect(h.returnUrl).not.toHaveBeenCalled()
  })
  it('email not confirmed: the steps, coming back to contact', async () => {
    signsInAs(h.svc.signInWithGoogle, { emailVerified: false, name: 'Carla', phone: false })
    renderContact()
    fireEvent.click(screen.getByRole('button', { name: /Continuar con Google/ }))
    await waitFor(() => expect(where()).toBe('/app/verify'))
    expect(h.returnUrl).toHaveBeenCalledWith('/property/l1#contactar')
    // Leaving for the steps: the listing behind must not carry on (r2 #2).
    expect(useEntrarStore.getState().lastClose).toBe('steps')
  })
  it('email: the sign-in page with the listing as the errand', () => {
    renderContact()
    fireEvent.click(screen.getByRole('button', { name: 'Continuar con correo' }))
    expect(h.returnUrl).toHaveBeenCalledWith('/property/l1#contactar')
    expect(useEntrarStore.getState().lastClose).toBe('left')
  })
  it('opened again from the header: the usual words', () => {
    act(() => useEntrarStore.getState().closeEntrar())
    renderAt()
    expect(screen.getByRole('heading', { name: 'Entra a Oqupa' })).toBeTruthy()
  })
})

describe('GAP-03: opened by PUBLICAR (w-pubgate)', () => {
  const publish = { title: 'Entra para publicar', body: 'Publicar es gratis. Solo confirma tu celular.', returnTo: '/publicar', purpose: 'publish' as const }
  function renderPublish() {
    act(() => useEntrarStore.getState().openEntrar(publish))
    return render(
      <MemoryRouter initialEntries={['/explorar']}>
        <Routes><Route path="*" element={<><EntrarModal /><Where /></>} /></Routes>
      </MemoryRouter>,
    )
  }
  it('the same window with the publishing words, and no terms line', () => {
    renderPublish()
    expect(screen.getByRole('heading', { name: 'Entra para publicar' })).toBeTruthy()
    expect(screen.getByText('Publicar es gratis. Solo confirma tu celular.')).toBeTruthy()
    expect(screen.getByRole('button', { name: /Continuar con Google/ })).toBeTruthy()
    expect(screen.queryByTestId('terms-line')).toBeNull()
  })
  it('a finished account goes straight to Publicar', async () => {
    signsInAs(h.svc.signInWithGoogle, { emailVerified: true, name: 'Carla', phone: true })
    funnel.log.mockClear()
    funnel.pending = { at: 1 }
    renderPublish()
    fireEvent.click(screen.getByRole('button', { name: /Continuar con Google/ }))
    await waitFor(() => expect(where()).toBe('/publicar'))
    funnel.pending = null
    expect(useEntrarStore.getState().isOpen).toBe(false)
    // Not a contact errand: a pending one is never counted for publishing.
    expect(funnel.log).toHaveBeenCalledWith('signed_in', null)
  })
  it('a new Google account still stops at the one terms box (clickwrap)', async () => {
    h.svc.signInWithGoogle.mockRejectedValue(new TermsRequiredError('google', 'carla@x.com'))
    h.svc.abandonNewSocialAccount.mockResolvedValue(undefined)
    renderPublish()
    fireEvent.click(screen.getByRole('button', { name: /Continuar con Google/ }))
    expect(await screen.findByText('carla@x.com')).toBeTruthy()
    expect(h.svc.finishNewSocialAccount).not.toHaveBeenCalled()
  })
  it('opened by PUBLICAR, then from the header: the usual words and the terms line', () => {
    renderPublish()
    cleanup()
    act(() => useEntrarStore.getState().closeEntrar())
    renderAt()
    expect(screen.getByRole('heading', { name: 'Entra a Oqupa' })).toBeTruthy()
    expect(screen.getByTestId('terms-line')).toBeTruthy()
  })
  it('no confirmed phone: the steps first, then Publicar (the phone is never skipped)', async () => {
    signsInAs(h.svc.signInWithGoogle, { emailVerified: true, name: 'Carla', phone: false })
    renderPublish()
    fireEvent.click(screen.getByRole('button', { name: /Continuar con Google/ }))
    await waitFor(() => expect(where()).toBe('/app/verify'))
    expect(h.returnUrl).toHaveBeenCalledWith('/publicar')
  })
  it('email: the sign-in page with Publicar as the way back', () => {
    renderPublish()
    fireEvent.click(screen.getByRole('button', { name: 'Continuar con correo' }))
    expect(h.returnUrl).toHaveBeenCalledWith('/publicar')
    expect(where()).toBe('/app/login?correo=1')
  })
})
