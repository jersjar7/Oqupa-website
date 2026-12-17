// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup, act } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'

/**
 * ONB-04 — the contact path's states on the listing, behind
 * `webContactStates` (with `webContactFlow` and `webAccount`, whose windows
 * they live in).
 *
 * On: an account whose email is not confirmed sees «Confirma tu correo» over
 * the listing (w-verifygate) instead of the old gate to the account pipeline,
 * and carries on to «Tu celular» once Firebase says it is confirmed; «Tu
 * celular» gets the drawn code states; «Entrar con esa cuenta» signs out and
 * opens Entrar over the listing. Off: exactly DISC-21 (PropertyPage.disc21.test).
 */

const { getListingContactMock, mockAuth, switches, logoutMock } = vi.hoisted(() => ({
  getListingContactMock: vi.fn(),
  mockAuth: { firebaseUser: null as unknown, user: null as unknown, isInitialized: true },
  switches: { webContactFlow: true, webContactStates: true, webAccount: true } as Record<string, boolean>,
  logoutMock: vi.fn(),
}))

const mockProperty = { listing: null as unknown, property: null as unknown, isLoading: false, error: null as unknown }

vi.mock('@/hooks/useProperty', () => ({ useProperty: () => mockProperty }))
vi.mock('@/hooks/useListingCounts', () => ({ useCountSeenWhileOpen: () => {}, useCountShownWhenVisible: () => () => {} }))
vi.mock('@/hooks/useListingApariciones', () => ({ useListingsApariciones: () => ({ byId: {}, total: undefined, isLoading: false, isError: false }) }))
vi.mock('@/hooks/useDocumentMeta', () => ({ useDocumentMeta: () => {} }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: Object.assign(() => mockAuth, { getState: () => mockAuth }) }))
vi.mock('@/lib/analytics', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/analytics')>()
  return {
    priceBandFor: actual.priceBandFor,
    AnalyticsLogger: { listingViewed: vi.fn(), contactRevealed: vi.fn(), contactTapped: vi.fn(), contactGateStep: vi.fn(), contactRevealFailed: vi.fn() },
  }
})
vi.mock('@/lib/firebase', () => ({ analytics: {} }))
vi.mock('@/lib/capabilitySwitches', async (orig) => ({
  ...(await orig<typeof import('@/lib/capabilitySwitches')>()),
  useCapabilitySwitch: (name: string) => switches[name] === true,
}))
vi.mock('@/services/contactService', () => ({
  contactService: { getListingContact: getListingContactMock },
  ContactDenied: class ContactDenied extends Error {
    constructor(public reason: string) {
      super(reason)
    }
  },
}))
vi.mock('@/services/authService', () => ({ authService: { logout: logoutMock } }))
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn(), dismiss: vi.fn() } }))
vi.mock('@/components/lists/SaveButton', () => ({ default: () => null }))
vi.mock('@/app/features/boost/components/BoostPurchaseFlow', () => ({ default: () => null }))
vi.mock('@/app/components/GalleryModal', () => ({ default: () => null }))
// Each window has its own tests; here only what the page hands them and does with their answers.
vi.mock('@/app/features/contact/ContactPhoneWindow', () => ({
  default: (p: { open: boolean; states?: boolean; onVerified: () => void; onUseOtherAccount?: () => void }) =>
    p.open ? (
      <div>
        <h2>¿Cuál es tu celular?</h2>
        <span>{p.states ? 'ESTADOS' : 'SIN-ESTADOS'}</span>
        <button onClick={p.onVerified}>CONFIRMADO</button>
        {p.onUseOtherAccount && <button onClick={p.onUseOtherAccount}>OTRA-CUENTA</button>}
      </div>
    ) : null,
}))
vi.mock('@/app/features/contact/ContactVerifyGate', () => ({
  default: (p: { open: boolean; returnTo: string; onConfirmed: () => void; onClose: () => void }) =>
    p.open ? (
      <div>
        <h2>PUERTA-CORREO</h2>
        <span>{p.returnTo}</span>
        <button onClick={p.onConfirmed}>CORREO-CONFIRMADO</button>
        <button onClick={p.onClose}>CERRAR-PUERTA</button>
      </div>
    ) : null,
}))

import PropertyPage from '../PropertyPage'
import { ContactDenied, type ContactDenialReason } from '@/services/contactService'
import { useEntrarStore } from '@/app/features/entrar/entrarStore'

