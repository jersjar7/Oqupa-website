// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom'

/** DISC-25 — the asesor's public profile (concept w-agent, B11). No stars until RATE-02/03 (ADR-084). */

const svc = vi.hoisted(() => ({ resolveSlug: vi.fn(), getProfile: vi.fn(), getListingsByIds: vi.fn(), reportPage: vi.fn() }))
const sw = vi.hoisted(() => ({ asesorProfiles: true as boolean, companyPages: true as boolean }))
const fol = vi.hoisted(() => ({ uid: 'carla' as string | null, set: vi.fn(), read: vi.fn(), openEntrar: vi.fn() }))
vi.mock('@/app/features/directory/directoryService', () => ({ setFollow: (...a: unknown[]) => fol.set(...a), readFollowing: (...a: unknown[]) => fol.read(...a) }))
vi.mock('@/app/features/entrar/entrarStore', () => ({ useEntrarStore: (sel: (s: unknown) => unknown) => sel({ openEntrar: fol.openEntrar }) }))
vi.mock('../../services/publicPagesService', () => ({ publicPagesService: svc, PAGE_REPORT_REASONS: ['Otro'] }))
vi.mock('@/lib/capabilitySwitches', () => ({
  useCapabilitySwitchState: (n: string) => (n === 'asesorProfiles' ? sw.asesorProfiles : n === 'companyPages' ? sw.companyPages : false),
  useCapabilitySwitch: () => false,
}))
vi.mock('@/hooks/useDocumentMeta', () => ({ useDocumentMeta: () => {} }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: (sel: (s: unknown) => unknown) => sel({ firebaseUser: fol.uid ? { uid: fol.uid } : null, user: null }) }))
vi.mock('@/hooks/useListingCounts', () => ({ useCountShownWhenVisible: () => () => {} }))
vi.mock('@/components/lists/SaveButton', () => ({ default: () => <button type="button">Guardar</button> }))

import AsesorProfilePage from '../AsesorProfilePage'

const PROFILE = {
  uid: 'lucia', name: 'Lucía Paredes', photoKey: null, slug: 'lucia-paredes', districts: ['PE200101', 'PE200104'], inmId: 'inmA',
  inmName: 'Sol del Norte', inmSlug: 'sol-del-norte', listingIds: ['l1', 'l2'], listingCount: 2, mvcsNumber: null as string | null,
}
const item = (id: string) => ({
  listing: { id, ownerId: 'ada', inmId: 'inmA', operationType: 'venta', status: 'active', price: { amount: 185000, currency: 'USD' }, showExactLocation: true, isBoosted: false, boostScore: 0 },
  property: { propertyType: 'casa', specs: { bedroomCount: 4 }, location: { distrito: 'Castilla' }, media: { photoKeys: [] } },
})

function Where() {
  return <div data-testid="where" data-path={useLocation().pathname} />
}
const renderAt = (path: string) => render(
  <MemoryRouter initialEntries={[path]}>
    <Routes>
      <Route path="/a/:slug" element={<AsesorProfilePage />} />
      <Route path="/:slug" element={<Where />} />
    </Routes>
  </MemoryRouter>,
)

beforeEach(() => {
  vi.clearAllMocks()
  fol.uid = 'carla'; fol.read.mockResolvedValue(new Set()); fol.set.mockResolvedValue({ ok: true })
  sw.asesorProfiles = true
  sw.companyPages = true
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) { this.setAttribute('open', '') }
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) { this.removeAttribute('open') }
  svc.resolveSlug.mockResolvedValue({ kind: 'asesor', targetId: 'lucia', current: true })
  svc.getProfile.mockResolvedValue(PROFILE)
  svc.getListingsByIds.mockResolvedValue([item('l1'), item('l2')])
})

