// @vitest-environment jsdom
// DISC-33 — Guardados with its two views as one control. No Búsquedas (ADR-085).
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

const h = vi.hoisted(() => ({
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
// WEB-CARD: the one listing card is tested on its own (ListingCard.test.tsx); here it is a stub.
vi.mock('@/components/listing/ListingCard', () => ({
  default: ({ item, nuevo }: { item: { listing: { id: string } }; nuevo?: boolean }) => <div data-testid="listing-card-stub">{nuevo ? <span>Nuevo</span> : null}{item.listing.id}</div>,
}))

const { default: AccountGuardadosPage } = await import('../pages/AccountGuardadosPage')
vi.mock('../pages/LegacyGuardados', () => ({ default: () => <div>LEGACY</div> }))

const iso = (ms: number) => new Date(Date.now() - ms).toISOString()
const D = 86_400_000
const src = (key: string, name: string, kind = 'inmobiliaria') => ({ kind, key, name, photoKey: null, slug: name.toLowerCase().replace(/ /g, '-') })
const tileItem = (id: string) => ({ listing: { id } })

const renderAt = (url = '/app/lists') => render(<MemoryRouter initialEntries={[url]}><AccountGuardadosPage /></MemoryRouter>)

beforeEach(() => { h.on = true; h.ids = []; h.items = []; h.feed = { status: 'ok', following: false, items: [], sources: [] } })
afterEach(cleanup)

describe('Guardados, two views', () => {
  it('switch off: the old flat list', () => {
    h.on = false
    renderAt()
    expect(screen.getByText('LEGACY')).toBeTruthy()
  })

  it('one control, Propiedades and Siguiendo, with counts; no Búsquedas', async () => {
    h.ids = ['a', 'b']; h.items = [tileItem('a'), tileItem('b')]
    h.feed = { status: 'ok', following: true, items: [], sources: [src('inm_1', 'Sol del Norte'), src('u2', 'Miguel Castro', 'asesor')] }
    renderAt()
    expect(screen.getAllByRole('radio').map((r) => r.textContent)).toEqual(['Propiedades', 'Siguiendo'])
    await waitFor(() => expect(screen.getByRole('radio', { name: 'Siguiendo · 2' })).toBeTruthy())
    expect(screen.queryByText(/búsquedas/i)).toBeNull()
    expect(screen.getAllByTestId('saved-tile')).toHaveLength(2)
  })

  it('the count equals the cards drawn: a saved house nobody can see is not counted', async () => {
    h.ids = ['a', 'b']; h.items = [tileItem('a')]
    renderAt()
    await waitFor(() => expect(screen.getAllByRole('radio')[0]!.textContent).toBe('Propiedades · 1'))
    expect(screen.getAllByTestId('saved-tile')).toHaveLength(1)
    expect(screen.getAllByRole('radio')[0]!.textContent).toBe('Propiedades · 1')
  })

  it('nothing saved: the drawn empty state with the way to the map', () => {
    renderAt()
    expect(screen.getByText('Aún no tienes guardados')).toBeTruthy()
    expect(screen.getByText('Toca el corazón en las propiedades que te gusten.')).toBeTruthy()
    expect(screen.getByRole('link', { name: /ver el mapa/i }).getAttribute('href')).toBe('/explorar')
  })

  it('Siguiendo with nobody followed: «Todavía no sigues a nadie» and Ver inmobiliarias', async () => {
    renderAt('/app/lists?vista=siguiendo')
    await waitFor(() => expect(screen.getByText('Todavía no sigues a nadie')).toBeTruthy())
    expect(screen.getByRole('link', { name: /ver inmobiliarias/i }).getAttribute('href')).toBe('/inmobiliarias')
  })

  it('Siguiendo with follows but nothing new: «Nada nuevo por ahora» naming them', async () => {
    h.feed = { status: 'ok', following: true, items: [], sources: [src('u1', 'Algarrobo', 'asesor'), src('u2', 'Miguel Castro', 'asesor')] }
    renderAt('/app/lists?vista=siguiendo')
    await waitFor(() => expect(screen.getByText('Nada nuevo por ahora')).toBeTruthy())
    expect(screen.getByText('Sigues a Algarrobo y a Miguel Castro. Cuando publiquen algo, aparecerá aquí.')).toBeTruthy()
  })

  it('Siguiendo with news: who she follows with «nuevas», and each house with who published it', async () => {
    h.items = [tileItem('x'), tileItem('y')]
    h.feed = {
      status: 'ok', following: true,
      items: [
        { listingId: 'x', source: { kind: 'inmobiliaria', key: 'inm_1' }, publishedAt: iso(2 * D), boosted: false },
        { listingId: 'y', source: { kind: 'inmobiliaria', key: 'inm_1' }, publishedAt: iso(5 * D), boosted: false },
      ],
      sources: [src('inm_1', 'Sol del Norte'), src('inm_2', 'Grupo Tallán')],
    }
    renderAt('/app/lists?vista=siguiendo')
    await waitFor(() => expect(screen.getAllByTestId('siguiendo-tile')).toHaveLength(2))
    expect(screen.getByText('2 nuevas')).toBeTruthy()
    expect(screen.getByText('Nada nuevo')).toBeTruthy()
    expect(screen.getByText('Lo nuevo de quienes sigues, lo más reciente primero')).toBeTruthy()
    expect(screen.getAllByText(/publicó · hace 2 días/)).toHaveLength(1)
    expect(screen.getByRole('link', { name: /buscar inmobiliarias/i }).getAttribute('href')).toBe('/inmobiliarias')
    expect(screen.getAllByText('Nuevo').length).toBe(1)
  })

  it('a feed that cannot load says so and offers Reintentar', async () => {
    h.feed = null
    renderAt('/app/lists?vista=siguiendo')
    await waitFor(() => expect(screen.getByText('No pudimos cargar Siguiendo. Vuelve a intentarlo.')).toBeTruthy())
    expect(screen.getByRole('button', { name: /reintentar/i })).toBeTruthy()
  })

  it('C91: while Siguiendo loads, grey shapes for who she follows and the news, and no numbers on the tabs', () => {
    h.feed = null
    renderAt('/app/lists?vista=siguiendo')
    expect(screen.getByTestId('siguiendo-skeleton-sources')).toBeTruthy()
    expect(screen.getAllByTestId('listing-tile-skeleton').length).toBe(3)
    expect(screen.getAllByRole('radio').map((r) => r.textContent)).toEqual(['Propiedades', 'Siguiendo'])
  })

  it('C92: the failed card has an alert icon, the line and Reintentar; no numbers on the tabs', async () => {
    h.feed = null
    renderAt('/app/lists?vista=siguiendo')
    await waitFor(() => expect(screen.getByTestId('load-failed')).toBeTruthy())
    expect(screen.getAllByRole('radio').map((r) => r.textContent)).toEqual(['Propiedades', 'Siguiendo'])
  })

  it('C93: quiet with three or more accounts shows three faces and counts them', async () => {
    h.feed = { status: 'ok', following: true, items: [], sources: ['A', 'B', 'C', 'D', 'E'].map((n) => src('k' + n, n, 'asesor')) }
    renderAt('/app/lists?vista=siguiendo')
    await waitFor(() => expect(screen.getByText('Sigues a 5 cuentas. Cuando publiquen algo, aparecerá aquí.')).toBeTruthy())
    expect(screen.getByTestId('quiet-faces').children).toHaveLength(3)
    expect(screen.getByRole('radio', { name: 'Siguiendo · 5' })).toBeTruthy()
  })

  it('choosing Siguiendo switches the view', async () => {
    renderAt()
    fireEvent.click(screen.getAllByRole('radio')[1]!)
    await waitFor(() => expect(screen.getByText('Todavía no sigues a nadie')).toBeTruthy())
  })
})
