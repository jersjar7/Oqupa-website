// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'

/**
 * DISC-21 — the website's contact flow, behind `webContactFlow`.
 *
 * With the switch on: a visitor sees «Entra para contactar» over the listing;
 * a signed-in person with a confirmed email and no phone sees «Tu celular»
 * over the listing; an unconfirmed email still goes to the account pipeline
 * (never skipped); once the server hands the number over, the contact window
 * opens — with a QR on a computer — instead of leaving for WhatsApp.
 * With the switch off nothing changes (PropertyPage.contactGate.test).
 */

const { getListingContactMock, mockAuth, switchOn, openSpy } = vi.hoisted(() => ({
  getListingContactMock: vi.fn(),
  mockAuth: { firebaseUser: null as unknown, user: null as unknown, isInitialized: true },
  switchOn: { value: true },
  openSpy: vi.fn(),
}))

const mockProperty = { listing: null as unknown, property: null as unknown, isLoading: false, error: null as unknown }

vi.mock('@/hooks/useProperty', () => ({ useProperty: () => mockProperty }))
vi.mock('@/hooks/useListingCounts', () => ({ useCountSeenWhileOpen: () => {}, useCountShownWhenVisible: () => () => {} }))
vi.mock('@/hooks/useListingApariciones', () => ({ useListingsApariciones: () => ({ byId: {}, total: undefined, isLoading: false, isError: false }) }))
vi.mock('@/hooks/useDocumentMeta', () => ({ useDocumentMeta: () => {} }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: () => mockAuth }))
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
  useCapabilitySwitch: (name: string) => name === 'webContactFlow' && switchOn.value,
}))
vi.mock('@/services/contactService', () => ({
  contactService: { getListingContact: getListingContactMock },
  ContactDenied: class ContactDenied extends Error {
    constructor(public reason: string) {
      super(reason)
    }
  },
}))
vi.mock('@/services/authService', () => ({ authService: { logout: vi.fn() } }))
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn(), dismiss: vi.fn() } }))
vi.mock('@/components/lists/SaveButton', () => ({ default: () => null }))
vi.mock('@/app/features/boost/components/BoostPurchaseFlow', () => ({ default: () => null }))
vi.mock('@/app/components/GalleryModal', () => ({ default: () => null }))
// The phone window's own behaviour is ContactPhoneWindow.test; here only what
// the page does when it reports the phone confirmed.
vi.mock('@/app/features/contact/ContactPhoneWindow', () => ({
  default: (p: { open: boolean; forcePhone?: boolean; onVerified: () => void }) =>
    p.open ? <div><h2>¿Cuál es tu celular?</h2><span>{p.forcePhone ? 'FORZADO' : 'NORMAL'}</span><button onClick={p.onVerified}>CONFIRMADO</button></div> : null,
}))

import PropertyPage from '../PropertyPage'
import { ContactDenied, type ContactDenialReason } from '@/services/contactService'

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
const CONTACT = { phone: '+51912345678', displayName: 'Lucía Paredes', contactRole: 'owner', counted: true }

