// @vitest-environment jsdom
// ONB-02b (ADR-099 #2) end to end in the page: a guest taps ♡, «Entra para
// guardar» opens, and every way in — Google, Apple, «Usar mi correo», a new
// account, a new Google account through the terms — comes back to the SAME
// save-after-sign-in code. Afterwards the house is in Guardados, the heart is
// full, and she is on the page she was on. Closing the window saves nothing.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup, act } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { create } from 'zustand'

type FbUser = { uid: string; emailVerified: boolean }
type Profile = { name?: string; isPhoneVerified?: boolean }
const h = vi.hoisted(() => ({
  switches: { webSaveGuest: true, webAccount: true, webEmailSignIn: true, webEmailSignUp: true } as Record<string, boolean>,
  svc: {
    signInWithGoogle: vi.fn(),
    signInWithApple: vi.fn(),
    finishNewSocialAccount: vi.fn(),
    abandonNewSocialAccount: vi.fn(async () => {}),
  },
  add: vi.fn(async (_uid: string, _id: string) => {}),
  remove: vi.fn(async () => {}),
  toast: { success: vi.fn(), error: vi.fn() },
  returnUrl: vi.fn(),
  creating: false,
  // filled in below, once zustand is importable
  auth: null as unknown as {
    getState: () => { firebaseUser: FbUser | null; user: Profile | null; isLoading: boolean; isInitialized: boolean }
    setState: (s: Partial<{ firebaseUser: FbUser | null; user: Profile | null; isLoading: boolean }>) => void
  },
}))

vi.mock('@/stores/authStore', async () => {
  const { create: mk } = await import('zustand')
  const store = mk(() => ({ firebaseUser: null as FbUser | null, user: null as Profile | null, isLoading: false, isInitialized: true }))
  h.auth = store as never
  return { useAuthStore: store }
})
vi.mock('@/lib/capabilitySwitches', () => ({
  useCapabilitySwitch: (n: string) => h.switches[n] === true,
  useCapabilitySwitchState: (n: string) => h.switches[n] === true,
}))
vi.mock('@/services/authService', () => ({ authService: h.svc }))
vi.mock('@/services/favoritesService', () => ({ favoritesService: { add: h.add, remove: h.remove } }))
vi.mock('sonner', () => ({ toast: h.toast }))
vi.mock('@/lib/accountCreation', () => ({
  accountCreation: { begin: () => { h.creating = true }, end: () => { h.creating = false }, isInFlight: () => h.creating },
}))
vi.mock('@/lib/utils', async (orig) => ({ ...(await orig<typeof import('@/lib/utils')>()), setReturnUrl: h.returnUrl }))
vi.mock('@/app/features/auth/lib/createEmailAccount', () => ({ refreshStoredProfile: vi.fn(async () => {}) }))
vi.mock('@/app/features/listings/contactFunnel', () => ({
  CONTACT_GATE_STEPS: { signedIn: 'signed_in', emailVerified: 'email_verified' }, logContactMilestone: vi.fn(), pendingContactErrand: () => null,
}))
// The panels and the terms sheet have their own tests; here, only the way they hand back.
vi.mock('@/app/features/entrar/EmailSignInPanel', async () => {
  const { forwardRef } = await import('react')
  return {
    default: forwardRef(function FakeEmail(props: { onSignedIn: (uid: string) => void; onCreateAccount: (email: string | null) => void }, _ref) {
      return (
        <>
          <button type="button" onClick={() => props.onSignedIn('u1')}>fake-email-signed-in</button>
          <button type="button" onClick={() => props.onCreateAccount(null)}>fake-create-account</button>
        </>
      )
    }),
  }
})
vi.mock('@/app/features/entrar/SignUpPanel', async () => {
  const { forwardRef, useImperativeHandle } = await import('react')
  return {
    default: forwardRef(function FakeSignUp(props: { onConfirmed: () => void; onNotNow: () => void }, ref) {
      useImperativeHandle(ref, () => ({ back: () => {}, busy: () => false }))
      return (
        <>
          <button type="button" onClick={() => props.onConfirmed()}>fake-signup-confirmed</button>
          <button type="button" onClick={() => props.onNotNow()}>fake-signup-not-now</button>
        </>
      )
    }),
  }
})
vi.mock('@/app/features/auth/components/NewAccountTermsSheet', () => ({
  default: (p: { open: boolean; onContinue: () => void; onCancel: () => void }) =>
    p.open ? (
      <>
        <button type="button" onClick={p.onContinue}>fake-terms-accept</button>
        <button type="button" onClick={p.onCancel}>fake-terms-decline</button>
      </>
    ) : null,
}))

