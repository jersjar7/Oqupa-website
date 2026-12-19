// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'

/**
 * GAP-02 on the listing page, behind `webListingMore` (ADR-099 #8): Reportar
 * leaves the foot of the page and goes into the ⋯ next to Compartir and
 * Guardar (A25 w-x-listingmore), which gets every offer of a shared house to
 * choose whom to block. Off: the page exactly as before. Never on your own.
 */

const h = vi.hoisted(() => ({
  switches: new Set<string>(['webListingMore']),
  auth: { firebaseUser: { uid: 'viewer', emailVerified: true } as unknown, user: { id: 'viewer', name: 'Ana', isPhoneVerified: true } as unknown, isInitialized: true },
  houseOffers: { value: null as unknown },
  menuProps: [] as Record<string, unknown>[],
}))
const mockProperty = { listing: null as unknown, property: null as unknown, isLoading: false, error: null as unknown }

vi.mock('@/hooks/useProperty', () => ({ useProperty: () => mockProperty }))
vi.mock('@/app/features/sharedHouses/useSharedHouses', () => ({ useHouseRead: () => ({ offers: h.houseOffers.value, soldClaim: null }) }))
vi.mock('@/hooks/useListingCounts', () => ({ useCountSeenWhileOpen: () => {}, useCountShownWhenVisible: () => () => {} }))
vi.mock('@/hooks/useListingApariciones', () => ({ useListingsApariciones: () => ({ byId: {}, total: undefined, isLoading: false, isError: false }) }))
vi.mock('@/hooks/useDocumentMeta', () => ({ useDocumentMeta: () => {} }))
vi.mock('@/hooks/useExploreListings', () => ({ useExploreListings: () => ({ data: [], isLoading: false }) }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: Object.assign(() => h.auth, { getState: () => h.auth }) }))
vi.mock('@/lib/analytics', async (orig) => {
  const actual = await orig<typeof import('@/lib/analytics')>()
  return {
    priceBandFor: actual.priceBandFor,
    AnalyticsLogger: { listingViewed: vi.fn(), contactRevealed: vi.fn(), contactTapped: vi.fn(), contactGateStep: vi.fn(), contactRevealFailed: vi.fn(), shareListing: vi.fn() },
  }
})
vi.mock('@/lib/firebase', () => ({ analytics: {} }))
vi.mock('@/lib/capabilitySwitches', async (orig) => ({
  ...(await orig<typeof import('@/lib/capabilitySwitches')>()),
  useCapabilitySwitch: (name: string) => h.switches.has(name),
}))
vi.mock('@/services/contactService', () => ({ contactService: { getListingContact: vi.fn() }, ContactDenied: class ContactDenied extends Error {} }))
vi.mock('@/services/authService', () => ({ authService: { logout: vi.fn() } }))
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn(), dismiss: vi.fn() } }))
vi.mock('@/components/lists/SaveButton', () => ({ default: () => <button>Guardar</button> }))
vi.mock('@/app/features/boost/components/BoostPurchaseFlow', () => ({ default: () => null }))
vi.mock('@/app/features/listings/components/ReportListing', () => ({ default: () => <button>Reportar anuncio</button> }))
vi.mock('@/app/features/listings/reportBlock/ListingMoreMenu', () => ({
  default: (p: Record<string, unknown>) => {
    h.menuProps.push(p)
    return <button>Más opciones</button>
  },
}))

import PropertyPage from '../PropertyPage'