describe('AsesorProfilePage', () => {
  it('name, his inmobiliaria (a link to its page), where he works, his listings; no stars, no phone', async () => {
    renderAt('/a/lucia-paredes')
    expect(await screen.findByRole('heading', { name: 'Lucía Paredes' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Sol del Norte' }).getAttribute('href')).toBe('/sol-del-norte')
    expect(screen.getByText('Trabaja en Piura y Castilla')).toBeTruthy()
    expect(await screen.findAllByTestId('listing-tile')).toHaveLength(2)
    expect(screen.getByRole('heading', { name: 'Sus propiedades · 2' })).toBeTruthy()
    const text = document.body.textContent ?? ''
    expect(text).not.toMatch(/calificaci|★|estrellas/i)
    expect(text).not.toMatch(/Registro MVCS/)
    expect(screen.queryByRole('link', { name: /WhatsApp/ })).toBeNull()
  })

  it('the MVCS number only once confirmed', async () => {
    svc.getProfile.mockResolvedValue({ ...PROFILE, mvcsNumber: '04821' })
    renderAt('/a/lucia-paredes')
    expect(await screen.findByText(/Registro MVCS N\.º 04821/)).toBeTruthy()
  })

  it('an independent asesor', async () => {
    svc.getProfile.mockResolvedValue({ ...PROFILE, inmId: null, inmName: null, inmSlug: null })
    renderAt('/a/lucia-paredes')
    expect(await screen.findByText('Asesor independiente')).toBeTruthy()
  })

  it('with company pages off, his inmobiliaria is plain text', async () => {
    sw.companyPages = false
    renderAt('/a/lucia-paredes')
    expect(await screen.findByText('Sol del Norte')).toBeTruthy()
    expect(screen.queryByRole('link', { name: 'Sol del Norte' })).toBeNull()
  })

  it('more than six listings: the first six, then VER LAS N PROPIEDADES', async () => {
    svc.getListingsByIds.mockResolvedValue(Array.from({ length: 8 }, (_, i) => item(`l${i}`)))
    renderAt('/a/lucia-paredes')
    expect(await screen.findAllByTestId('listing-tile')).toHaveLength(6)
    fireEvent.click(screen.getByRole('button', { name: 'Ver las 8 propiedades' }))
    expect(screen.getAllByTestId('listing-tile')).toHaveLength(8)
  })

  it('Reportar esta página reports the profile', async () => {
    renderAt('/a/lucia-paredes')
    fireEvent.click(await screen.findByRole('button', { name: 'Reportar esta página' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Otro' }))
    await vi.waitFor(() => expect(svc.reportPage).toHaveBeenCalledWith({ pageKind: 'asesor', pageId: 'lucia', reason: 'Otro' }))
  })

  it('an inmobiliaria’s address under /a/ goes to its page', async () => {
    svc.resolveSlug.mockResolvedValue({ kind: 'inmobiliaria', targetId: 'inmA', current: true })
    renderAt('/a/sol-del-norte')
    expect((await screen.findByTestId('where')).dataset.path).toBe('/sol-del-norte')
    expect(svc.getProfile).not.toHaveBeenCalled()
  })

  it.each([
    ['a retired address', { kind: 'asesor', targetId: null, current: false }, PROFILE],
    ['no profile (a review person, or approval withdrawn)', { kind: 'asesor', targetId: 'lucia', current: true }, null],
    ['an unknown address', null, PROFILE],
  ])('%s → Página no encontrada', async (_n, rec, profile) => {
    svc.resolveSlug.mockResolvedValue(rec)
    svc.getProfile.mockResolvedValue(profile)
    renderAt('/a/lucia-paredes')
    expect(await screen.findByText('Página no encontrada')).toBeTruthy()
  })

  it('switch off → Página no encontrada, nothing read', async () => {
    sw.asesorProfiles = false
    renderAt('/a/lucia-paredes')
    expect(await screen.findByText('Página no encontrada')).toBeTruthy()
    expect(svc.resolveSlug).not.toHaveBeenCalled()
  })
})

// PE-06 (ADR-096): an asesor who works in Arequipa — his districts are
// official codes outside Piura's list; the page names them.
describe('AsesorProfilePage — districts of any departamento (PE-06)', () => {
  it('Cayma and Yanahuara are named', async () => {
    const { readFileSync } = await import('node:fs')
    const { resolve } = await import('node:path')
    const { PeruPlaces } = await import('@/lib/map/peruPlaces')
    const nd = await import('@/lib/map/nationalDistricts')
    nd._setNationalDistrictsForTests(new nd.NationalDistrictChoice(PeruPlaces.fromJson(
      JSON.parse(readFileSync(resolve(__dirname, '../../../../../../public/boundaries/lugares.json'), 'utf8')))))
    try {
      svc.getProfile.mockResolvedValue({ ...PROFILE, districts: ['PE040103', 'PE040126'] })
      renderAt('/a/lucia-paredes')
      expect(await screen.findByText('Trabaja en Cayma y Yanahuara')).toBeTruthy()
    } finally {
      nd._setNationalDistrictsForTests(null)
    }
  })
})
