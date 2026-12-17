// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, within, waitFor } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'

/**
 * DISC-37 — a shared house on the listing page (w-listing, m-w-listing,
 * m-w-offerers, m-w-offerclosed), behind `webSharedHouses`.
 *
 * Shared: «Desde» the lowest price, «Lo ofrecen 2» with each offer as an equal
 * row, and each row's WhatsApp contacts THAT offer — the server routes it, the
 * sign-in comes back to it. A closed offer whose house others still offer
 * shows one line on top and the others, never "se vendió". No house: the page
 * exactly as before.
 */

const { getListingContactMock, mockAuth, houseOffers, soldClaim } = vi.hoisted(() => ({
  getListingContactMock: vi.fn(),
  mockAuth: { firebaseUser: null as unknown, user: null as unknown, isInitialized: true },
  houseOffers: { value: null as unknown },
  soldClaim: { value: null as string | null },
}))

const mockProperty = { listing: null as unknown, property: null as unknown, isLoading: false, error: null as unknown }

vi.mock('@/hooks/useProperty', () => ({ useProperty: () => mockProperty }))
vi.mock('@/app/features/sharedHouses/useSharedHouses', () => ({ useHouseRead: () => ({ offers: houseOffers.value, soldClaim: soldClaim.value }) }))
vi.mock('@/hooks/useListingCounts', () => ({ useCountSeenWhileOpen: () => {}, useCountShownWhenVisible: () => () => {} }))
vi.mock('@/hooks/useListingApariciones', () => ({ useListingsApariciones: () => ({ byId: {}, total: undefined, isLoading: false, isError: false }) }))
vi.mock('@/hooks/useDocumentMeta', () => ({ useDocumentMeta: () => {} }))
vi.mock('@/hooks/useExploreListings', () => ({ useExploreListings: () => ({ data: [], isLoading: false }) }))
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
  useCapabilitySwitch: (name: string) => name === 'webContactFlow',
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
vi.mock('@/app/features/contact/ContactPhoneWindow', () => ({ default: () => null }))

import PropertyPage from '../PropertyPage'
import { ContactDenied } from '@/services/contactService'

const NOW = Date.now()
const DAY = 86_400_000
const base = {
  ownerId: 'someone-else', description: 'Casa con jardín', operationType: 'venta', status: 'active',
  viewCount: 3, showExactLocation: true, media: { photoKeys: [] }, houseId: 'h1',
}
const LUCIA = { ...base, id: 'lucia', role: 'realtor', ownerDisplayName: 'Lucía Paredes', price: { amount: 185000, currency: 'USD' } }
const OWNER = { ...base, id: 'owner', role: 'owner', ownerDisplayName: 'Miguel Castro', price: { amount: 182000, currency: 'USD' } }
const PROPERTY = {
  propertyType: 'casa', operationType: 'venta',
  specs: { totalAreaInSquareMeters: 240, bedroomCount: 4, bathroomCount: 3, propertyAmenities: [] },
  location: { distrito: 'Piura', provincia: 'Piura', departamento: 'Piura', calle: 'Calle Los Robles', urbanizacion: 'Los Ejidos' },
  media: { photoKeys: [] },
}
const HOUSE = {
  id: 'h1', status: 'open', leadListingId: 'owner',
  offers: {
    lucia: { operationType: 'venta', price: LUCIA.price, publishedAt: NOW - 2 * DAY, onPin: true },
    owner: { operationType: 'venta', price: OWNER.price, publishedAt: NOW - 9 * DAY, onPin: true },
  },
  summary: { venta: { onPinCount: 2, minPrice: OWNER.price, anyBoosted: false, newestPublishedAt: NOW - 2 * DAY }, alquiler: null },
}
const shared = (offerClosed = false, offers = [LUCIA, OWNER]) => ({
  house: HOUSE,
  view: { side: 'venta', cardIds: offers.map((o) => o.id), minPrice: OWNER.price, newestAt: NOW - 2 * DAY, offerClosed },
  offers,
})