const base = {
  description: 'Casa con jardín', operationType: 'venta', status: 'active', viewCount: 3,
  showExactLocation: true, media: { photoKeys: [] },
}
const LUCIA = { ...base, id: 'lucia', ownerId: 'lucia-uid', role: 'realtor', ownerDisplayName: 'Lucía Paredes', price: { amount: 185000, currency: 'USD' }, houseId: 'h1' }
const OWNER = { ...base, id: 'owner', ownerId: 'rosa-uid', role: 'owner', ownerDisplayName: 'Rosa Prueba', price: { amount: 182000, currency: 'USD' }, houseId: 'h1' }
const PROPERTY = {
  propertyType: 'casa', operationType: 'venta',
  specs: { totalAreaInSquareMeters: 240, bedroomCount: 4, bathroomCount: 3, propertyAmenities: [] },
  location: { distrito: 'Piura', provincia: 'Piura', departamento: 'Piura', calle: 'Calle Los Robles', latitude: -5.19, longitude: -80.63 },
  media: { photoKeys: [] },
}
const NOW = Date.now()
const HOUSE = {
  id: 'h1', status: 'open', leadListingId: 'owner',
  offers: {
    lucia: { operationType: 'venta', price: LUCIA.price, publishedAt: NOW - 2 * 86_400_000, onPin: true },
    owner: { operationType: 'venta', price: OWNER.price, publishedAt: NOW - 9 * 86_400_000, onPin: true },
  },
  summary: { venta: { onPinCount: 2, minPrice: OWNER.price, anyBoosted: false, newestPublishedAt: NOW }, alquiler: null },
}

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/property/lucia']}>
      <Routes><Route path="/property/:id" element={<PropertyPage />} /></Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  h.switches = new Set(['webListingMore'])
  h.menuProps = []
  h.houseOffers.value = null
  h.auth.firebaseUser = { uid: 'viewer', emailVerified: true }
  h.auth.user = { id: 'viewer', name: 'Ana', isPhoneVerified: true }
  mockProperty.listing = LUCIA
  mockProperty.property = PROPERTY
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true }
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false }
})
afterEach(() => cleanup())

describe('switch on', () => {
  it('Reportar is no longer on the page: the ⋯ sits with Compartir and Guardar', () => {
    renderPage()
    expect(screen.queryByText('Reportar anuncio')).toBeNull()
    const more = screen.getByRole('button', { name: 'Más opciones' })
    expect(more.parentElement!.textContent).toContain('Guardar')
  })

  it('the ⋯ gets this listing, its offerer and the map point', () => {
    renderPage()
    const p = h.menuProps[h.menuProps.length - 1]!
    expect((p.listing as { id: string }).id).toBe('lucia')
    expect((p.offerer as { name: string }).name).toBe('Lucía Paredes')
    expect(p.point).toEqual({ lat: -5.19, lng: -80.63 })
    expect((p.offers as { listing: { id: string } }[]).map((o) => o.listing.id)).toEqual(['lucia'])
  })

  it('a shared house hands every offer to the ⋯, newest first', () => {
    h.switches.add('webSharedHouses')
    h.houseOffers.value = {
      house: HOUSE,
      view: { side: 'venta', cardIds: ['lucia', 'owner'], minPrice: OWNER.price, newestAt: NOW, offerClosed: false },
      offers: [LUCIA, OWNER],
    }
    renderPage()
    const offers = h.menuProps[h.menuProps.length - 1]!.offers as { listing: { id: string }; offerer: { name: string } }[]
    expect(offers.map((o) => [o.listing.id, o.offerer.name])).toEqual([['lucia', 'Lucía Paredes'], ['owner', 'Dueño directo']])
  })

  it('never on your own listing', () => {
    h.auth.user = { id: 'lucia-uid', name: 'Lucía', isPhoneVerified: true }
    h.auth.firebaseUser = { uid: 'lucia-uid', emailVerified: true }
    renderPage()
    expect(screen.queryByRole('button', { name: 'Más opciones' })).toBeNull()
    expect(screen.queryByText('Reportar anuncio')).toBeNull()
  })
})

describe('switch off', () => {
  it('the page as before: Reportar anuncio at the foot, no ⋯', () => {
    h.switches = new Set()
    renderPage()
    expect(screen.getByText('Reportar anuncio')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Más opciones' })).toBeNull()
  })
})
