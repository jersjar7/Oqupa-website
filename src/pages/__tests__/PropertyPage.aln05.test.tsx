// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'

/**
 * ALN-05 — the listing page aligned with the batch 2 drawings, behind the
 * webConceptAlign switch: a Reservada's WhatsApp is off with the card that
 * says why (w-listing-reserved); an attending asesor is named from his public
 * profile (w-listing-agent). Off: the page as before.
 */

const {
  listingViewedMock,
  contactRevealedMock,
  contactTappedMock,
  contactGateStepMock,
  contactRevealFailedMock,
  getListingContactMock,
  mockAuth,
  logoutMock,
} = vi.hoisted(() => ({
  listingViewedMock: vi.fn(),
  contactRevealedMock: vi.fn(),
  contactTappedMock: vi.fn(),
  contactGateStepMock: vi.fn(),
  contactRevealFailedMock: vi.fn(),
  getListingContactMock: vi.fn(),
  mockAuth: { firebaseUser: null as unknown, user: null as unknown },
  logoutMock: vi.fn(),
}))

const { documentMetaMock } = vi.hoisted(() => ({ documentMetaMock: vi.fn() }))
const { align, asesorNameMock } = vi.hoisted(() => ({ align: { on: false }, asesorNameMock: vi.fn() }))
vi.mock('@/lib/conceptAlign', () => ({ useConceptAlign: () => align.on }))
vi.mock('@/app/features/listings/detail/useAsesorName', () => ({ useAsesorName: (uid: string | null) => asesorNameMock(uid) }))

const mockProperty = {
  listing: null as unknown,
  property: null as unknown,
  view: 'open' as string | null,
  isLoading: false,
  error: null as unknown,
}

vi.mock('@/hooks/useProperty', () => ({ useProperty: () => mockProperty }))
vi.mock('@/hooks/useListingCounts', () => ({ useCountSeenWhileOpen: () => {}, useCountShownWhenVisible: () => () => {} }))
vi.mock('@/hooks/useListingApariciones', () => ({ useListingsApariciones: () => ({ byId: {}, total: undefined, isLoading: false, isError: false }) }))
// DISC-04: a closed listing loads similar homes; no Firestore here.
vi.mock('@/hooks/useExploreListings', () => ({ useExploreListings: () => ({ data: [], isLoading: false }) }))
vi.mock('@/hooks/useDocumentMeta', () => ({ useDocumentMeta: (m: unknown) => documentMetaMock(m) }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: () => mockAuth }))
vi.mock('@/lib/analytics', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/analytics')>()
  return {
    priceBandFor: actual.priceBandFor,
    AnalyticsLogger: {
      listingViewed: listingViewedMock,
      contactRevealed: contactRevealedMock,
      contactTapped: contactTappedMock,
      contactGateStep: contactGateStepMock,
      contactRevealFailed: contactRevealFailedMock,
    },
  }
})
vi.mock('@/lib/firebase', () => ({ analytics: {} }))
vi.mock('@/services/contactService', () => ({
  contactService: { getListingContact: getListingContactMock },
  ContactDenied: class ContactDenied extends Error {
    constructor(public reason: string) {
      super(reason)
    }
  },
}))
vi.mock('@/services/authService', () => ({ authService: { logout: logoutMock } }))
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }))
vi.mock('@/components/lists/SaveButton', () => ({ default: () => <button>GUARDAR</button> }))
vi.mock('@/app/features/boost/components/BoostPurchaseFlow', () => ({ default: () => null }))
vi.mock('@/components/ShareFormatModal', () => ({ default: () => null }))
vi.mock('@/app/components/GalleryModal', () => ({ default: () => null }))
vi.mock('@/components/AppStoreBadges', () => ({ default: () => null }))

import PropertyPage from '../PropertyPage'

const LISTING = {
  id: 'listing_1', ownerId: 'owner-1', description: 'Casa', role: 'owner',
  price: { amount: 1200, currency: 'USD' }, operationType: 'venta', status: 'active',
  viewCount: 3, showExactLocation: false, media: { photoKeys: [] },
}
const PROPERTY = {
  propertyType: 'casa', operationType: 'venta',
  specs: { totalAreaInSquareMeters: 120, bedroomCount: 3, bathroomCount: 2, propertyAmenities: [] },
  location: { distrito: 'Castilla', provincia: 'Piura', departamento: 'Piura', calle: '', urbanizacion: '' },
  media: { photoKeys: [] },
}

function renderPage(entry = '/property/listing_1') {
  return render(
    <MemoryRouter initialEntries={[entry]}>
      <Routes>
        <Route path="/property/:id" element={<PropertyPage />} />
      </Routes>
    </MemoryRouter>,
  )
}

