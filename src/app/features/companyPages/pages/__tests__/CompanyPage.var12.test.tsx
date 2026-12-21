// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom'

/**
 * DISC-25 — an inmobiliaria's page (concept w-store, w-x-storeteam,
 * w-x-storeabout) and the listing opened from it («Volver a …»).
 */

const svc = vi.hoisted(() => ({
  resolveSlug: vi.fn(), getCompany: vi.fn(), getFeed: vi.fn(), getCompanyListings: vi.fn(), getProfiles: vi.fn(), reportPage: vi.fn(),
}))
const sw = vi.hoisted(() => ({ companyPages: true as boolean | 'loading', phoneProfiles: true as boolean }))

const fol = vi.hoisted(() => ({ uid: 'carla' as string | null, set: vi.fn(), read: vi.fn(), openEntrar: vi.fn() }))
vi.mock('@/app/features/directory/directoryService', () => ({ setFollow: (...a: unknown[]) => fol.set(...a), readFollowing: (...a: unknown[]) => fol.read(...a) }))
vi.mock('@/app/features/entrar/entrarStore', () => ({ useEntrarStore: (sel: (s: unknown) => unknown) => sel({ openEntrar: fol.openEntrar }) }))
vi.mock('../../services/publicPagesService', () => ({
  publicPagesService: svc,
  PAGE_REPORT_REASONS: ['Información falsa', 'Otro'],
}))
vi.mock('@/lib/capabilitySwitches', () => ({
  useCapabilitySwitchState: (n: string) => (n === 'companyPages' ? sw.companyPages : false),
  useCapabilitySwitch: (n: string) => n === 'phoneProfiles' && sw.phoneProfiles,
}))
vi.mock('@/stores/authStore', () => ({ useAuthStore: (sel: (s: unknown) => unknown) => sel({ firebaseUser: fol.uid ? { uid: fol.uid } : null, user: null }) }))
vi.mock('@/hooks/useDocumentMeta', () => ({ useDocumentMeta: () => {} }))
const visits = vi.hoisted(() => ({ recordPageVisit: vi.fn() }))
vi.mock('@/app/features/tuPagina/services/tuPaginaService', () => visits)
vi.mock('@/hooks/useListingCounts', () => ({ useCountShownWhenVisible: () => () => {} }))
vi.mock('@/components/lists/SaveButton', () => ({ default: () => <button type="button">Guardar</button> }))
vi.mock('@/components/explore/ExploreMap', () => ({
  default: (p: { items: unknown[]; linkState?: unknown }) => <div data-testid="map" data-count={p.items.length} data-state={JSON.stringify(p.linkState)} />,
}))

import { CompanyBySlugPage, CompanyByIdPage } from '../CompanyPage'

const COMPANY = {
  id: 'inmA', name: 'Sol del Norte', slug: 'sol-del-norte', about: 'Desde 2014 ayudamos a familias de Piura.',
  logoKey: null, coverKey: 'inm-covers/inmA/1.webp', districts: ['PE200101'], whatsapp: '51987654321', rucVerified: true, sinceYear: 2026,
}
const FEED = { public: true, slug: 'sol-del-norte', shortCode: 'abc2def', listingIds: ['l1', 'l2'], listingCount: 2, vitrinaIds: ['l1'], extras: false }
const item = (id: string, op: 'venta' | 'alquiler', rep: string | null) => ({
  listing: {
    id, ownerId: 'ada', inmId: 'inmA', representationUid: rep, operationType: op, status: 'active', price: { amount: 100000, currency: 'USD' },
    showExactLocation: true, isBoosted: false, boostScore: 0,
  },
  property: { propertyType: 'casa', specs: { bedroomCount: 3 }, location: { distrito: 'Castilla', latitude: -5.2, longitude: -80.6 }, media: { photoKeys: [] } },
})
const PROFILE = (uid: string, n: number) => ({
  uid, name: uid === 'lucia' ? 'Lucía Paredes' : 'Diego Ramírez', photoKey: null, slug: uid, districts: [], inmId: 'inmA', inmName: 'Sol del Norte',
  inmSlug: 'sol-del-norte', listingIds: [], listingCount: n, mvcsNumber: null,
})