function renderPage(entry = '/property/listing_1') {
  return render(
    <MemoryRouter initialEntries={[entry]}>
      <Routes>
        <Route path="/property/:id" element={<PropertyPage />} />
        <Route path="/app/login" element={<p>PANTALLA DE INGRESO</p>} />
        <Route path="/app/verify" element={<p>PIPELINE</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

function tapContact() {
  fireEvent.click(screen.getByRole('button', { name: /whatsapp/i }))
}

beforeEach(() => {
  vi.clearAllMocks()
  localStorage.clear()
  switchOn.value = true
  mockProperty.listing = LISTING
  mockProperty.property = PROPERTY
  mockAuth.firebaseUser = { uid: 'viewer', emailVerified: true }
  mockAuth.user = { id: 'viewer', name: 'Ana', isPhoneVerified: true }
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true }
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false }
  vi.spyOn(window, 'open').mockImplementation(openSpy)
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

function deny(reason: ContactDenialReason) {
  getListingContactMock.mockRejectedValue(new ContactDenied(reason))
}

describe('a visitor', () => {
  it('sees «Entra para contactar» over the listing, not the old gate', async () => {
    mockAuth.firebaseUser = null
    mockAuth.user = null
    deny('needs-login')
    renderPage()
    tapContact()
    expect(await screen.findByRole('heading', { name: 'Entra para contactar' })).toBeTruthy()
    expect(screen.getByText('Confirma tu celular para escribirle al dueño.')).toBeTruthy()
    expect(screen.queryByText('Escríbele al dueño', { selector: 'h3' })).toBeNull()
  })

  it('ENTRAR keeps this listing as the errand', async () => {
    mockAuth.firebaseUser = null
    mockAuth.user = null
    deny('needs-login')
    renderPage()
    tapContact()
    fireEvent.click(await screen.findByRole('button', { name: /^entrar$/i }))
    expect(screen.getByText('PANTALLA DE INGRESO')).toBeTruthy()
    expect(JSON.parse(localStorage.getItem('oqupa_returnUrl')!).url).toBe('/property/listing_1#contactar')
  })
})

describe('signed in', () => {
  it('email confirmed, no phone: «Tu celular» over the listing; confirming it asks the server again and opens the contact window', async () => {
    mockAuth.user = { id: 'viewer', name: 'Ana', isPhoneVerified: false }
    deny('needs-phone-verification')
    renderPage()
    tapContact()
    expect(await screen.findByRole('heading', { name: '¿Cuál es tu celular?' })).toBeTruthy()
    expect(screen.getByText('NORMAL')).toBeTruthy()
    getListingContactMock.mockReset()
    getListingContactMock.mockResolvedValue(CONTACT)
    fireEvent.click(screen.getByRole('button', { name: 'CONFIRMADO' }))
    expect(await screen.findByText('Escanea con tu celular')).toBeTruthy()
    expect(getListingContactMock).toHaveBeenCalledTimes(1)
    expect(openSpy).not.toHaveBeenCalled()
  })

  it('the server found no phone though our record says verified: the phone window, forced', async () => {
    deny('needs-phone-reverification')
    renderPage()
    tapContact()
    expect(await screen.findByText('FORZADO')).toBeTruthy()
  })

  it('an unconfirmed email is never skipped: the old gate to the account pipeline', async () => {
    mockAuth.firebaseUser = { uid: 'viewer', emailVerified: false }
    mockAuth.user = { id: 'viewer', name: 'Ana', isPhoneVerified: false }
    deny('needs-phone-verification')
    renderPage()
    tapContact()
    expect(await screen.findByText(/termina de verificar tu cuenta/i)).toBeTruthy()
    expect(screen.queryByRole('heading', { name: '¿Cuál es tu celular?' })).toBeNull()
  })

  it('the server says the email is unconfirmed: the pipeline gate even if our record disagrees', async () => {
    deny('needs-email-verification')
    renderPage()
    tapContact()
    expect(await screen.findByText(/termina de verificar tu cuenta/i)).toBeTruthy()
  })

  it('handed the number: the contact window with the QR, and no tab opened', async () => {
    getListingContactMock.mockResolvedValue(CONTACT)
    renderPage()
    tapContact()
    expect(await screen.findByText('Escanea con tu celular')).toBeTruthy()
    expect(screen.getByText('Lucía Paredes')).toBeTruthy()
    expect(openSpy).not.toHaveBeenCalled()
  })

  it('back from the pipeline (#contactar): the contact window opens by itself', async () => {
    const assign = vi.fn()
    vi.spyOn(window, 'location', 'get').mockReturnValue({ ...window.location, assign } as Location)
    getListingContactMock.mockResolvedValue(CONTACT)
    renderPage('/property/listing_1#contactar')
    expect(await screen.findByText('Escanea con tu celular')).toBeTruthy()
    expect(assign).not.toHaveBeenCalled()
  })

  it('another person signing in never sees the previous one\'s contact window', async () => {
    getListingContactMock.mockResolvedValue(CONTACT)
    const view = renderPage()
    tapContact()
    await screen.findByText('Escanea con tu celular')
    mockAuth.firebaseUser = { uid: 'someone-new', emailVerified: true }
    view.rerender(
      <MemoryRouter initialEntries={['/property/listing_1']}>
        <Routes><Route path="/property/:id" element={<PropertyPage />} /></Routes>
      </MemoryRouter>,
    )
    await waitFor(() => expect(screen.queryByText('Escanea con tu celular')).toBeNull())
  })
})

describe('switch off', () => {
  it('the old behaviour: a new tab to WhatsApp, no contact window', async () => {
    switchOn.value = false
    getListingContactMock.mockResolvedValue(CONTACT)
    renderPage()
    tapContact()
    await waitFor(() => expect(openSpy).toHaveBeenCalled())
    expect(screen.queryByText('Escanea con tu celular')).toBeNull()
  })
})

describe('no loops', () => {
  it('a server that says "sign in" to someone already signed in opens the window once and does not retry by itself', async () => {
    deny('needs-login')
    renderPage()
    tapContact()
    expect(await screen.findByRole('heading', { name: 'Entra para contactar' })).toBeTruthy()
    await new Promise((r) => setTimeout(r, 50))
    expect(getListingContactMock).toHaveBeenCalledTimes(1)
  })
})

describe('DISC-11 plugged in: signing in over the page carries on', () => {
  it('a new session after the window opened asks the server again and opens «Tu celular»', async () => {
    const { registerContactSignInWindow } = await import('@/app/features/contact/signInSeam')
    registerContactSignInWindow((p) => (p.open ? <p>VENTANA ENTRAR</p> : null))
    try {
      mockAuth.firebaseUser = null
      mockAuth.user = null
      deny('needs-login')
      const view = renderPage()
      tapContact()
      await screen.findByText('VENTANA ENTRAR')
      // Signed in with Google in DISC-11's window: email confirmed, no phone yet.
      mockAuth.firebaseUser = { uid: 'nuevo', emailVerified: true }
      mockAuth.user = { id: 'nuevo', name: 'Ana', isPhoneVerified: false }
      deny('needs-phone-verification')
      view.rerender(
        <MemoryRouter initialEntries={['/property/listing_1']}>
          <Routes><Route path="/property/:id" element={<PropertyPage />} /></Routes>
        </MemoryRouter>,
      )
      expect(await screen.findByRole('heading', { name: '¿Cuál es tu celular?' })).toBeTruthy()
      expect(screen.queryByText('VENTANA ENTRAR')).toBeNull()
      expect(getListingContactMock).toHaveBeenCalledTimes(2)
    } finally {
      registerContactSignInWindow(null)
    }
  })
})

describe('hostile review round 1', () => {
  it('#1 a new person the server finds with no phone (aborted) is NOT told "otra vez"', async () => {
    mockAuth.user = { id: 'viewer', name: 'Ana', isPhoneVerified: false }
    deny('needs-phone-reverification')
    renderPage()
    tapContact()
    expect(await screen.findByText('NORMAL')).toBeTruthy()
  })

  it('#3 another listing in the same page never reuses the previous number', async () => {
    getListingContactMock.mockResolvedValue(CONTACT)
    const { useNavigate } = await import('react-router-dom')
    function GoToSecond() {
      const navigate = useNavigate()
      return <button onClick={() => navigate('/property/listing_2')}>OTRA</button>
    }
    render(
      <MemoryRouter initialEntries={['/property/listing_1']}>
        <GoToSecond />
        <Routes><Route path="/property/:id" element={<PropertyPage />} /></Routes>
      </MemoryRouter>,
    )
    tapContact()
    await screen.findByText('Escanea con tu celular')
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar' }))
    fireEvent.click(screen.getByRole('button', { name: 'OTRA' }))
    getListingContactMock.mockClear()
    tapContact()
    await waitFor(() => expect(getListingContactMock).toHaveBeenCalledTimes(1))
  })
})

describe('hostile review round 2', () => {
  async function gateUp() {
    const { registerContactSignInWindow } = await import('@/app/features/contact/signInSeam')
    registerContactSignInWindow((p) => (p.open ? <p>VENTANA ENTRAR</p> : null))
    mockAuth.firebaseUser = null
    mockAuth.user = null
    deny('needs-login')
    return registerContactSignInWindow
  }
  const page = (path = '/property/listing_1') => (
    <MemoryRouter initialEntries={[path]}>
      <Routes><Route path="/property/:id" element={<PropertyPage />} /></Routes>
    </MemoryRouter>
  )

  it('#2 an account going through the steps (no name) is not contacted from behind', async () => {
    const reg = await gateUp()
    try {
      const view = renderPage()
      tapContact()
      await screen.findByText('VENTANA ENTRAR')
      mockAuth.firebaseUser = { uid: 'nuevo', emailVerified: true }
      mockAuth.user = { id: 'nuevo', name: '', isPhoneVerified: true }
      getListingContactMock.mockClear()
      getListingContactMock.mockResolvedValue(CONTACT)
      view.rerender(page())
      await new Promise((r) => setTimeout(r, 20))
      expect(getListingContactMock).not.toHaveBeenCalled()
    } finally {
      reg(null)
    }
  })

  it('#1 a sign-in started on another listing never contacts this one', async () => {
    const reg = await gateUp()
    try {
      const { useNavigate } = await import('react-router-dom')
      function GoToSecond() {
        const navigate = useNavigate()
        return <button onClick={() => navigate('/property/listing_2')}>OTRA</button>
      }
      const tree = () => (
        <MemoryRouter initialEntries={['/property/listing_1']}>
          <GoToSecond />
          <Routes><Route path="/property/:id" element={<PropertyPage />} /></Routes>
        </MemoryRouter>
      )
      const view = render(tree())
      tapContact()
      await screen.findByText('VENTANA ENTRAR')
      fireEvent.click(screen.getByRole('button', { name: 'OTRA' }))
      await waitFor(() => expect(screen.queryByText('VENTANA ENTRAR')).toBeNull())
      getListingContactMock.mockClear()
      mockAuth.firebaseUser = { uid: 'nuevo', emailVerified: true }
      mockAuth.user = { id: 'nuevo', name: 'Ana', isPhoneVerified: true }
      view.rerender(tree())
      await new Promise((r) => setTimeout(r, 20))
      expect(getListingContactMock).not.toHaveBeenCalled()
    } finally {
      reg(null)
    }
  })
})
