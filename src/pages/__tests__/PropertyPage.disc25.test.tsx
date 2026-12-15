// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'

/**
 * DISC-25 — a listing opened from an inmobiliaria's page: back says
 * «Volver a Sol del Norte» (concept w-listing-guest, B6). Mocks as DISC-04's test.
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

function renderPage(state?: unknown) {
  return render(
    <MemoryRouter initialEntries={[{ pathname: '/property/listing_1', state }]}>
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

describe('«Volver a …» (DISC-25)', () => {
  const from = { fromCompany: { inmId: 'inmA', name: 'Sol del Norte', path: '/sol-del-norte' } }

  it('a listing of that inmobiliaria, opened from its page', () => {
    mockProperty.listing = { ...LISTING, inmId: 'inmA' }
    renderPage(from)
    const back = screen.getByRole('link', { name: 'Volver a Sol del Norte' })
    expect(back.getAttribute('href')).toBe('/sol-del-norte')
    expect(screen.queryByRole('link', { name: /volver al mapa/i })).toBeNull()
  })

  it('opened any other way, or naming another inmobiliaria: back to the map', () => {
    mockProperty.listing = { ...LISTING, inmId: 'inmB' }
    renderPage(from)
    expect(screen.getByRole('link', { name: /volver al mapa/i }).getAttribute('href')).toBe('/explorar')
    expect(screen.queryByText(/Sol del Norte/)).toBeNull()
  })

  it('never to an address outside the site', () => {
    mockProperty.listing = { ...LISTING, inmId: 'inmA' }
    renderPage({ fromCompany: { inmId: 'inmA', name: 'Sol del Norte', path: 'https://evil.example' } })
    expect(screen.getByRole('link', { name: /volver al mapa/i })).toBeTruthy()
  })
})