const LISTING = {
  id: 'listing_1', ownerId: 'someone-else', description: 'Casa', role: 'owner',
  price: { amount: 1200, currency: 'USD' }, operationType: 'alquiler', status: 'active',
  viewCount: 3, showExactLocation: false, media: { photoKeys: [] },
}
const PROPERTY = {
  propertyType: 'casa', operationType: 'alquiler',
  specs: { totalAreaInSquareMeters: 120, bedroomCount: 3, bathroomCount: 2, propertyAmenities: [] },
  location: { distrito: 'Castilla', provincia: 'Piura', departamento: 'Piura', calle: '', urbanizacion: '' },
  media: { photoKeys: [] },
}

function page(entry = '/property/listing_1') {
  return (
    <MemoryRouter initialEntries={[entry]}>
      <Routes>
        <Route path="/property/:id" element={<PropertyPage />} />
        <Route path="/app/login" element={<p>PANTALLA DE INGRESO</p>} />
        <Route path="/app/verify" element={<p>PIPELINE</p>} />
      </Routes>
    </MemoryRouter>
  )
}
function renderPage(entry = '/property/listing_1') {
  return render(page(entry))
}

function tapContact() {
  fireEvent.click(screen.getByRole('button', { name: /whatsapp/i }))
}
function deny(reason: ContactDenialReason) {
  getListingContactMock.mockRejectedValue(new ContactDenied(reason))
}
const EMAIL_ACCOUNT = { email: 'ana@example.com', providerData: [{ providerId: 'password' }] }
const UNCONFIRMED = () => {
  mockAuth.firebaseUser = { uid: 'viewer', emailVerified: false, ...EMAIL_ACCOUNT }
  mockAuth.user = { id: 'viewer', isPhoneVerified: false }
}

beforeEach(() => {
  vi.clearAllMocks()
  localStorage.clear()
  Object.assign(switches, { webContactFlow: true, webContactStates: true, webAccount: true })
  mockProperty.listing = LISTING
  mockProperty.property = PROPERTY
  mockAuth.firebaseUser = { uid: 'viewer', emailVerified: true }
  mockAuth.user = { id: 'viewer', name: 'Ana', isPhoneVerified: false }
  logoutMock.mockResolvedValue(undefined)
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true }
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false }
  vi.spyOn(window, 'open').mockImplementation(vi.fn())
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  act(() => useEntrarStore.getState().closeEntrar())
})

