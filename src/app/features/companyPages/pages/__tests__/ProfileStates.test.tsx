// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom'

/**
 * PRO-11 — the new states of the inmobiliaria page and the asesor profile
 * (concept w-store-empty, w-agent-empty, w-gone-agency, w-gone-agent,
 * w-agent-own). Behind `webProfileStates`; off, the pages are as DISC-25 built them.
 */

const svc = vi.hoisted(() => ({
  resolveSlug: vi.fn(), getCompany: vi.fn(), getFeed: vi.fn(), getCompanyListings: vi.fn(), getProfiles: vi.fn(),
  getProfile: vi.fn(), getListingsByIds: vi.fn(), getMyRatingCount: vi.fn(), reportPage: vi.fn(),
}))
const sw = vi.hoisted(() => ({ companyPages: true, asesorProfiles: true, webProfileStates: true } as Record<string, boolean>))
const who = vi.hoisted(() => ({ uid: null as string | null }))

vi.mock('../../services/publicPagesService', () => ({ publicPagesService: svc, PAGE_REPORT_REASONS: ['Otro'] }))
vi.mock('@/lib/capabilitySwitches', () => ({
  useCapabilitySwitchState: (n: string) => sw[n] === true,
  useCapabilitySwitch: (n: string) => sw[n] === true,
}))
vi.mock('@/stores/authStore', () => ({
  useAuthStore: (sel: (s: unknown) => unknown) => sel({ firebaseUser: who.uid ? { uid: who.uid } : null, user: null }),
}))
vi.mock('@/hooks/useDocumentMeta', () => ({ useDocumentMeta: () => {} }))
vi.mock('@/app/features/tuPagina/services/tuPaginaService', () => ({ recordPageVisit: vi.fn() }))
vi.mock('@/hooks/useListingCounts', () => ({ useCountShownWhenVisible: () => () => {} }))
vi.mock('@/components/lists/SaveButton', () => ({ default: () => <button type="button">Guardar</button> }))
vi.mock('@/components/explore/ExploreMap', () => ({ default: () => <div data-testid="map" /> }))

import { CompanyBySlugPage, CompanyByIdPage } from '../CompanyPage'
import AsesorProfilePage from '../AsesorProfilePage'

const COMPANY = {
  id: 'inmA', name: 'Norte Hogar', slug: 'norte-hogar', about: '', logoKey: null, coverKey: null, districts: ['PE200101'],
  whatsapp: '51987654321', rucVerified: true, sinceYear: 2026,
}
const FEED = { public: true, slug: 'norte-hogar', shortCode: 'abc2def', listingIds: [], listingCount: 0, vitrinaIds: [], extras: false }
const PROFILE = {
  uid: 'miguel', name: 'Miguel Castro', photoKey: null, slug: 'miguel-castro', districts: ['PE200104'], inmId: null,
  inmName: null, inmSlug: null, listingIds: ['l1'], listingCount: 1, mvcsNumber: null as string | null,
}
const item = (id: string) => ({
  listing: { id, ownerId: 'miguel', operationType: 'venta', status: 'active', price: { amount: 185000, currency: 'USD' }, showExactLocation: true, isBoosted: false, boostScore: 0 },
  property: { propertyType: 'casa', specs: { bedroomCount: 4 }, location: { distrito: 'Castilla' }, media: { photoKeys: [] } },
})

function Where() {
  const l = useLocation()
  return <div data-testid="where" data-path={l.pathname + l.search} />
}
const renderAt = (path: string) => render(
  <MemoryRouter initialEntries={[path]}>
    <Routes>
      <Route path="/a/:slug" element={<AsesorProfilePage />} />
      <Route path="/inmobiliaria/:inmId" element={<CompanyByIdPage />} />
      <Route path="/:slug" element={<CompanyBySlugPage />} />
      <Route path="/app/profile" element={<Where />} />
    </Routes>
  </MemoryRouter>,
)

beforeEach(() => {
  vi.clearAllMocks()
  sw.companyPages = true
  sw.asesorProfiles = true
  sw.webProfileStates = true
  who.uid = null
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) { this.setAttribute('open', '') }
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) { this.removeAttribute('open') }
  window.matchMedia = ((q: string) => ({ matches: q.includes('min-width'), media: q, addEventListener() {}, removeEventListener() {} })) as never
  svc.resolveSlug.mockResolvedValue({ kind: 'inmobiliaria', targetId: 'inmA', current: true })
  svc.getCompany.mockResolvedValue(COMPANY)
  svc.getFeed.mockResolvedValue(FEED)
  svc.getCompanyListings.mockResolvedValue([])
  svc.getProfiles.mockResolvedValue(new Map())
  svc.getProfile.mockResolvedValue(PROFILE)
  svc.getListingsByIds.mockResolvedValue([item('l1')])
  svc.getMyRatingCount.mockResolvedValue(3)
})

