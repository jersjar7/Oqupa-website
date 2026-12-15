// @vitest-environment jsdom
// PUB-14 — Mis propiedades shows the table only while BOTH server switches are
// on (misPropiedadesTable + commandGateway); off — production today — the
// cards stay exactly as they were, and while the switches are still being
// read neither shows.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

const state = vi.hoisted(() => ({ sw: {} as Record<string, boolean | 'loading'> }))
vi.mock('@/lib/capabilitySwitches', () => ({
  useCapabilitySwitch: (n: string) => state.sw[n] === true,
  useCapabilitySwitchState: (n: string) => state.sw[n] ?? false,
}))
vi.mock('@/app/components/shell/pageMetaContext', () => ({ useSetPageMeta: () => {} }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: () => ({ user: { id: 'me', isVerifiedRealtor: false } }) }))
const items = [{ listing: { id: 'L1', ownerId: 'me', status: 'active' }, property: {} }]
vi.mock('@/hooks/useListings', () => ({ useUserListingsWithProperties: () => ({ data: items, isLoading: false, error: null, refetch: vi.fn() }) }))
vi.mock('@/hooks/useListingApariciones', () => ({ useListingsApariciones: () => ({ byId: {} }) }))
vi.mock('@/hooks/useRealtorLeads', () => ({ useAgentAssignments: () => ({ data: [], isLoading: false }) }))
vi.mock('@/hooks/useMediaQuery', () => ({ useIsDesktop: () => true }))
vi.mock('@/app/features/dashboard/components/ListingCard', () => ({ default: () => <div data-testid="card" /> }))
const analytics = vi.hoisted(() => ({ uid: 'unset' as string | null | undefined }))
vi.mock('@/app/features/analytics/useOwnerAnalytics', () => ({
  useOwnerAnalytics: (uid: string | undefined) => { analytics.uid = uid; return { status: 'loading' } },
}))
vi.mock('@/app/features/listings/myListings/OwnerListingsTable', () => ({
  default: () => <div data-testid="owner-table" />,
  NumbersPeriod: () => <button type="button">Últimos 30 días</button>,
}))

import ListingsPage from '../ListingsPage'

const renderPage = () => render(<MemoryRouter initialEntries={['/app/listings']}><ListingsPage /></MemoryRouter>)

beforeEach(() => { state.sw = {} })

describe('Mis propiedades → the table (PUB-14)', () => {
  it('both switches on: the table with its period, no cards; the nightly numbers are read', async () => {
    state.sw = { misPropiedadesTable: true, commandGateway: true }
    renderPage()
    expect(await screen.findByTestId('owner-table')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Últimos 30 días' })).toBeTruthy()
    expect(screen.queryByTestId('card')).toBeNull()
    expect(analytics.uid).toBe('me')
  })

  it('the table switch alone is not enough: the gateway carries every change', () => {
    state.sw = { misPropiedadesTable: true }
    renderPage()
    expect(screen.getByTestId('card')).toBeTruthy()
    expect(screen.queryByTestId('owner-table')).toBeNull()
  })

  it('switches off (production): today\'s cards', () => {
    renderPage()
    expect(screen.getByTestId('card')).toBeTruthy()
  })

  it('still reading the switches: the grey rows, never a flash of cards', () => {
    state.sw = { misPropiedadesTable: 'loading', commandGateway: 'loading' }
    renderPage()
    expect(screen.getByTestId('owner-table-skeleton')).toBeTruthy()
    expect(screen.queryByTestId('card')).toBeNull()
  })
})
