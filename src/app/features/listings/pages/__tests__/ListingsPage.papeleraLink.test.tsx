// @vitest-environment jsdom
// F-06 — Papelera is reached from Mis propiedades (the concept: "la Papelera
// al final de Mis propiedades"), only while the `papelera` switch is on. The
// page also hosts the toast that "Se quitó · Deshacer" uses.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

const state = vi.hoisted(() => ({ on: true, items: [] as unknown[] }))
vi.mock('@/lib/capabilitySwitches', () => ({ useCapabilitySwitch: (name: string) => name === 'papelera' && state.on, useCapabilitySwitchState: () => false }))
vi.mock('@/app/components/shell/pageMetaContext', () => ({ useSetPageMeta: () => {} }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: () => ({ user: { id: 'me', isVerifiedRealtor: false } }) }))
vi.mock('@/hooks/useListings', () => ({ useUserListingsWithProperties: () => ({ data: state.items, isLoading: false, error: null, refetch: vi.fn() }) }))
vi.mock('@/hooks/useListingApariciones', () => ({ useListingsApariciones: () => ({ byId: {} }) }))
vi.mock('@/hooks/useRealtorLeads', () => ({ useAgentAssignments: () => ({ data: [], isLoading: false }) }))
vi.mock('@/hooks/useMediaQuery', () => ({ useIsDesktop: () => false }))
vi.mock('@/app/features/dashboard/components/ListingCard', () => ({ default: () => <div data-testid="card" /> }))

import ListingsPage from '../ListingsPage'

const renderPage = () => render(<MemoryRouter initialEntries={['/app/listings']}><ListingsPage /></MemoryRouter>)

beforeEach(() => { state.on = true; state.items = [] })

describe('Mis propiedades → Papelera', () => {
  it('switch on: a Papelera link to /app/papelera, even with no listings left', () => {
    renderPage()
    expect(screen.getByRole('link', { name: /Papelera/ }).getAttribute('href')).toBe('/app/papelera')
  })

  it('switch on with listings: the link comes after the cards', () => {
    state.items = [{ listing: { id: 'L1', ownerId: 'me' }, property: {} }]
    renderPage()
    const card = screen.getByTestId('card')
    const link = screen.getByRole('link', { name: /Papelera/ })
    expect(card.compareDocumentPosition(link) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('switch off: no link', () => {
    state.on = false
    renderPage()
    expect(screen.queryByRole('link', { name: /Papelera/ })).toBeNull()
  })

  it('hosts the page toast', () => {
    renderPage()
    expect(screen.getByTestId('toast-region')).toBeTruthy()
  })
})