function renderPage(entry = '/property/lucia') {
  return render(
    <MemoryRouter initialEntries={[entry]}>
      <Routes>
        <Route path="/property/:id" element={<PropertyPage />} />
        <Route path="/app/login" element={<p>PANTALLA DE INGRESO</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  localStorage.clear()
  mockProperty.listing = LUCIA
  mockProperty.property = PROPERTY
  houseOffers.value = shared()
  mockAuth.firebaseUser = { uid: 'viewer', emailVerified: true }
  mockAuth.user = { id: 'viewer', name: 'Ana', isPhoneVerified: true }
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true }
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false }
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('a shared house', () => {
  it('«Desde» the lowest price and «Lo ofrecen 2», newest first', () => {
    renderPage()
    expect(screen.getByText('Desde US$ 182,000')).toBeTruthy()
    const panel = screen.getByRole('region', { name: 'Lo ofrecen 2' })
    const rows = within(panel).getAllByRole('listitem')
    expect(rows.map((r) => r.textContent?.includes('Lucía Paredes'))).toEqual([true, false])
    expect(rows[1]!.textContent).toContain('Dueño directo')
    expect(document.body.textContent).toContain('La oferta más reciente: hace 2 días')
    expect(screen.queryByRole('region', { name: 'Lo ofrece' })).toBeNull()
  })

  it('a summary price no offer on the page asks: no «Desde», the page\'s own price', () => {
    const s0 = shared()
    houseOffers.value = { ...s0, view: { ...s0.view, minPrice: { amount: 99000, currency: 'USD' } } }
    renderPage()
    expect(document.body.textContent).not.toContain('Desde US$ 99,000')
    expect(document.body.textContent).not.toContain('Desde')
  })

  it('each row contacts its own offer', async () => {
    getListingContactMock.mockResolvedValue({ phone: '+51900000000', displayName: null, contactRole: 'owner', counted: true })
    renderPage()
    const panel = screen.getByRole('region', { name: 'Lo ofrecen 2' })
    fireEvent.click(within(panel).getByRole('button', { name: 'WhatsApp, Dueño directo' }))
    await waitFor(() => expect(getListingContactMock).toHaveBeenCalledWith('owner'))
    // The contact window names the offer chosen, never the page's own publisher.
    const win = await screen.findByRole('dialog', { name: /Dueño directo/ })
    expect(win.textContent).toContain('US$ 182,000')
  })

  it('a visitor who signs in comes back to the offer chosen', async () => {
    mockAuth.firebaseUser = null
    mockAuth.user = null
    getListingContactMock.mockRejectedValue(new ContactDenied('needs-login'))
    renderPage()
    fireEvent.click(within(screen.getByRole('region', { name: 'Lo ofrecen 2' })).getByRole('button', { name: 'WhatsApp, Dueño directo' }))
    fireEvent.click(await screen.findByRole('button', { name: /^entrar$/i }))
    expect(JSON.parse(localStorage.getItem('oqupa_returnUrl')!).url).toBe('/property/owner#contactar')
  })

  it('the phone: «Lo ofrecen 2 · De US$ 182,000 a 185,000», and CONTACTAR opens the offers', () => {
    renderPage()
    expect(screen.getByRole('button', { name: /Lo ofrecen 2/ }).textContent).toContain('De US$ 182,000 a 185,000')
    fireEvent.click(screen.getByRole('button', { name: /contactar/i }))
    expect(screen.getByRole('dialog', { name: 'Lo ofrecen 2' })).toBeTruthy()
  })
})

describe('a closed offer whose house others still offer', () => {
  it('one line on top and the others — never "se vendió"', () => {
    mockProperty.listing = { ...LUCIA, status: 'sold' }
    houseOffers.value = shared(true, [{ ...OWNER, id: 'o2' }, OWNER])
    renderPage()
    expect(screen.getByRole('status').textContent).toContain('Este anunciante ya no la ofrece')
    expect(screen.getByRole('status').textContent).toContain('La ofrecen otros 2.')
    expect(document.body.textContent).not.toMatch(/ya se vendió/)
    expect(screen.getByRole('region', { name: 'Lo ofrecen 2' })).toBeTruthy()
  })

  it('one other: its single panel, and its own contact', async () => {
    getListingContactMock.mockResolvedValue({ phone: '+51900000000', displayName: null, contactRole: 'owner', counted: true })
    mockProperty.listing = { ...LUCIA, status: 'sold' }
    houseOffers.value = shared(true, [OWNER])
    renderPage()
    expect(screen.getByRole('status').textContent).toBe('Este anunciante ya no la ofrece')
    const panel = screen.getByRole('region', { name: 'Lo ofrece' })
    expect(panel.textContent).toContain('Dueño directo')
    fireEvent.click(within(panel).getByRole('button', { name: /whatsapp/i }))
    await waitFor(() => expect(getListingContactMock).toHaveBeenCalledWith('owner'))
  })
})

describe('PUB-21b (A17): a «se vendió» claim running on the house', () => {
  it('the line above the photos; every WhatsApp stays', () => {
    soldClaim.value = 'Un anunciante indica que ya se vendió'
    houseOffers.value = shared(false, [{ ...OWNER, id: 'o2' }, OWNER])
    renderPage()
    expect(screen.getByRole('status').textContent).toBe('Un anunciante indica que ya se vendió')
    expect(within(screen.getByRole('region', { name: 'Lo ofrecen 2' })).getAllByRole('button', { name: /whatsapp/i }).length).toBe(2)
    soldClaim.value = null
  })
  it('on a house of one left (no panel) the line still shows', () => {
    soldClaim.value = 'Un anunciante indica que ya se vendió'
    houseOffers.value = null
    renderPage()
    expect(screen.getByRole('status').textContent).toBe('Un anunciante indica que ya se vendió')
    soldClaim.value = null
  })
})

describe('no shared house (switch off, a house of one, a refused read)', () => {
  it('the page as before: «Lo ofrece», its own price', () => {
    houseOffers.value = null
    renderPage()
    expect(screen.getByRole('region', { name: 'Lo ofrece' })).toBeTruthy()
    expect(screen.getAllByText('US$ 185,000').length).toBeGreaterThan(0)
    expect(document.body.textContent).not.toMatch(/Lo ofrecen|Desde/)
  })

  it('a sold listing with no house: «ya se vendió», as before', () => {
    houseOffers.value = null
    mockProperty.listing = { ...LUCIA, status: 'sold' }
    renderPage()
    expect(document.body.textContent).toMatch(/ya se vendió/)
  })
})
