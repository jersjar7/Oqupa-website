// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'

/**
 * DISC-04 — the listing page redesign (concept board w-listing, w-x-share,
 * w-x-share-phone, w-x-gallery, w-sold), wired into the real page.
 */

const { getListingContactMock, shareListingMock, exploreMock, seenMock } = vi.hoisted(() => ({
  getListingContactMock: vi.fn(),
  shareListingMock: vi.fn(),
  exploreMock: vi.fn(),
  seenMock: vi.fn(),
}))

const mockAuth = { firebaseUser: { emailVerified: true } as unknown, user: { id: 'buyer', isPhoneVerified: true } as unknown, isInitialized: true }
const mockProperty = { listing: null as unknown, property: null as unknown, view: 'open', isLoading: false, failure: null, refetch: vi.fn() }

vi.mock('@/hooks/useProperty', () => ({ useProperty: () => mockProperty }))
vi.mock('@/hooks/useListingCounts', () => ({ useCountSeenWhileOpen: (...a: unknown[]) => seenMock(...a), useCountShownWhenVisible: () => () => {} }))
vi.mock('@/hooks/useListingApariciones', () => ({ useListingsApariciones: () => ({ byId: {}, total: undefined }) }))
vi.mock('@/hooks/useExploreListings', () => ({ useExploreListings: (...a: unknown[]) => exploreMock(...a) }))
vi.mock('@/hooks/useDocumentMeta', () => ({ useDocumentMeta: () => {} }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: () => mockAuth }))
vi.mock('@/lib/analytics', async (orig) => {
  const actual = await orig<typeof import('@/lib/analytics')>()
  return {
    priceBandFor: actual.priceBandFor,
    AnalyticsLogger: {
      listingViewed: vi.fn(), contactRevealed: vi.fn(), contactTapped: vi.fn(), contactGateStep: vi.fn(),
      contactRevealFailed: vi.fn(), shareListing: shareListingMock,
    },
  }
})
vi.mock('@/lib/firebase', () => ({ analytics: {} }))
vi.mock('@/services/contactService', () => ({
  contactService: { getListingContact: getListingContactMock },
  ContactDenied: class ContactDenied extends Error {},
}))
vi.mock('@/services/authService', () => ({ authService: { logout: vi.fn() } }))
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }))
vi.mock('@/components/lists/SaveButton', () => ({ default: () => <button>Guardar</button> }))
vi.mock('@/app/features/boost/components/BoostPurchaseFlow', () => ({ default: () => null }))
vi.mock('@/app/features/listings/components/ReportListing', () => ({ default: () => <button>Reportar anuncio</button> }))

import PropertyPage from '../PropertyPage'

const LISTING = {
  id: 'listing_1', ownerId: 'owner-1', role: 'owner', ownerDisplayName: 'Rosa Prueba', description: 'Casa de dos pisos.',
  price: { amount: 182000, currency: 'USD' }, operationType: 'venta', status: 'active', viewCount: 3,
  showExactLocation: true, publishedAt: new Date(Date.now() - 2 * 86_400_000), media: { photoKeys: [] },
}
const PROPERTY = {
  propertyType: 'casa', operationType: 'venta',
  specs: { totalAreaInSquareMeters: 240, bedroomCount: 4, bathroomCount: 3, availableParkingSpaces: 2, propertyAmenities: [] },
  location: { distrito: 'Los Ejidos', provincia: 'Piura', departamento: 'Piura', calle: 'Calle Los Robles 123', urbanizacion: 'Urb. Los Robles', latitude: -5.19, longitude: -80.63 },
  media: { photoKeys: ['property-photos/p/1.webp', 'property-photos/p/2.webp', 'property-photos/p/3.webp'] },
}

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/property/listing_1']}>
      <Routes><Route path="/property/:id" element={<PropertyPage />} /></Routes>
    </MemoryRouter>,
  )
}

