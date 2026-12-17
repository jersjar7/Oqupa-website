// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, within } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'

/**
 * GAP-01 on the listing page, behind the webFirstVisit switch: «Ver las N
 * fotos» opens the grid first (A24 w-x-photogrid), and a link to a listing
 * that is gone says so in the drawn words (A26 w-gone). Off: as before.
 */

const switchOn = { value: true }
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
vi.mock('@/lib/capabilitySwitches', async (orig) => ({
  ...(await orig<typeof import('@/lib/capabilitySwitches')>()),
  useCapabilitySwitch: (name: string) => name === 'webFirstVisit' && switchOn.value,
}))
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
  media: { photoKeys: Array.from({ length: 7 }, (_, i) => `property-photos/p/${i + 1}.webp`) },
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
  switchOn.value = true
})
afterEach(() => {
  delete (navigator as { share?: unknown }).share
})

describe('«Ver las N fotos» (w-x-photogrid)', () => {
  it('opens the grid of every photo first, with the title and Compartir', () => {
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Ver las 7 fotos' }))
    const grid = screen.getByRole('dialog', { name: 'Fotos' })
    expect(grid.textContent).toContain('Casa en Los Ejidos · 7 fotos')
    expect(within(grid).getAllByRole('button', { name: /^Ver la foto \d+ en grande$/ })).toHaveLength(7)
    expect(within(grid).getByRole('button', { name: 'Compartir' })).toBeTruthy()
    expect(within(grid).getByRole('button', { name: 'Guardar' })).toBeTruthy()
    expect(within(grid).getByText('Fotos: Dueño directo')).toBeTruthy()
    expect(screen.queryByText('1 de 7')).toBeNull()
  })

  it('a click on a photo opens it large, at that photo; closing it goes back to the grid', () => {
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Ver las 7 fotos' }))
    fireEvent.click(screen.getByRole('button', { name: 'Ver la foto 4 en grande' }))
    expect(screen.getByText('4 de 7')).toBeTruthy()
    const closers = screen.getAllByRole('button', { name: 'Cerrar' })
    fireEvent.click(closers[closers.length - 1]!)
    expect(screen.queryByText('4 de 7')).toBeNull()
    expect(screen.getByRole('dialog', { name: 'Fotos' }).textContent).toContain('7 fotos')
  })

  it('a click on one of the page\'s photos still opens that photo large directly', () => {
    renderPage()
    fireEvent.click(screen.getAllByRole('button', { name: 'Ver foto 2 en pantalla completa' })[0]!)
    expect(screen.getByText('2 de 7')).toBeTruthy()
  })

  it('switch off: «Ver las N fotos» opens the one-by-one view, as before', () => {
    switchOn.value = false
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Ver las 7 fotos' }))
    expect(screen.getByText('1 de 7')).toBeTruthy()
  })
})

describe('a link to a listing that is gone (w-gone)', () => {
  it('says «Esta propiedad ya no está en Oqupa», with VER EL MAPA', () => {
    mockProperty.listing = null
    mockProperty.property = null
    renderPage()
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Esta propiedad ya no está en Oqupa')
    expect(screen.getByRole('link', { name: /ver el mapa/i }).getAttribute('href')).toBe('/explorar')
  })

  it('switch off: the old words', () => {
    switchOn.value = false
    mockProperty.listing = null
    mockProperty.property = null
    renderPage()
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Esta propiedad ya no está publicada')
  })
})