describe('w-verifygate at Contactar', () => {
  it('the server says the email is unconfirmed: «Confirma tu correo» over the listing, not the pipeline gate', async () => {
    UNCONFIRMED()
    deny('needs-email-verification')
    renderPage()
    tapContact()
    expect(await screen.findByRole('heading', { name: 'PUERTA-CORREO' })).toBeTruthy()
    expect(screen.getByText('/property/listing_1#contactar')).toBeTruthy()
    expect(screen.queryByText(/termina de verificar tu cuenta/i)).toBeNull()
    expect(screen.queryByText('PIPELINE')).toBeNull()
  })

  it('the server checks the phone first: an unconfirmed email with no phone gets the gate too', async () => {
    UNCONFIRMED()
    deny('needs-phone-verification')
    renderPage()
    tapContact()
    expect(await screen.findByRole('heading', { name: 'PUERTA-CORREO' })).toBeTruthy()
    expect(screen.queryByRole('heading', { name: '¿Cuál es tu celular?' })).toBeNull()
  })

  it('confirmed: the server is asked again, and «Tu celular» opens over the listing', async () => {
    UNCONFIRMED()
    deny('needs-email-verification')
    const view = renderPage()
    tapContact()
    await screen.findByRole('heading', { name: 'PUERTA-CORREO' })
    // The window refreshed the account before saying "confirmed": the page has it.
    mockAuth.firebaseUser = { uid: 'viewer', emailVerified: true, ...EMAIL_ACCOUNT }
    mockAuth.user = { id: 'viewer', name: 'Ana', isPhoneVerified: false }
    view.rerender(page())
    deny('needs-phone-verification')
    fireEvent.click(screen.getByRole('button', { name: 'CORREO-CONFIRMADO' }))
    expect(await screen.findByRole('heading', { name: '¿Cuál es tu celular?' })).toBeTruthy()
    expect(getListingContactMock).toHaveBeenCalledTimes(2)
    expect(screen.queryByRole('heading', { name: 'PUERTA-CORREO' })).toBeNull()
  })

  it('confirmed but the server still says unconfirmed: the pipeline gate, never the same window in a loop', async () => {
    UNCONFIRMED()
    deny('needs-email-verification')
    renderPage()
    tapContact()
    await screen.findByRole('heading', { name: 'PUERTA-CORREO' })
    ;(mockAuth.firebaseUser as { emailVerified: boolean }).emailVerified = true
    fireEvent.click(screen.getByRole('button', { name: 'CORREO-CONFIRMADO' }))
    expect(await screen.findByText(/termina de verificar tu cuenta/i)).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'PUERTA-CORREO' })).toBeNull()
  })

  it('hostile r1 #4: the window closed as signed in but the email is still unconfirmed: nothing carries on', async () => {
    UNCONFIRMED()
    deny('needs-email-verification')
    renderPage()
    tapContact()
    await screen.findByRole('heading', { name: 'PUERTA-CORREO' })
    fireEvent.click(screen.getByRole('button', { name: 'CORREO-CONFIRMADO' }))
    await act(async () => {})
    expect(getListingContactMock).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('heading', { name: 'PUERTA-CORREO' })).toBeNull()
  })

  it('hostile r1 #3: a Google or Apple account (no password to change the address with): the old gate', async () => {
    mockAuth.firebaseUser = { uid: 'viewer', emailVerified: false, email: 'ana@gmail.com', providerData: [{ providerId: 'google.com' }] }
    mockAuth.user = { id: 'viewer', isPhoneVerified: false }
    deny('needs-email-verification')
    renderPage()
    tapContact()
    expect(await screen.findByText(/termina de verificar tu cuenta/i)).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'PUERTA-CORREO' })).toBeNull()
  })

  it('closed: nothing else opens, and a second Contactar opens it again', async () => {
    UNCONFIRMED()
    deny('needs-email-verification')
    renderPage()
    tapContact()
    fireEvent.click(await screen.findByRole('button', { name: 'CERRAR-PUERTA' }))
    expect(screen.queryByRole('heading', { name: 'PUERTA-CORREO' })).toBeNull()
    expect(getListingContactMock).toHaveBeenCalledTimes(1)
    tapContact()
    expect(await screen.findByRole('heading', { name: 'PUERTA-CORREO' })).toBeTruthy()
  })

  it('a confirmed email with no name still goes through the steps (the gate is only for the email)', async () => {
    mockAuth.user = { id: 'viewer', isPhoneVerified: false }
    deny('needs-phone-verification')
    renderPage()
    tapContact()
    // DISC-21's gate to the steps, as before (its words are contactGate's).
    expect(await screen.findByRole('dialog', { name: 'Escríbele al dueño' })).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'PUERTA-CORREO' })).toBeNull()
  })

  it('switch off: the old gate to the account pipeline, as DISC-21', async () => {
    switches.webContactStates = false
    UNCONFIRMED()
    deny('needs-email-verification')
    renderPage()
    tapContact()
    expect(await screen.findByText(/termina de verificar tu cuenta/i)).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'PUERTA-CORREO' })).toBeNull()
  })

  it('without the Entrar window (webAccount off) the old gate stays', async () => {
    switches.webAccount = false
    UNCONFIRMED()
    deny('needs-email-verification')
    renderPage()
    tapContact()
    expect(await screen.findByText(/termina de verificar tu cuenta/i)).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'PUERTA-CORREO' })).toBeNull()
  })
})

describe('«Tu celular» with the drawn states', () => {
  it('is handed the states with the switch on', async () => {
    deny('needs-phone-verification')
    renderPage()
    tapContact()
    expect(await screen.findByText('ESTADOS')).toBeTruthy()
  })

  it('and not with it off', async () => {
    switches.webContactStates = false
    deny('needs-phone-verification')
    renderPage()
    tapContact()
    expect(await screen.findByText('SIN-ESTADOS')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'OTRA-CUENTA' })).toBeNull()
  })

  it('«Entrar con esa cuenta»: signs this account out and opens Entrar over the listing, with the gate\'s words', async () => {
    deny('needs-phone-verification')
    renderPage()
    tapContact()
    fireEvent.click(await screen.findByRole('button', { name: 'OTRA-CUENTA' }))
    await waitFor(() => expect(logoutMock).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(useEntrarStore.getState().isOpen).toBe(true))
    expect(useEntrarStore.getState().contact).toMatchObject({ title: 'Entra para contactar', returnTo: '/property/listing_1#contactar' })
    expect(screen.queryByRole('heading', { name: '¿Cuál es tu celular?' })).toBeNull()
  })

  it('a sign-out that fails leaves everything as it was: no Entrar opened', async () => {
    logoutMock.mockRejectedValue(new Error('offline'))
    deny('needs-phone-verification')
    renderPage()
    tapContact()
    fireEvent.click(await screen.findByRole('button', { name: 'OTRA-CUENTA' }))
    await waitFor(() => expect(logoutMock).toHaveBeenCalled())
    await act(async () => {})
    expect(useEntrarStore.getState().isOpen).toBe(false)
  })
})