function setPointer(coarse: boolean) {
  window.matchMedia = ((q: string) => ({ matches: coarse && q.includes('coarse'), media: q, addEventListener() {}, removeEventListener() {} })) as never
}

beforeEach(() => {
  vi.clearAllMocks()
  mockProperty.listing = LISTING
  mockProperty.property = PROPERTY
  mockProperty.view = 'open'
  exploreMock.mockReturnValue({ data: [], isLoading: false })
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) { this.setAttribute('open', '') }
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) { this.removeAttribute('open') }
  setPointer(false)
})
afterEach(() => {
  delete (navigator as { share?: unknown }).share
})

describe('the open listing (w-listing)', () => {
  it('reads top to bottom: back to the map, price, kind and place, facts, Publicado hace', () => {
    renderPage()
    expect(screen.getByRole('link', { name: /volver al mapa/i }).getAttribute('href')).toBe('/explorar')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Casa en Los Ejidos')
    // In the headline, and again in the phone's contact bar.
    expect(screen.getAllByText('US$ 182,000').length).toBeGreaterThan(0)
    expect(screen.getByText('Publicado hace 2 días')).toBeTruthy()
    for (const f of ['4 hab.', '3 baños', '240 m²', '2 cocheras']) expect(screen.getByText(f)).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Sobre esta casa' })).toBeTruthy()
  })

  it('an owner who shows the exact address gets the street line above the place', () => {
    renderPage()
    expect(screen.getByText('Calle Los Robles 123')).toBeTruthy()
    expect(screen.getByText('Urb. Los Robles, Los Ejidos, Piura')).toBeTruthy()
  })

  it('a hidden address never prints the street', () => {
    mockProperty.listing = { ...LISTING, showExactLocation: false }
    renderPage()
    expect(document.body.textContent).not.toContain('Calle Los Robles 123')
  })

  it('a large area reads with its thousands comma', () => {
    mockProperty.property = { ...PROPERTY, specs: { ...PROPERTY.specs, totalAreaInSquareMeters: 1250 } }
    renderPage()
    expect(screen.getByText('1,250 m²')).toBeTruthy()
  })

  it('Piura as district and department is said once', () => {
    mockProperty.property = { ...PROPERTY, location: { ...PROPERTY.location, distrito: 'Piura' } }
    renderPage()
    expect(screen.getByText('Urb. Los Robles, Piura')).toBeTruthy()
  })

  it('a hidden address shows the district and "Ubicación aproximada"', () => {
    mockProperty.listing = { ...LISTING, showExactLocation: false }
    renderPage()
    expect(document.body.textContent).not.toContain('Urb. Los Robles')
    expect(screen.getByText('Ubicación aproximada')).toBeTruthy()
  })

  it('"Lo ofrece": Dueño directo, with the one WhatsApp button inside the panel', () => {
    renderPage()
    const panel = screen.getByRole('region', { name: 'Lo ofrece' })
    expect(panel.textContent).toContain('Dueño directo')
    expect(panel.textContent).not.toContain('Rosa Prueba')
    expect(within(panel).getByRole('button', { name: /whatsapp/i })).toBeTruthy()
    expect(screen.getAllByRole('button', { name: /whatsapp/i })).toHaveLength(1)
  })

  it('PUB-15/16: with an accepted asesor the panel says so, and the contact still goes through the server', async () => {
    mockProperty.listing = { ...LISTING, assignedRealtorId: 'asesor-1', assignmentStatus: 'accepted' }
    getListingContactMock.mockResolvedValue({ phone: '+51 900 000 001', displayName: 'Miguel' })
    vi.spyOn(window, 'open').mockReturnValue(null)
    renderPage()
    expect(screen.getByRole('region', { name: 'Lo ofrece' }).textContent).toContain('Lo atiende un asesor')
    fireEvent.click(screen.getByRole('button', { name: /whatsapp/i }))
    await waitFor(() => expect(getListingContactMock).toHaveBeenCalledWith('listing_1'))
  })

  it('still counts a Vista through the one server counter (ADR-051)', () => {
    renderPage()
    expect(seenMock).toHaveBeenCalledWith('listing_1', 'owner-1')
  })

  it('no app banner and no "sin intermediarios" note: the panel does one job', () => {
    renderPage()
    expect(screen.queryByText(/Descarga la app/)).toBeNull()
    expect(screen.queryByText(/intermediarios/)).toBeNull()
  })
})

