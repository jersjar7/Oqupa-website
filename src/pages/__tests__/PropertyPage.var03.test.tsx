// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'

/**
 * VAR-03 — the listing at phone width (concept m-w-listing, -loading, -listing-2,
 * -gallery-ios, -share), behind the phoneListing switch.
 */

const { getListingContactMock, shareListingMock, exploreMock, seenMock } = vi.hoisted(() => ({
  getListingContactMock: vi.fn(),
  shareListingMock: vi.fn(),
  exploreMock: vi.fn(),
  seenMock: vi.fn(),
}))

const mockAuth = { firebaseUser: { emailVerified: true } as unknown, user: { id: 'buyer', isPhoneVerified: true } as unknown, isInitialized: true }
const sw = { phoneListing: true, phone: true }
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

vi.mock('@/lib/capabilitySwitches', async (orig) => ({
  ...(await orig<typeof import('@/lib/capabilitySwitches')>()),
  useCapabilitySwitch: (name: string) => name === 'phoneListing' && sw.phoneListing,
}))
vi.mock('@/app/components/shell/phoneShell', async (orig) => ({
  ...(await orig<typeof import('@/app/components/shell/phoneShell')>()),
  usePhoneWidth: () => sw.phone,
  usePhoneShell: () => false,
  usePhoneShellSwitch: () => false,
}))

import PropertyPage from '../PropertyPage'
import { captureFirstPaint } from '@/app/features/phoneListing/phoneListing'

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


describe('phoneListing switch on, at phone width', () => {
  beforeEach(() => { sw.phoneListing = true; sw.phone = true })

  it('the contact bar says CONTACTAR beside the price', () => {
    renderPage()
    const bar = screen.getAllByRole('button', { name: /contactar/i })
    expect(bar.length).toBeGreaterThan(0)
    expect(screen.queryByRole('button', { name: /^whatsapp$/i })).toBeNull()
  })

  it('Compartir opens our sheet: WhatsApp, Mensaje, Copiar enlace (and Más where the browser can share)', () => {
    ;(navigator as { share?: unknown }).share = vi.fn()
    renderPage()
    fireEvent.click(screen.getAllByRole('button', { name: /compartir/i })[0]!)
    const sheet = screen.getByRole('dialog')
    for (const label of ['WhatsApp', 'Mensaje', 'Copiar enlace', 'Más']) expect(within(sheet).getByText(label)).toBeTruthy()
    expect(within(sheet).getByText('Mensaje').closest('a')!.getAttribute('href')).toMatch(/^sms:\?&body=/)
    expect((navigator.share as unknown as ReturnType<typeof vi.fn>)).not.toHaveBeenCalled()
  })

  it('Más hands the link to the phone\'s own share sheet', async () => {
    const share = vi.fn().mockResolvedValue(undefined)
    ;(navigator as { share?: unknown }).share = share
    renderPage()
    fireEvent.click(screen.getAllByRole('button', { name: /compartir/i })[0]!)
    fireEvent.click(within(screen.getByRole('dialog')).getByText('Más'))
    await waitFor(() => expect(share).toHaveBeenCalledTimes(1))
    expect(share.mock.calls[0]![0].url).toContain('/property/listing_1')
  })

  it('without Web Share there is no Más', () => {
    renderPage()
    fireEvent.click(screen.getAllByRole('button', { name: /compartir/i })[0]!)
    expect(within(screen.getByRole('dialog')).queryByText('Más')).toBeNull()
  })

  it('más abajo: Ubicación shows the area circle; the address line only when the address is hidden', () => {
    mockProperty.listing = { ...LISTING, showExactLocation: false }
    const { unmount } = renderPage()
    expect(screen.getByRole('heading', { name: 'Ubicación' })).toBeTruthy()
    expect(screen.getByTestId('area-circle').textContent).toContain('La dirección exacta, al contactar')
    unmount()
    mockProperty.listing = { ...LISTING, showExactLocation: true }
    renderPage()
    expect(screen.getByTestId('area-circle').textContent).not.toContain('La dirección exacta, al contactar')
  })

  it('a long description is cut with «Leer más»; a short one is whole', () => {
    mockProperty.listing = { ...LISTING, description: 'Casa de dos pisos con jardín. '.repeat(20) }
    const { unmount } = renderPage()
    const more = screen.getByRole('button', { name: 'Leer más' })
    fireEvent.click(more)
    expect(screen.getByRole('button', { name: 'Leer menos' })).toBeTruthy()
    unmount()
    mockProperty.listing = LISTING
    renderPage()
    expect(screen.queryByRole('button', { name: 'Leer más' })).toBeNull()
  })

  it('full-screen photos keep CONTACTAR under the thumbnails', () => {
    renderPage()
    fireEvent.click(screen.getAllByRole('button', { name: /ver foto 1 en pantalla completa/i })[0]!)
    const gallery = screen.getByRole('dialog', { name: 'Fotos' })
    expect(within(gallery).getByRole('button', { name: /contactar/i })).toBeTruthy()
  })

  it('while loading: the grey shapes, with the title and price the server already sent', () => {
    mockProperty.isLoading = true
    mockProperty.listing = null
    mockProperty.property = null
    document.body.innerHTML = '<div data-first-paint="listing" data-listing-id="listing_1" data-title="Casa en Los Ejidos" data-price="US$ 182,000"></div>'
    captureFirstPaint()
    document.body.innerHTML = ''
    renderPage()
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Casa en Los Ejidos')
    expect(screen.getAllByText('US$ 182,000').length).toBe(2)
    expect(screen.getByText('Contactar')).toBeTruthy()
    mockProperty.isLoading = false
  })
})