function Where() {
  const l = useLocation()
  return <div data-testid="where" data-path={l.pathname} data-state={JSON.stringify(l.state)} />
}

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/:slug" element={<CompanyBySlugPage />} />
        <Route path="/inmobiliaria/:inmId" element={<CompanyByIdPage />} />
        <Route path="/a/:slug" element={<Where />} />
        <Route path="/property/:id" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  fol.uid = 'carla'; fol.read.mockResolvedValue(new Set()); fol.set.mockResolvedValue({ ok: true })
  sw.companyPages = true
  sw.phoneProfiles = true
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) { this.setAttribute('open', '') }
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) { this.removeAttribute('open') }
  width(true)
  svc.resolveSlug.mockResolvedValue({ kind: 'inmobiliaria', targetId: 'inmA', current: true })
  svc.getCompany.mockResolvedValue(COMPANY)
  svc.getFeed.mockResolvedValue(FEED)
  svc.getCompanyListings.mockResolvedValue([item('l1', 'venta', 'lucia'), item('l2', 'alquiler', 'diego')])
  svc.getProfiles.mockResolvedValue(new Map([['lucia', PROFILE('lucia', 14)], ['diego', PROFILE('diego', 9)]]))
})


const width = (phone: boolean) => {
  window.matchMedia = ((q: string) => ({ matches: phone && q.includes('max-width'), media: q, addEventListener() {}, removeEventListener() {} })) as never
}

describe('VAR-12 — the page at phone width (concept m-w-store-ios)', () => {
  it('counts on one line without the address, WhatsApp, the three short tabs, the Mapa chip last', async () => {
    renderAt('/sol-del-norte')
    expect(await screen.findByRole('heading', { name: 'Sol del Norte' })).toBeTruthy()
    expect(screen.getByTestId('company-page').dataset.phone).toBe('')
    expect(screen.getByText('Verificada')).toBeTruthy()
    expect(screen.getByTestId('company-counts').textContent).toBe('2 propiedades')
    expect(screen.queryByText(`${window.location.host}/sol-del-norte`)).toBeNull()
    expect(screen.getByRole('link', { name: /WhatsApp/ }).className).toMatch(/flex-1/)
    expect(screen.getByRole('button', { name: 'Seguir a Sol del Norte' })).toBeTruthy()
    const chips = screen.getByRole('button', { name: 'Todas' }).parentElement!
    expect(chips.className).not.toMatch(/flex-wrap/)
    expect(chips.lastElementChild!.textContent).toMatch(/Mapa/)
  })

  it('the listings are one column', async () => {
    renderAt('/sol-del-norte')
    const tile = (await screen.findAllByTestId('listing-card'))[0]!
    expect(tile.closest('.grid')!.className).not.toMatch(/grid-cols-2/)
  })

  it('switch off: the address stays, as DISC-25 built it', async () => {
    sw.phoneProfiles = false
    renderAt('/sol-del-norte')
    expect(await screen.findByText(`${window.location.host}/sol-del-norte`)).toBeTruthy()
    expect(screen.getByTestId('company-page').dataset.phone).toBeUndefined()
  })
})

describe('Seguir on the inmobiliaria page (phone)', () => {
  it('follows inm_<id> and flips to Siguiendo', async () => {
    renderAt('/sol-del-norte')
    fireEvent.click(await screen.findByRole('button', { name: 'Seguir a Sol del Norte' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Siguiendo a Sol del Norte' })).toBeTruthy())
    expect(fol.set).toHaveBeenCalledWith('carla', expect.objectContaining({ kind: 'inmobiliaria', id: 'inmA' }), true)
  })
  it('a visitor gets the sign-in window', async () => {
    fol.uid = null
    renderAt('/sol-del-norte')
    fireEvent.click(await screen.findByRole('button', { name: 'Seguir a Sol del Norte' }))
    expect(fol.openEntrar).toHaveBeenCalled()
  })
  it('switch off: no Seguir, as before', async () => {
    sw.phoneProfiles = false
    renderAt('/sol-del-norte')
    await screen.findByRole('heading', { name: 'Sol del Norte' })
    expect(screen.queryByRole('button', { name: /Seguir a/ })).toBeNull()
  })
})