describe('an inmobiliaria with no listings yet (w-store-empty)', () => {
  it('«Aún no publica propiedades», no map, no 0 counts', async () => {
    renderAt('/norte-hogar')
    expect(await screen.findByText('Aún no publica propiedades')).toBeTruthy()
    expect(screen.queryByTestId('map')).toBeNull()
    expect(screen.getByRole('radio', { name: 'Propiedades' })).toBeTruthy()
    const text = document.body.textContent ?? ''
    expect(text).not.toMatch(/\b0 propiedades/)
    expect(text).not.toMatch(/aún no tiene propiedades publicadas/)
  })

  it('switch off: as built', async () => {
    sw.webProfileStates = false
    renderAt('/norte-hogar')
    expect(await screen.findByText('Norte Hogar aún no tiene propiedades publicadas.')).toBeTruthy()
    expect(screen.queryByText('Aún no publica propiedades')).toBeNull()
  })
})

describe('a link to an inmobiliaria that closed (w-gone-agency)', () => {
  it('its address still names it but its page is not public → «Esta inmobiliaria ya no está en Oqupa», VER INMOBILIARIAS', async () => {
    svc.getCompany.mockResolvedValue(null)
    renderAt('/norte-hogar')
    expect(await screen.findByRole('heading', { name: 'Esta inmobiliaria ya no está en Oqupa' })).toBeTruthy()
    expect(screen.getByText('Hay otras en el directorio de Piura.')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Ver inmobiliarias' }).getAttribute('href')).toBe('/inmobiliarias')
    // Nothing of the closed page is shown.
    expect(document.body.textContent).not.toMatch(/Norte Hogar/)
  })

  it('an unknown address stays Página no encontrada', async () => {
    svc.resolveSlug.mockResolvedValue(null)
    renderAt('/nadie-aqui')
    expect(await screen.findByText('Página no encontrada')).toBeTruthy()
  })

  it('the id form cannot tell closed from unknown: Página no encontrada', async () => {
    svc.getCompany.mockResolvedValue(null)
    renderAt('/inmobiliaria/inmA')
    expect(await screen.findByText('Página no encontrada')).toBeTruthy()
  })

  it('a page that is public but lost its feed is not called closed', async () => {
    svc.getFeed.mockResolvedValue(null)
    renderAt('/norte-hogar')
    expect(await screen.findByText('Página no encontrada')).toBeTruthy()
  })

  it('switch off: Página no encontrada, as built', async () => {
    sw.webProfileStates = false
    svc.getCompany.mockResolvedValue(null)
    renderAt('/norte-hogar')
    expect(await screen.findByText('Página no encontrada')).toBeTruthy()
  })
})

describe('a link to an asesor who left (w-gone-agent)', () => {
  it('his approval was withdrawn (no profile, address kept) → «Este asesor ya no está en Oqupa», VER ASESORES', async () => {
    svc.resolveSlug.mockResolvedValue({ kind: 'asesor', targetId: 'miguel', current: true })
    svc.getProfile.mockResolvedValue(null)
    renderAt('/a/miguel-castro')
    expect(await screen.findByRole('heading', { name: 'Este asesor ya no está en Oqupa' })).toBeTruthy()
    expect(screen.getByText('Hay otros en el directorio de Piura.')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Ver asesores' }).getAttribute('href')).toBe('/inmobiliarias?ver=asesores')
  })

  it.each([['/a/miguel-castro'], ['/miguel-castro']])('a retired address (account deleted, made from his name) at %s stays Página no encontrada', async (path) => {
    svc.resolveSlug.mockResolvedValue({ kind: 'asesor', targetId: null, current: false, retired: true })
    renderAt(path)
    expect(await screen.findByText('Página no encontrada')).toBeTruthy()
    expect(screen.queryByText(/ya no está en Oqupa/)).toBeNull()
  })

  it('an unknown address stays Página no encontrada', async () => {
    svc.resolveSlug.mockResolvedValue(null)
    renderAt('/a/nadie')
    expect(await screen.findByText('Página no encontrada')).toBeTruthy()
  })

  it('switch off: Página no encontrada, as built', async () => {
    sw.webProfileStates = false
    svc.resolveSlug.mockResolvedValue({ kind: 'asesor', targetId: 'miguel', current: true })
    svc.getProfile.mockResolvedValue(null)
    renderAt('/a/miguel-castro')
    expect(await screen.findByText('Página no encontrada')).toBeTruthy()
  })
})

describe('an asesor with no listings yet (w-agent-empty)', () => {
  beforeEach(() => { svc.resolveSlug.mockResolvedValue({ kind: 'asesor', targetId: 'miguel', current: true }) })

  it('«Propiedades» and «Aún no publica propiedades»; no «0 propiedades», no stars', async () => {
    svc.getProfile.mockResolvedValue({ ...PROFILE, listingIds: [], listingCount: 0 })
    svc.getListingsByIds.mockResolvedValue([])
    renderAt('/a/miguel-castro')
    expect(await screen.findByText('Aún no publica propiedades')).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Propiedades' })).toBeTruthy()
    const text = document.body.textContent ?? ''
    expect(text).not.toMatch(/0 propiedades|no tiene propiedades publicadas ahora|★|calificaci/)
  })

  it('switch off: as built', async () => {
    sw.webProfileStates = false
    svc.getProfile.mockResolvedValue({ ...PROFILE, listingIds: [], listingCount: 0 })
    svc.getListingsByIds.mockResolvedValue([])
    renderAt('/a/miguel-castro')
    expect(await screen.findByText('Miguel Castro no tiene propiedades publicadas ahora.')).toBeTruthy()
  })
})

describe('an asesor sees his own profile (w-agent-own)', () => {
  beforeEach(() => { svc.resolveSlug.mockResolvedValue({ kind: 'asesor', targetId: 'miguel', current: true }) })

  it('«Así ven tu perfil», Editar mi perfil, and «3 de 5 personas» — only for him', async () => {
    who.uid = 'miguel'
    renderAt('/a/miguel-castro')
    expect(await screen.findByText('Así ven tu perfil')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Editar mi perfil' }).getAttribute('href')).toBe('/app/profile')
    expect(await screen.findByText('3 de 5 personas')).toBeTruthy()
    expect(screen.getByText('Tus estrellas aparecen en tu perfil cuando 5 personas te califiquen. Solo tú ves esto.')).toBeTruthy()
    expect(screen.getByText('Se actualiza cada lunes.')).toBeTruthy()
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('3')
    expect(svc.getMyRatingCount).toHaveBeenCalledWith('miguel')
    // He does not report his own page.
    expect(screen.queryByRole('button', { name: 'Reportar esta página' })).toBeNull()
  })

  it('no ratings yet: 0 de 5 personas', async () => {
    who.uid = 'miguel'
    svc.getMyRatingCount.mockResolvedValue(0)
    renderAt('/a/miguel-castro')
    expect(await screen.findByText('0 de 5 personas')).toBeTruthy()
  })

  it.each([
    ['ratings not readable (switched off)', null],
    ['5 or more: the public stars take over (RATE-03)', 5],
  ])('%s → no count card, the banner stays', async (_n, n) => {
    who.uid = 'miguel'
    svc.getMyRatingCount.mockResolvedValue(n)
    renderAt('/a/miguel-castro')
    expect(await screen.findByText('Así ven tu perfil')).toBeTruthy()
    await vi.waitFor(() => expect(svc.getMyRatingCount).toHaveBeenCalled())
    expect(screen.queryByText(/de 5 personas/)).toBeNull()
  })

  it('anyone else sees the public profile and never reads his count', async () => {
    who.uid = 'otra'
    renderAt('/a/miguel-castro')
    expect(await screen.findByRole('heading', { name: 'Miguel Castro' })).toBeTruthy()
    expect(screen.queryByText('Así ven tu perfil')).toBeNull()
    expect(screen.getByRole('button', { name: 'Reportar esta página' })).toBeTruthy()
    expect(svc.getMyRatingCount).not.toHaveBeenCalled()
  })

  it('a guest sees the public profile', async () => {
    renderAt('/a/miguel-castro')
    expect(await screen.findByRole('heading', { name: 'Miguel Castro' })).toBeTruthy()
    expect(screen.queryByText('Así ven tu perfil')).toBeNull()
    expect(svc.getMyRatingCount).not.toHaveBeenCalled()
  })

  it('switch off: he sees the public profile, nothing read', async () => {
    sw.webProfileStates = false
    who.uid = 'miguel'
    renderAt('/a/miguel-castro')
    expect(await screen.findByRole('heading', { name: 'Miguel Castro' })).toBeTruthy()
    expect(screen.queryByText('Así ven tu perfil')).toBeNull()
    expect(svc.getMyRatingCount).not.toHaveBeenCalled()
  })
})