describe('Compartir', () => {
  it('on a computer it opens the Compartir window', () => {
    renderPage()
    fireEvent.click(screen.getAllByRole('button', { name: 'Compartir' })[0]!)
    const dialog = screen.getByRole('dialog', { name: 'Compartir' })
    expect(within(dialog).getByRole('link', { name: /whatsapp/i })).toBeTruthy()
    expect(within(dialog).getByRole('link', { name: /correo/i })).toBeTruthy()
  })

  it('in a phone browser it opens the phone’s own share sheet with the tagged link, and no window', async () => {
    setPointer(true)
    const share = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'share', { value: share, configurable: true })
    renderPage()
    fireEvent.click(screen.getAllByRole('button', { name: 'Compartir' })[0]!)
    await waitFor(() => expect(share).toHaveBeenCalledWith({
      title: 'Casa en Los Ejidos · Oqupa',
      url: `${window.location.origin}/property/listing_1?utm_source=share&utm_medium=web`,
    }))
    expect(screen.queryByRole('dialog', { name: 'Compartir' })).toBeNull()
    expect(shareListingMock).toHaveBeenCalledWith('listing_1', 'venta', 'native')
  })

  it('closing the phone’s sheet is not a failure: nothing else opens', async () => {
    setPointer(true)
    const share = vi.fn().mockRejectedValue(Object.assign(new Error('x'), { name: 'AbortError' }))
    Object.defineProperty(navigator, 'share', { value: share, configurable: true })
    renderPage()
    fireEvent.click(screen.getAllByRole('button', { name: 'Compartir' })[0]!)
    await waitFor(() => expect(share).toHaveBeenCalled())
    expect(screen.queryByRole('dialog', { name: 'Compartir' })).toBeNull()
  })

  it('the owner of an unpublished listing gets no Compartir (the link would show others nothing)', () => {
    mockProperty.listing = { ...LISTING, status: 'deactivated' }
    mockAuth.user = { id: 'owner-1', isPhoneVerified: true }
    renderPage()
    expect(screen.queryByRole('button', { name: 'Compartir' })).toBeNull()
    mockAuth.user = { id: 'buyer', isPhoneVerified: true }
  })
})

describe('full-screen photos (w-x-gallery)', () => {
  it('"Ver las 3 fotos" opens them full screen at the first, with Compartir in its bar', () => {
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Ver las 3 fotos' }))
    const gallery = screen.getByRole('dialog', { name: 'Fotos' })
    expect(within(gallery).getByText('1 de 3')).toBeTruthy()
    expect(within(gallery).getByRole('button', { name: 'Compartir' })).toBeTruthy()
  })
})

describe('Ya se vendió (w-sold)', () => {
  it('a sold listing shows the closed page with similar homes, and no contact', () => {
    mockProperty.listing = { ...LISTING, status: 'sold' }
    mockProperty.view = 'closed'
    exploreMock.mockReturnValue({
      data: [{ listing: { ...LISTING, id: 'other', status: 'active' }, property: { ...PROPERTY, location: { ...PROPERTY.location, latitude: -5.2 } } }],
      isLoading: false,
    })
    renderPage()
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Esta casa ya se vendió')
    expect(screen.getAllByTestId('listing-tile')).toHaveLength(1)
    expect(screen.queryByRole('button', { name: /whatsapp/i })).toBeNull()
    expect(exploreMock).toHaveBeenCalledWith('venta')
  })

  it('an open listing never loads the similar homes', () => {
    renderPage()
    expect(exploreMock).not.toHaveBeenCalled()
  })
})
