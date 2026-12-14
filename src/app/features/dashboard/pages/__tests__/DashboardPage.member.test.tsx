// @vitest-environment jsdom
// NEG-13 (ADR-082, ADR-086): a member of an inmobiliaria has no Mis
// propiedades — not on Mi panel either, so no personal "+ Publicar" there.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import type { AccountContext } from '@/app/features/account/accountContext'

const st = vi.hoisted(() => ({ ctx: null as AccountContext | null }))
vi.mock('@/hooks/useListings', () => ({ useUserListingsWithProperties: () => ({ data: [], isLoading: false, isError: false }) }))
vi.mock('@/hooks/useListingApariciones', () => ({ useListingsApariciones: () => ({ total: 0, isLoading: false, isError: false }) }))
vi.mock('@/hooks/useBoost', () => ({ useUserBoostPayments: () => ({ data: [] }) }))
vi.mock('@/hooks/useAdmin', () => ({ usePendingRealtorApplicationsCount: () => ({ data: 0 }) }))
vi.mock('@/hooks/useRealtorLeads', () => ({
  useAvailableLeads: () => ({ data: [], isLoading: false }),
  useClaimStatus: () => ({ canClaim: true, remaining: 5, limit: 5 }),
  useAgentAssignments: () => ({ data: [], isLoading: false }),
}))
vi.mock('@/app/components/shell/viewAsContext', () => ({ useViewAs: () => ({ viewAs: 'self', setViewAs: () => {} }) }))
vi.mock('@/app/components/shell/pageMetaContext', () => ({ useSetPageMeta: () => {} }))
vi.mock('@/stores/authStore', () => ({
  useAuthStore: (sel?: (s: unknown) => unknown) => {
    const s = { user: { id: 'u1', name: 'Ana', isVerifiedRealtor: true }, firebaseUser: { uid: 'u1' } }
    return sel ? sel(s) : s
  },
}))
vi.mock('@/app/features/account/accountContext', async (orig) => ({
  ...(await orig<typeof import('@/app/features/account/accountContext')>()),
  useAccountContext: () => ({ on: true, ctx: st.ctx }),
}))

const { default: DashboardPage } = await import('../DashboardPage')
const renderPage = () => render(<MemoryRouter><DashboardPage /></MemoryRouter>)

beforeEach(() => { st.ctx = null })

describe('Mi panel for a member', () => {
  it('no Mis propiedades section and no personal Publicar', () => {
    st.ctx = { kind: 'member', inmId: 'sol1', inmName: 'Sol del Norte', logoKey: null, role: 'asesor' }
    renderPage()
    expect(screen.queryByText('Mis propiedades')).toBeNull()
    expect(screen.queryByRole('link', { name: /Publicar/ })).toBeNull()
    expect(screen.queryByText(/Publica un anuncio/)).toBeNull()
  })
  it.each<[string, AccountContext | null]>([['independent', { kind: 'independent' }], ['not known yet', null]])('%s: as before', (_n, ctx) => {
    st.ctx = ctx
    renderPage()
    expect(screen.getByText('Mis propiedades')).toBeTruthy()
  })
})
