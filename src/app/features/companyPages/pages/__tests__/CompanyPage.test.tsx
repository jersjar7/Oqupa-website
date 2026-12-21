// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom'

/**
 * DISC-25 — an inmobiliaria's page (concept w-store, w-x-storeteam,
 * w-x-storeabout) and the listing opened from it («Volver a …»).
 */

const svc = vi.hoisted(() => ({
  resolveSlug: vi.fn(), getCompany: vi.fn(), getFeed: vi.fn(), getCompanyListings: vi.fn(), getProfiles: vi.fn(), reportPage: vi.fn(),
}))
const sw = vi.hoisted(() => ({ companyPages: true as boolean | 'loading' }))

const fol = vi.hoisted(() => ({ uid: 'carla' as string | null, set: vi.fn(), read: vi.fn(), openEntrar: vi.fn() }))
vi.mock('@/app/features/directory/directoryService', () => ({ setFollow: (...a: unknown[]) => fol.set(...a), readFollowing: (...a: unknown[]) => fol.read(...a) }))
vi.mock('@/app/features/entrar/entrarStore', () => ({ useEntrarStore: (sel: (s: unknown) => unknown) => sel({ openEntrar: fol.openEntrar }) }))
vi.mock('../../services/publicPagesService', () => ({
  publicPagesService: svc,
  PAGE_REPORT_REASONS: ['Información falsa', 'Otro'],
}))
vi.mock('@/lib/capabilitySwitches', () => ({
  useCapabilitySwitchState: (n: string) => (n === 'companyPages' ? sw.companyPages : false),
  useCapabilitySwitch: () => false,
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
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) { this.setAttribute('open', '') }
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) { this.removeAttribute('open') }
  window.matchMedia = ((q: string) => ({ matches: q.includes('min-width'), media: q, addEventListener() {}, removeEventListener() {} })) as never
  svc.resolveSlug.mockResolvedValue({ kind: 'inmobiliaria', targetId: 'inmA', current: true })
  svc.getCompany.mockResolvedValue(COMPANY)
  svc.getFeed.mockResolvedValue(FEED)
  svc.getCompanyListings.mockResolvedValue([item('l1', 'venta', 'lucia'), item('l2', 'alquiler', 'diego')])
  svc.getProfiles.mockResolvedValue(new Map([['lucia', PROFILE('lucia', 14)], ['diego', PROFILE('diego', 9)]]))
})

