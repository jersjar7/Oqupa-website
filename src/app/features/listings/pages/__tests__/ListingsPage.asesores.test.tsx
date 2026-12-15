// @vitest-environment jsdom
// PUB-16 — Mis propiedades: the asesor banners above the cards, "Con Miguel
// Castro" on the card, and the line that greets her back from "Asesores
// interesados" ("Ahora trabajas con Miguel. Le enviamos tu WhatsApp.").
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

const state = vi.hoisted(() => ({ items: [] as unknown[] }))
const getClaimsForOwner = vi.hoisted(() => vi.fn())
vi.mock('@/lib/capabilitySwitches', () => ({ useCapabilitySwitch: (name: string) => name === 'commandGateway', useCapabilitySwitchState: () => false }))
vi.mock('@/app/components/shell/pageMetaContext', () => ({ useSetPageMeta: () => {} }))
vi.mock('@/stores/authStore', () => {
  const s = { user: { id: 'me', isVerifiedRealtor: false }, firebaseUser: { uid: 'me' } }
  return { useAuthStore: (sel?: (x: unknown) => unknown) => (sel ? sel(s) : s) }
})
vi.mock('@/hooks/useListings', () => ({ useUserListingsWithProperties: () => ({ data: state.items, isLoading: false, error: null, refetch: vi.fn() }) }))
vi.mock('@/hooks/useListingApariciones', () => ({ useListingsApariciones: () => ({ byId: {} }) }))
vi.mock('@/hooks/useRealtorLeads', () => ({ useAgentAssignments: () => ({ data: [], isLoading: false }) }))
vi.mock('@/hooks/useMediaQuery', () => ({ useIsDesktop: () => true }))
vi.mock('@/services/firestoreService', () => ({ firestoreService: { getClaimsForOwner } }))
vi.mock('@/app/features/dashboard/components/ListingCard', () => ({
  default: ({ chosenAsesorName }: { chosenAsesorName?: string }) => <div data-testid="card">{chosenAsesorName ?? ''}</div>,
}))

import ListingsPage from '../ListingsPage'

const item = (listing: Record<string, unknown>) => ({
  listing: { id: 'L1', ownerId: 'me', status: 'active', wantsRealtorHelp: true, currentClaimsCount: 1, ...listing },
  property: { propertyType: 'casa', operationType: 'venta', location: { distrito: 'Castilla' } },
})

function renderPage(entry: string | { pathname: string; state: unknown } = '/app/listings') {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[entry]}><ListingsPage /></MemoryRouter>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  state.items = []
  getClaimsForOwner.mockReset()
  getClaimsForOwner.mockResolvedValue([
    { id: 'L1_m', listingId: 'L1', realtorId: 'm', realtorName: 'Miguel Castro', realtorBusinessName: '', realtorPhone: '+51900000001', claimedAt: new Date() },
  ])
})

describe('Mis propiedades — asesores (PUB-16)', () => {
  it('chosen: the banner above the cards, and "Miguel Castro" handed to the card', async () => {
    state.items = [item({ assignedRealtorId: 'm', assignmentStatus: 'accepted' })]
    renderPage()
    const banner = await screen.findByText('Trabajas con Miguel Castro en tu casa en Castilla')
    const card = screen.getByTestId('card')
    expect(card.textContent).toBe('Miguel Castro')
    expect(banner.compareDocumentPosition(card) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('offers waiting: "1 asesor quiere ayudarte…"', async () => {
    state.items = [item({})]
    renderPage()
    expect(await screen.findByText('1 asesor quiere ayudarte a vender tu casa en Castilla')).toBeTruthy()
  })

  it('no listing needs offers: nothing is read', () => {
    state.items = [item({ wantsRealtorHelp: false, currentClaimsCount: 0 })]
    renderPage()
    expect(getClaimsForOwner).not.toHaveBeenCalled()
  })

  it('back from a choice: "Ahora trabajas con Miguel. Le enviamos tu WhatsApp."', async () => {
    renderPage({ pathname: '/app/listings', state: { asesorNotice: 'chosen', first: 'Miguel' } })
    expect(await screen.findByText('Ahora trabajas con Miguel. Le enviamos tu WhatsApp.')).toBeTruthy()
  })

  it('back from stopping: buyers write to her again', async () => {
    renderPage({ pathname: '/app/listings', state: { asesorNotice: 'stopped' } })
    expect(await screen.findByText('Listo. Los compradores te escribirán a ti.')).toBeTruthy()
  })
})