function show(extra: Record<string, unknown>, propertyType = 'casa') {
  mockProperty.listing = { ...LISTING, ...extra }
  mockProperty.property = { ...PROPERTY, propertyType }
  mockProperty.view = 'open'
  mockAuth.user = { id: 'stranger', isPhoneVerified: true }
}

beforeEach(() => {
  vi.clearAllMocks()
  align.on = false
  asesorNameMock.mockReturnValue(null)
  mockAuth.firebaseUser = { emailVerified: true }
})

afterEach(() => vi.restoreAllMocks())

const panel = () => screen.getByRole('region', { name: 'Lo ofrece' })
const whatsapp = () => screen.getAllByRole('button', { name: /whatsapp/i })[0]! as HTMLButtonElement

describe('a Reservada, switch on (w-listing-reserved)', () => {
  it('the card in «Lo ofrece» says it, and the WhatsApp button is off', () => {
    align.on = true
    show({ availability: 'reserved' })
    renderPage()
    expect(screen.getByTestId('reserved-chip').textContent).toBe('Reservada')
    expect(screen.getByTestId('offerers-notice').textContent).toBe('Está reservadaPor ahora no recibe contactos nuevos.')
    // The card is the one place that says it: no second line under the chips.
    expect(screen.getAllByRole('status')).toHaveLength(1)
    expect(whatsapp().disabled).toBe(true)
    fireEvent.click(whatsapp())
    expect(getListingContactMock).not.toHaveBeenCalled()
  })
  it('back from the sign-up steps (#contactar), a Reservada does not open the contact by itself', () => {
    align.on = true
    show({ availability: 'reserved' })
    renderPage('/property/listing_1#contactar')
    expect(getListingContactMock).not.toHaveBeenCalled()
  })
  it('switch off: the same return still carries on, as before', () => {
    show({ availability: 'reserved' })
    renderPage('/property/listing_1#contactar')
    expect(getListingContactMock).toHaveBeenCalled()
  })
  it('a departamento agrees: «Está reservado»', () => {
    align.on = true
    show({ availability: 'reserved' }, 'departamento')
    renderPage()
    expect(screen.getByTestId('offerers-notice').textContent).toContain('Está reservado')
  })
  it('switch off: the page as before — the line, and a live button', () => {
    show({ availability: 'reserved' })
    renderPage()
    expect(screen.queryByTestId('offerers-notice')).toBeNull()
    expect(screen.getByRole('status').textContent).toBe('Está reservada: por ahora no recibe contactos nuevos.')
    expect(whatsapp().disabled).toBe(false)
  })
  it('an available listing keeps a live button with the switch on', () => {
    align.on = true
    show({})
    renderPage()
    expect(screen.queryByTestId('offerers-notice')).toBeNull()
    expect(whatsapp().disabled).toBe(false)
  })
})

describe('an owner whose asesor attends (w-listing-agent)', () => {
  const ATTENDED = { assignedRealtorId: 'asesor-1', assignmentStatus: 'accepted' }
  it('switch on: the asesor is named from his public profile, and the note says whom the message reaches', () => {
    align.on = true
    asesorNameMock.mockReturnValue('Miguel Castro')
    show(ATTENDED)
    renderPage()
    expect(asesorNameMock).toHaveBeenLastCalledWith('asesor-1')
    expect(panel().textContent).toContain('Lo atiende Miguel Castro, asesor')
    expect(panel().textContent).toContain('Tu mensaje le llega al asesor que eligió el dueño.')
    expect(panel().textContent).toContain('Dueño directo')
  })
  it('switch on, no public profile: «Lo atiende un asesor», with the note', () => {
    align.on = true
    show(ATTENDED)
    renderPage()
    expect(panel().textContent).toContain('Lo atiende un asesor')
    expect(panel().textContent).toContain('Tu mensaje le llega al asesor que eligió el dueño.')
  })
  it('switch off: no profile read, no name, no note', () => {
    show(ATTENDED)
    renderPage()
    expect(asesorNameMock).not.toHaveBeenCalledWith('asesor-1')
    expect(panel().textContent).toContain('Lo atiende un asesor')
    expect(panel().textContent).not.toContain('Tu mensaje le llega')
  })
  it('the name asked for is the asesor the server routes buyers to: representation first', () => {
    align.on = true
    show({ ...ATTENDED, representationUid: 'asesor-2' })
    renderPage()
    expect(asesorNameMock).toHaveBeenLastCalledWith('asesor-2')
  })
  it('a pending invitation reads no profile, even with the switch on', () => {
    align.on = true
    show({ assignedRealtorId: 'asesor-1', assignmentStatus: 'pending_acceptance' })
    renderPage()
    expect(asesorNameMock).not.toHaveBeenCalledWith('asesor-1')
    expect(panel().textContent).not.toContain('Lo atiende')
  })
})