const { default: EntrarModal } = await import('@/app/features/entrar/EntrarModal')
const { useEntrarStore } = await import('@/app/features/entrar/entrarStore')
const { useFavoritesStore } = await import('@/stores/favoritesStore')
const { default: SaveButton } = await import('@/components/lists/SaveButton')
const { default: SaveGuestHost } = await import('../SaveGuestHost')
const { readPendingSave, rememberPendingSave, armPendingSave } = await import('../saveGuest')
const { TermsRequiredError } = await import('@/lib/termsAcceptance')

void create

function Where() {
  const l = useLocation()
  return <div data-testid="where">{l.pathname + l.search + l.hash}</div>
}
function GoBack() {
  const navigate = useNavigate()
  return <button type="button" onClick={() => navigate('/explorar?op=venta')}>fake-way-back</button>
}
const scrolled = vi.fn()

function renderPage(path = '/explorar?op=venta') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <SaveGuestHost />
      <Routes>
        <Route
          path="*"
          element={(
            <>
              <EntrarModal />
              <div data-listing-id="L1" ref={(el) => { if (el) el.scrollIntoView = scrolled }}>
                <SaveButton listingId="L1" variant="plain" />
              </div>
              <Where />
              <GoBack />
            </>
          )}
        />
      </Routes>
    </MemoryRouter>,
  )
}

/** What Firebase and the profile read do after a sign-in: the store learns the account, then its Guardados arrive. */
function signedInAs(user: Profile, opts: { emailVerified?: boolean; saved?: string[] } = {}) {
  act(() => h.auth.setState({ firebaseUser: { uid: 'u1', emailVerified: opts.emailVerified ?? true }, user, isLoading: false }))
  act(() => useFavoritesStore.setState({ ids: opts.saved ?? [], loadedUid: 'u1', loadFailed: false }))
}
const where = () => screen.getByTestId('where').textContent
const tapHeart = () => fireEvent.click(screen.getByRole('button', { name: /guardar propiedad/i }))
const FINISHED: Profile = { name: 'Ana Pérez', isPhoneVerified: true }

beforeEach(() => {
  h.switches = { webSaveGuest: true, webAccount: true, webEmailSignIn: true, webEmailSignUp: true }
  h.auth.setState({ firebaseUser: null, user: null, isLoading: false })
  useFavoritesStore.setState({ ids: [], loadedUid: null, loadFailed: false })
  Object.values(h.svc).forEach((f) => f.mockReset())
  h.svc.abandonNewSocialAccount.mockImplementation(async () => {})
  h.add.mockReset()
  h.add.mockImplementation(async (_uid, id) => { useFavoritesStore.setState({ ids: [id, ...useFavoritesStore.getState().ids] }) })
  h.toast.success.mockReset()
  h.toast.error.mockReset()
  h.returnUrl.mockReset()
  h.creating = false
  scrolled.mockReset()
  sessionStorage.clear()
  localStorage.clear()
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) { this.setAttribute('open', '') }
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) { this.removeAttribute('open') }
})
afterEach(() => { cleanup(); act(() => useEntrarStore.getState().closeEntrar()) })

async function expectSavedHere(path = '/explorar?op=venta') {
  await waitFor(() => expect(h.add).toHaveBeenCalledWith('u1', 'L1'))
  expect(h.add).toHaveBeenCalledTimes(1)
  await waitFor(() => expect(h.toast.success).toHaveBeenCalledWith('Guardado'))
  expect(where()).toBe(path)
  expect(screen.getByRole('button', { name: /quitar de guardados/i })).toBeTruthy()
  expect(readPendingSave()).toBeNull()
  expect(useEntrarStore.getState().isOpen).toBe(false)
}