describe('the server sent the first paint before the switch was read', () => {
  it('a phone draws the loading screen at once even while the switch reads as off', () => {
    sw.phoneListing = false
    sw.phone = true
    mockProperty.isLoading = true
    mockProperty.listing = null
    mockProperty.property = null
    document.body.innerHTML = '<div data-first-paint="listing" data-listing-id="listing_1" data-title="Casa en Los Ejidos" data-price="US$ 182,000"></div>'
    captureFirstPaint()
    document.body.innerHTML = ''
    renderPage()
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Casa en Los Ejidos')
    mockProperty.isLoading = false
    sw.phoneListing = true
  })
})

describe('phoneListing switch off, or a computer: the page as before', () => {
  it('switch off: WhatsApp on the bar, the old share window, no area circle', () => {
    sw.phoneListing = false
    renderPage()
    expect(screen.getAllByRole('button', { name: /whatsapp/i }).length).toBeGreaterThan(0)
    expect(screen.queryByTestId('area-circle')).toBeNull()
    fireEvent.click(screen.getAllByRole('button', { name: /compartir/i })[0]!)
    expect(screen.queryByText('Mensaje')).toBeNull()
  })

  it('a computer (switch on, wide screen): no area circle', () => {
    sw.phoneListing = true
    sw.phone = false
    renderPage()
    expect(screen.queryByTestId('area-circle')).toBeNull()
  })
})

describe('the grey page of a sold link at phone width', () => {
  it('the badge agrees with the home: VENDIDA for a casa', () => {
    sw.phoneListing = true; sw.phone = true
    mockProperty.listing = { ...LISTING, status: 'sold' }
    renderPage()
    expect(screen.getByRole('status').textContent).toBe('Vendida')
    mockProperty.listing = LISTING
  })
})

describe('VAR-03 coordinator items: header, facts, sheet', () => {
  beforeEach(() => { sw.phoneListing = true; sw.phone = true })
  it('the facts card stacks the number over its unit', () => {
    renderPage()
    const cell = screen.getAllByText('4')[0]!
    expect(cell.nextElementSibling?.textContent).toBe('hab.')
  })
  it('Compartir has the grab bar and keeps its close button', () => {
    renderPage()
    fireEvent.click(screen.getAllByRole('button', { name: /compartir/i })[0]!)
    const sheet = screen.getByRole('dialog')
    expect(sheet.querySelector('[data-grabber]')).toBeTruthy()
    expect(within(sheet).getByRole('button', { name: /cerrar/i })).toBeTruthy()
  })
  it('the body keeps its share and heart for a computer, hidden on a phone', () => {
    renderPage()
    const body = screen.getAllByRole('button', { name: 'Compartir' })[0]!
    expect(body.closest('.max-md\\:hidden')).toBeTruthy()
  })
})