describe('the page (free)', () => {
  it('shows name, Verificada, counts, address, listings and its own map; no cover and no Equipo without Negocio', async () => {
    renderAt('/sol-del-norte')
    expect(await screen.findByRole('heading', { name: 'Sol del Norte' })).toBeTruthy()
    expect(screen.getByText('Verificada')).toBeTruthy()
    expect(screen.getByText(`${window.location.host}/sol-del-norte`)).toBeTruthy()
    expect(screen.getAllByTestId('listing-card')).toHaveLength(2)
    expect((await screen.findByTestId('map')).dataset.count).toBe('2')
    expect(screen.queryByRole('radio', { name: /Equipo/ })).toBeNull()
    expect(document.querySelector('img[src*="inm-covers"]')).toBeNull()
    expect(svc.getProfiles).not.toHaveBeenCalled()
    expect(screen.getByRole('link', { name: /WhatsApp/ }).getAttribute('href')).toMatch(/^https:\/\/wa\.me\/51987654321\?text=/)
  })

  it('Venta / Alquiler narrow the list and the map', async () => {
    renderAt('/sol-del-norte')
    fireEvent.click(await screen.findByRole('button', { name: 'Alquiler · 1' }))
    expect(screen.getAllByTestId('listing-card')).toHaveLength(1)
    expect((await screen.findByTestId('map')).dataset.count).toBe('1')
  })

  it('a listing opened from the page carries where it came from («Volver a Sol del Norte»)', async () => {
    renderAt('/sol-del-norte')
    const tile = (await screen.findAllByTestId('listing-card'))[0]!
    fireEvent.click(within(tile).getByTestId('card-title').closest('a')!)
    const where = await screen.findByTestId('where')
    expect(where.dataset.path).toBe('/property/l1')
    expect(JSON.parse(where.dataset.state!)).toEqual({ fromCompany: { inmId: 'inmA', name: 'Sol del Norte', path: '/sol-del-norte' } })
    // The map's pins and card open listings with the same state.
  })

  it('the map opens listings with the same state', async () => {
    renderAt('/sol-del-norte')
    expect(JSON.parse((await screen.findByTestId('map')).dataset.state!)).toEqual({ fromCompany: { inmId: 'inmA', name: 'Sol del Norte', path: '/sol-del-norte' } })
  })

  it('Sobre la inmobiliaria: about, districts, what it works in, the year, the RUC verdict, Reportar', async () => {
    renderAt('/sol-del-norte?ver=sobre')
    expect(await screen.findByRole('heading', { name: 'Sobre Sol del Norte' })).toBeTruthy()
    expect(screen.getByText('Desde 2014 ayudamos a familias de Piura.')).toBeTruthy()
    expect(screen.getByText('Venta y alquiler')).toBeTruthy()
    expect(screen.getByText('2026')).toBeTruthy()
    expect(screen.getByText('RUC verificado con SUNAT por Oqupa.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Reportar esta página' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Información falsa' }))
    await waitFor(() => expect(svc.reportPage).toHaveBeenCalledWith({ pageKind: 'inmobiliaria', pageId: 'inmA', reason: 'Información falsa' }))
  })

  it('an unverified RUC never says verified', async () => {
    svc.getCompany.mockResolvedValue({ ...COMPANY, rucVerified: false })
    renderAt('/sol-del-norte?ver=sobre')
    expect(await screen.findByText('Oqupa aún no verificó el RUC de esta empresa.')).toBeTruthy()
    expect(screen.queryByText('Verificada')).toBeNull()
  })

  it('the share window has the short link and the QR of this site', async () => {
    renderAt('/sol-del-norte')
    fireEvent.click(await screen.findByRole('button', { name: /Compartir el enlace/ }))
    const qr = await screen.findByRole('img', { name: /Código QR de la página/ })
    expect(qr.getAttribute('data-qr-text')).toBe(`${window.location.origin}/i/abc2def?qr=1`)
    expect(screen.queryByText('Abrir modo vitrina')).toBeNull()
  })
})

describe('the Negocio extras', () => {
  beforeEach(() => { svc.getFeed.mockResolvedValue({ ...FEED, extras: true }) })

  it('cover, Su equipo with each asesor’s listings and Ver perfil, and Modo vitrina in Compartir', async () => {
    renderAt('/sol-del-norte')
    fireEvent.click(await screen.findByRole('radio', { name: 'Equipo · 2' }))
    expect(document.querySelector('img[src*="inm-covers"]')).not.toBeNull()
    const team = screen.getByRole('list', { name: 'Su equipo' })
    expect(within(team).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      expect.stringContaining('Lucía Paredes14 propiedades'), expect.stringContaining('Diego Ramírez9 propiedades'),
    ])
    expect(within(team).getAllByRole('link', { name: 'Ver perfil' })[0]!.getAttribute('href')).toBe('/a/lucia')
  })

  it('an asesor whose profile names another inmobiliaria is not on its team', async () => {
    svc.getProfiles.mockResolvedValue(new Map([['lucia', PROFILE('lucia', 14)], ['diego', { ...PROFILE('diego', 9), inmId: 'inmB' }]]))
    renderAt('/sol-del-norte')
    expect(await screen.findByRole('radio', { name: 'Equipo · 1' })).toBeTruthy()
  })
})

describe('addresses', () => {
  it('an asesor’s address goes to his profile', async () => {
    svc.resolveSlug.mockResolvedValue({ kind: 'asesor', targetId: 'lucia', current: true })
    renderAt('/lucia-paredes')
    expect((await screen.findByTestId('where')).dataset.path).toBe('/a/lucia-paredes')
  })
  it('an old address and the id form go to the current address', async () => {
    renderAt('/inmobiliaria/inmA')
    expect(await screen.findByRole('heading', { name: 'Sol del Norte' })).toBeTruthy()
    expect(svc.getCompany).toHaveBeenCalledWith('inmA')
  })
  it('an old address (the page was renamed) moves to the current one before showing anything', async () => {
    svc.getCompany.mockResolvedValue({ ...COMPANY, slug: 'sol-del-norte-piura' })
    renderAt('/sol-del-norte')
    expect(await screen.findByRole('heading', { name: 'Sol del Norte' })).toBeTruthy()
    expect(svc.resolveSlug.mock.calls.map((c) => c[0])).toEqual(['sol-del-norte', 'sol-del-norte-piura'])
    expect(svc.getCompanyListings).toHaveBeenCalledTimes(1)
  })
  it.each([
    ['unknown', null],
    ['retired', { kind: 'asesor', targetId: null, current: false }],
  ])('%s address → Página no encontrada', async (_n, rec) => {
    svc.resolveSlug.mockResolvedValue(rec)
    renderAt('/nadie-aqui')
    expect(await screen.findByText('Página no encontrada')).toBeTruthy()
  })
  it('a closed or review agency (no public document) → Página no encontrada', async () => {
    svc.getCompany.mockResolvedValue(null)
    renderAt('/sol-del-norte')
    expect(await screen.findByText('Página no encontrada')).toBeTruthy()
  })
  it('switch off → Página no encontrada, nothing read', async () => {
    sw.companyPages = false
    renderAt('/sol-del-norte')
    expect(await screen.findByText('Página no encontrada')).toBeTruthy()
    expect(svc.resolveSlug).not.toHaveBeenCalled()
  })
})

// NEG-22: each opening of the page is one visit for «Tu página y QR»; one from the printed QR says so.
describe('visits (NEG-22)', () => {
  it('an opening from the printed QR counts as a QR visit, once', async () => {
    renderAt('/sol-del-norte?utm_source=share&utm_medium=qr&utm_content=pagina_qr')
    await screen.findByRole('heading', { name: 'Sol del Norte' })
    await waitFor(() => expect(visits.recordPageVisit).toHaveBeenCalledWith('inmA', true))
    expect(visits.recordPageVisit).toHaveBeenCalledTimes(1)
  })
  it('any other opening counts on the page only', async () => {
    renderAt('/sol-del-norte')
    await screen.findByRole('heading', { name: 'Sol del Norte' })
    await waitFor(() => expect(visits.recordPageVisit).toHaveBeenCalledWith('inmA', false))
  })
})