describe('w-saveguest: the window', () => {
  it('a guest heart opens «Entra para guardar» over the page, with Google, Apple and Usar mi correo, and no terms line', () => {
    renderPage()
    tapHeart()
    expect(screen.getByRole('dialog', { name: 'Entra para guardar' })).toBeTruthy()
    expect(screen.getByText('Así tus guardados te esperan en la web y en la app.')).toBeTruthy()
    expect(screen.getByRole('button', { name: /continuar con google/i })).toBeTruthy()
    expect(screen.getByRole('button', { name: /continuar con apple/i })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Usar mi correo' })).toBeTruthy()
    expect(screen.queryByText(/al continuar aceptas/i)).toBeNull()
  })
})

describe('every way in comes back to the same save', () => {
  it('Google, a finished account: saved, still on the same map view, heart full', async () => {
    h.svc.signInWithGoogle.mockImplementation(async () => { signedInAs(FINISHED); return { uid: 'u1' } })
    renderPage()
    tapHeart()
    fireEvent.click(screen.getByRole('button', { name: /continuar con google/i }))
    await expectSavedHere()
    expect(h.returnUrl).not.toHaveBeenCalled()
  })

  it('Apple, a finished account: the same', async () => {
    h.svc.signInWithApple.mockImplementation(async () => { signedInAs(FINISHED); return { uid: 'u1' } })
    renderPage('/property/L1')
    tapHeart()
    fireEvent.click(screen.getByRole('button', { name: /continuar con apple/i }))
    await expectSavedHere('/property/L1')
  })

  it('Usar mi correo: the same', async () => {
    renderPage()
    tapHeart()
    fireEvent.click(screen.getByRole('button', { name: 'Usar mi correo' }))
    signedInAs(FINISHED)
    fireEvent.click(screen.getByRole('button', { name: 'fake-email-signed-in' }))
    await expectSavedHere()
  })

  it('a new account (email confirmed in the window): the same, with no phone asked', async () => {
    renderPage()
    tapHeart()
    fireEvent.click(screen.getByRole('button', { name: 'Usar mi correo' }))
    fireEvent.click(screen.getByRole('button', { name: 'fake-create-account' }))
    signedInAs({ name: 'Ana Pérez' })
    fireEvent.click(screen.getByRole('button', { name: 'fake-signup-confirmed' }))
    await expectSavedHere()
  })

  it('a new Google account, through the terms: saved only after the terms are accepted', async () => {
    h.svc.signInWithGoogle.mockImplementation(async () => {
      throw new TermsRequiredError('google', 'ana@example.com')
    })
    h.svc.finishNewSocialAccount.mockImplementation(async () => { signedInAs({ name: 'Ana Pérez' }); return { uid: 'u1' } })
    renderPage()
    tapHeart()
    fireEvent.click(screen.getByRole('button', { name: /continuar con google/i }))
    await screen.findByRole('button', { name: 'fake-terms-accept' })
    expect(h.add).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'fake-terms-accept' }))
    await expectSavedHere()
  })

  it('saving needs an account, not a phone: a Google account without a phone stays on the page', async () => {
    h.svc.signInWithGoogle.mockImplementation(async () => { signedInAs({ name: 'Ana Pérez', isPhoneVerified: false }); return { uid: 'u1' } })
    renderPage()
    tapHeart()
    fireEvent.click(screen.getByRole('button', { name: /continuar con google/i }))
    await expectSavedHere()
  })

  it('an account that still owes its email goes through the steps; the house is saved, and the way back is this page', async () => {
    h.svc.signInWithGoogle.mockImplementation(async () => { signedInAs({ name: 'Ana Pérez' }, { emailVerified: false }); return { uid: 'u1' } })
    renderPage()
    tapHeart()
    fireEvent.click(screen.getByRole('button', { name: /continuar con google/i }))
    await waitFor(() => expect(where()).toBe('/app/verify'))
    expect(h.returnUrl).toHaveBeenCalledWith('/explorar?op=venta')
    await waitFor(() => expect(h.add).toHaveBeenCalledWith('u1', 'L1'))
    // Back from the steps: on the same page, the house's card brought into view, the heart full.
    fireEvent.click(screen.getByRole('button', { name: 'fake-way-back' }))
    expect(where()).toBe('/explorar?op=venta')
    expect(screen.getByRole('button', { name: /quitar de guardados/i })).toBeTruthy()
    await waitFor(() => expect(scrolled).toHaveBeenCalled())
    expect(h.add).toHaveBeenCalledTimes(1)
  })
})

