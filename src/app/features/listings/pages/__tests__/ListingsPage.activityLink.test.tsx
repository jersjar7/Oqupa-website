// @vitest-environment jsdom
// F-03b — Mis propiedades is how a phone reaches Actividad (the bottom tabs
// have no room for it): "Ver actividad" beside the page actions, only while
// the `activityList` switch is on.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

const state = vi.hoisted(() => ({ on: true }))
// PUB-16: the toast lift above the phone tabs is always mounted now (asesor notices use the toast too).
vi.mock('@/hooks/useMediaQuery', () => ({ useIsDesktop: () => true }))
vi.mock('@/lib/capabilitySwitches', () => ({ useCapabilitySwitch: (name: string) => name === 'activityList' && state.on, useCapabilitySwitchState: () => false }))
vi.mock('@/app/components/shell/pageMetaContext', () => ({ useSetPageMeta: () => {} }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: () => ({ user: { id: 'me', isVerifiedRealtor: false } }) }))
vi.mock('@/hooks/useListings', () => ({ useUserListingsWithProperties: () => ({ data: [], isLoading: false, error: null, refetch: vi.fn() }) }))
vi.mock('@/hooks/useListingApariciones', () => ({ useListingsApariciones: () => ({ byId: {} }) }))
vi.mock('@/hooks/useRealtorLeads', () => ({ useAgentAssignments: () => ({ data: [], isLoading: false }) }))
vi.mock('@/app/features/dashboard/components/ListingCard', () => ({ default: () => null }))

import ListingsPage from '../ListingsPage'

const renderPage = () => render(<MemoryRouter initialEntries={['/app/listings']}><ListingsPage /></MemoryRouter>)

beforeEach(() => { state.on = true })

describe('Mis propiedades → Actividad', () => {
  it('switch on: "Ver actividad" links to /app/actividad, beside PUBLICAR', () => {
    renderPage()
    expect(screen.getByRole('link', { name: 'Ver actividad' }).getAttribute('href')).toBe('/app/actividad')
    expect(screen.getAllByRole('button', { name: /publicar/i }).length).toBeGreaterThan(0)
  })

  it('switch off: no link', () => {
    state.on = false
    renderPage()
    expect(screen.queryByRole('link', { name: 'Ver actividad' })).toBeNull()
  })
})
