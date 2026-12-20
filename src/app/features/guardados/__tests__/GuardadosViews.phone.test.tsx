// @vitest-environment jsdom
// VAR-16 (concept m-w-guardados, m-w-guardados-empty): Guardados at phone width, behind `phoneDirectory`.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

const h = vi.hoisted(() => ({ phone: true,
  on: true as boolean | 'loading',
  ids: [] as string[],
  feed: null as unknown,
  items: [] as unknown[],
}))
vi.mock('@/lib/capabilitySwitches', () => ({ useCapabilitySwitchState: () => h.on, useCapabilitySwitch: () => false }))
vi.mock('@/app/components/shell/pageMetaContext', () => ({ useSetPageMeta: () => {} }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: (sel: (s: unknown) => unknown) => sel({ firebaseUser: { uid: 'u' } }) }))
vi.mock('@/stores/favoritesStore', () => ({
  useFavoritesStore: Object.assign((sel: (s: unknown) => unknown) => sel({ ids: h.ids, isLoading: false, loadFailed: false }), { getState: () => ({ initialize: vi.fn() }) }),
}))
vi.mock('@/hooks/useListListings', () => ({ useListListings: () => ({ items: h.items, isLoading: false, missingIds: [], failedIds: [], retry: vi.fn() }) }))
vi.mock('../guardadosService', () => ({ FEED_FAILED: 'No pudimos cargar Siguiendo. Vuelve a intentarlo.', readFeed: vi.fn(async () => h.feed) }))
vi.mock('@/components/lists/SaveButton', () => ({ default: ({ listingId }: { listingId: string }) => <button aria-label={`corazón ${listingId}`} /> }))
vi.mock('@/lib/map/explorar', () => ({
  explorarTile: ({ listing }: { listing: { id: string } }) => ({ href: `/property/${listing.id}`, price: 'US$ 1', typeLabel: 'Casa', bedrooms: 3, areaM2: 160, address: 'Los Ejidos, Piura', operation: 'venta' }),
}))

vi.mock('@/app/features/phoneDirectory/phoneDirectory', async (orig) => ({ ...(await orig<object>()), usePhoneDirectory: () => h.phone }))
const { default: AccountGuardadosPage } = await import('../pages/AccountGuardadosPage')
vi.mock('../pages/LegacyGuardados', () => ({ default: () => <div>LEGACY</div> }))

const tileItem = (id: string) => ({ listing: { id } })
const renderAt = (url = '/app/lists') => render(<MemoryRouter initialEntries={[url]}><AccountGuardadosPage /></MemoryRouter>)
beforeEach(() => { h.on = true; h.phone = true; h.ids = []; h.items = []; h.feed = { status: 'ok', following: false, items: [], sources: [] } })
afterEach(cleanup)

describe('Guardados at phone width', () => {
  it('two columns of small cards: price, then «Casa · Los Ejidos»; no facts line, no operation word', () => {
    h.ids = ['a', 'b']; h.items = [tileItem('a'), tileItem('b')]
    renderAt()
    expect(screen.getAllByTestId('saved-tile')).toHaveLength(2)
    expect(screen.getAllByText('Casa · Los Ejidos')).toHaveLength(2)
    expect(screen.queryByText(/hab\./)).toBeNull()
    expect(screen.queryByText('Venta')).toBeNull()
    const grid = screen.getAllByTestId('saved-tile')[0]!.parentElement!
    expect(grid.className).toContain('grid-cols-2')
  })
  it('the two tabs are one control without counts, as drawn', () => {
    h.ids = ['a']; h.items = [tileItem('a')]
    renderAt()
    expect(screen.getAllByRole('radio').map((r) => r.textContent)).toEqual(['Propiedades', 'Siguiendo'])
  })
  it('L129: Siguiendo at phone width: «Sigues a 3 cuentas», their faces, the label, and two columns', async () => {
    const mk = (k: string, n: string) => ({ kind: 'inmobiliaria', key: k, name: n, photoKey: null, slug: null })
    h.items = [tileItem('x'), tileItem('y')]
    h.feed = { status: 'ok', following: true,
      items: [{ listingId: 'x', source: { kind: 'inmobiliaria', key: 'a' }, publishedAt: null, boosted: false }, { listingId: 'y', source: { kind: 'inmobiliaria', key: 'b' }, publishedAt: null, boosted: false }],
      sources: [mk('a', 'Sol del Norte'), mk('b', 'Lucia P'), mk('c', 'Casa Piura')] }
    renderAt('/app/lists?vista=siguiendo')
    await waitFor(() => expect(screen.getByText('Sigues a 3 cuentas')).toBeTruthy())
    expect(screen.getByText('Nuevas de quienes sigues')).toBeTruthy()
    expect(screen.getByText('Sol del Norte')).toBeTruthy()
    const grid = screen.getAllByTestId('siguiendo-tile')[0]!.closest('ul')!
    expect(grid.className).toContain('grid-cols-2')
    expect(screen.getAllByRole('radio').map((r) => r.textContent)).toEqual(['Propiedades', 'Siguiendo'])
  })
  it('L130: Siguiendo that cannot load: icon circle, the line, Reintentar', async () => {
    h.feed = null
    renderAt('/app/lists?vista=siguiendo')
    await waitFor(() => expect(screen.getByText('No pudimos cargar Siguiendo. Vuelve a intentarlo.')).toBeTruthy())
    expect(screen.getByRole('button', { name: /reintentar/i })).toBeTruthy()
  })
  it('nothing saved: the drawn empty state', () => {
    renderAt()
    expect(screen.getByText('Aún no tienes guardados')).toBeTruthy()
    expect(screen.getByRole('link', { name: /ver el mapa/i })).toBeTruthy()
  })
  it('switch off or a computer: counts and the full card as DISC-33 built them', async () => {
    h.phone = false
    h.ids = ['a']; h.items = [tileItem('a')]
    renderAt()
    await waitFor(() => expect(screen.getAllByRole('radio')[0]!.textContent).toBe('Propiedades · 1'))
    expect(screen.getByText(/3 hab\./)).toBeTruthy()
  })
})