describe('what must not happen', () => {
  it('closing the window saves nothing — even if she signs in later', async () => {
    renderPage()
    tapHeart()
    act(() => useEntrarStore.getState().closeEntrar())
    expect(readPendingSave()).toBeNull()
    signedInAs(FINISHED)
    await new Promise((r) => setTimeout(r, 20))
    expect(h.add).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: /guardar propiedad/i })).toBeTruthy()
  })

  it('«Ahora no» on «Revisa tu correo» is a close too: nothing saved', async () => {
    renderPage()
    tapHeart()
    fireEvent.click(screen.getByRole('button', { name: 'Usar mi correo' }))
    fireEvent.click(screen.getByRole('button', { name: 'fake-create-account' }))
    fireEvent.click(screen.getByRole('button', { name: 'fake-signup-not-now' }))
    signedInAs({ name: 'Ana Pérez' }, { emailVerified: false })
    await new Promise((r) => setTimeout(r, 20))
    expect(h.add).not.toHaveBeenCalled()
  })

  it('declining the terms of a new Google account saves nothing', async () => {
    h.svc.signInWithGoogle.mockImplementation(async () => {
      throw new TermsRequiredError('google', 'ana@example.com')
    })
    renderPage()
    tapHeart()
    fireEvent.click(screen.getByRole('button', { name: /continuar con google/i }))
    fireEvent.click(await screen.findByRole('button', { name: 'fake-terms-decline' }))
    act(() => useEntrarStore.getState().closeEntrar())
    await new Promise((r) => setTimeout(r, 20))
    expect(h.add).not.toHaveBeenCalled()
    expect(readPendingSave()).toBeNull()
  })

  it('a house already saved on that account stays saved: no write, no toggle off', async () => {
    h.svc.signInWithGoogle.mockImplementation(async () => { signedInAs(FINISHED, { saved: ['L1'] }); return { uid: 'u1' } })
    renderPage()
    tapHeart()
    fireEvent.click(screen.getByRole('button', { name: /continuar con google/i }))
    await waitFor(() => expect(readPendingSave()).toBeNull())
    expect(h.add).not.toHaveBeenCalled()
    expect(h.remove).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: /quitar de guardados/i })).toBeTruthy()
    expect(h.toast.success).toHaveBeenCalledWith('Guardado')
  })

  it('waits for Guardados to arrive before deciding (never guesses "not saved")', async () => {
    h.svc.signInWithGoogle.mockImplementation(async () => {
      act(() => h.auth.setState({ firebaseUser: { uid: 'u1', emailVerified: true }, user: FINISHED }))
      return { uid: 'u1' }
    })
    renderPage()
    tapHeart()
    fireEvent.click(screen.getByRole('button', { name: /continuar con google/i }))
    await waitFor(() => expect(useEntrarStore.getState().isOpen).toBe(false))
    await new Promise((r) => setTimeout(r, 20))
    expect(h.add).not.toHaveBeenCalled()
    act(() => useFavoritesStore.setState({ ids: ['L1'], loadedUid: 'u1' }))
    await waitFor(() => expect(readPendingSave()).toBeNull())
    expect(h.add).not.toHaveBeenCalled()
  })

  it('one ask, one save: Guardados changing afterwards never saves it again', async () => {
    rememberPendingSave('L1', '/explorar?op=venta')
    armPendingSave('signed-in', 'u1')
    signedInAs(FINISHED)
    renderPage()
    await waitFor(() => expect(h.add).toHaveBeenCalledTimes(1))
    act(() => useFavoritesStore.setState({ ids: [], loadedUid: 'u1' }))
    await new Promise((r) => setTimeout(r, 20))
    expect(h.add).toHaveBeenCalledTimes(1)
  })

  it('a failed save says so and does not retry by itself', async () => {
    h.add.mockImplementation(async () => { throw new Error('offline') })
    h.svc.signInWithGoogle.mockImplementation(async () => { signedInAs(FINISHED); return { uid: 'u1' } })
    renderPage()
    tapHeart()
    fireEvent.click(screen.getByRole('button', { name: /continuar con google/i }))
    await waitFor(() => expect(h.toast.error).toHaveBeenCalledWith('No se pudo guardar'))
    expect(readPendingSave()).toBeNull()
  })

  it('a page reloaded while the window was up: the half-asked save is forgotten', async () => {
    rememberPendingSave('L1', '/explorar?op=venta')
    signedInAs(FINISHED)
    renderPage()
    await new Promise((r) => setTimeout(r, 20))
    expect(readPendingSave()).toBeNull()
    expect(h.add).not.toHaveBeenCalled()
  })

  it('switch off: the host does nothing', async () => {
    h.switches = {}
    rememberPendingSave('L1', '/explorar?op=venta')
    armPendingSave('signed-in', 'u1')
    signedInAs(FINISHED)
    renderPage()
    await new Promise((r) => setTimeout(r, 20))
    expect(h.add).not.toHaveBeenCalled()
  })

  // Hostile review r1 #1: the ask belongs to the person who asked.
  it('an ask armed for one account never saves into another', async () => {
    rememberPendingSave('L1', '/explorar?op=venta')
    armPendingSave('signed-in', 'someone-else')
    signedInAs(FINISHED)
    renderPage()
    await new Promise((r) => setTimeout(r, 20))
    expect(h.add).not.toHaveBeenCalled()
    expect(readPendingSave()).toBeNull()
  })

  it('left for the sign-in page, then wandered off elsewhere: the ask is dropped', async () => {
    rememberPendingSave('L1', '/explorar?op=venta')
    armPendingSave('left', null)
    renderPage('/property/OTHER')
    await new Promise((r) => setTimeout(r, 20))
    expect(readPendingSave()).toBeNull()
    signedInAs(FINISHED)
    await new Promise((r) => setTimeout(r, 20))
    expect(h.add).not.toHaveBeenCalled()
  })

  it('left for the sign-in page and signed in there: saved', async () => {
    rememberPendingSave('L1', '/explorar?op=venta')
    armPendingSave('left', null)
    renderPage('/app/login?correo=1')
    expect(readPendingSave()).not.toBeNull()
    signedInAs(FINISHED)
    await waitFor(() => expect(h.add).toHaveBeenCalledWith('u1', 'L1'))
  })
})
