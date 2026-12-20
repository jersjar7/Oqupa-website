// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'

/** DISC-25 — the asesor's public profile (concept w-agent, B11). No stars until RATE-02/03 (ADR-084). */

const svc = vi.hoisted(() => ({ resolveSlug: vi.fn(), getProfile: vi.fn(), getListingsByIds: vi.fn(), reportPage: vi.fn() }))
const sw = vi.hoisted(() => ({ asesorProfiles: true as boolean, companyPages: true as boolean, phoneProfiles: true as boolean }))
const fol = vi.hoisted(() => ({ uid: 'carla' as string | null, set: vi.fn(), read: vi.fn(), openEntrar: vi.fn() }))
vi.mock('@/app/features/directory/directoryService', () => ({ setFollow: (...a: unknown[]) => fol.set(...a), readFollowing: (...a: unknown[]) => fol.read(...a) }))
vi.mock('@/app/features/entrar/entrarStore', () => ({ useEntrarStore: (sel: (s: unknown) => unknown) => sel({ openEntrar: fol.openEntrar }) }))
vi.mock('../../services/publicPagesService', () => ({ publicPagesService: svc, PAGE_REPORT_REASONS: ['Otro'] }))
vi.mock('@/lib/capabilitySwitches', () => ({
  useCapabilitySwitchState: (n: string) => (n === 'asesorProfiles' ? sw.asesorProfiles : n === 'companyPages' ? sw.companyPages : false),
  useCapabilitySwitch: (n: string) => n === 'phoneProfiles' && sw.phoneProfiles,
}))
vi.mock('@/hooks/useDocumentMeta', () => ({ useDocumentMeta: () => {} }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: (sel: (s: unknown) => unknown) => sel({ firebaseUser: fol.uid ? { uid: fol.uid } : null, user: null }) }))
vi.mock('@/hooks/useListingCounts', () => ({ useCountShownWhenVisible: () => () => {} }))
vi.mock('@/components/lists/SaveButton', () => ({ default: () => <button type="button">Guardar</button> }))

import AsesorProfilePage from '../AsesorProfilePage'

/** VAR-12 — the asesor's profile at phone width (concept m-w-agent): one centred column, listings as compact rows. */
const PROFILE = {
  uid: 'lucia', name: 'Lucía Paredes', photoKey: null, slug: 'lucia-paredes', districts: ['PE200101', 'PE200104'], inmId: 'inmA',
  inmName: 'Sol del Norte', inmSlug: 'sol-del-norte', listingIds: ['l1', 'l2'], listingCount: 2, mvcsNumber: '04821' as string | null,
}
const item = (id: string) => ({
  listing: { id, ownerId: 'ada', inmId: 'inmA', operationType: 'venta', status: 'active', price: { amount: 185000, currency: 'USD' }, showExactLocation: true, isBoosted: false, boostScore: 0 },
  property: { propertyType: 'casa', specs: { bedroomCount: 4 }, location: { distrito: 'Castilla' }, media: { photoKeys: [] } },
})
const width = (phone: boolean) => {
  window.matchMedia = ((q: string) => ({ matches: phone && q.includes('max-width'), media: q, addEventListener() {}, removeEventListener() {} })) as never
}
const renderIt = () => render(
  <MemoryRouter initialEntries={['/a/lucia-paredes']}><Routes><Route path="/a/:slug" element={<AsesorProfilePage />} /></Routes></MemoryRouter>,
)

beforeEach(() => {
  vi.clearAllMocks()
  fol.uid = 'carla'; fol.read.mockResolvedValue(new Set()); fol.set.mockResolvedValue({ ok: true })
  sw.asesorProfiles = true; sw.companyPages = true; sw.phoneProfiles = true
  width(true)
  svc.resolveSlug.mockResolvedValue({ kind: 'asesor', targetId: 'lucia', current: true })
  svc.getProfile.mockResolvedValue(PROFILE)
  svc.getListingsByIds.mockResolvedValue([item('l1'), item('l2')])
})

describe('asesor profile at phone width', () => {
  it('centres the person: name, agency, MVCS number, properties; no stars, no WhatsApp', async () => {
    renderIt()
    expect(await screen.findByRole('heading', { name: 'Lucía Paredes' })).toBeTruthy()
    const col = screen.getByTestId('asesor-profile-phone')
    expect(col.className).toMatch(/text-center/)
    expect(screen.getByRole('link', { name: 'Sol del Norte' }).getAttribute('href')).toBe('/sol-del-norte')
    expect(screen.getByText('Trabaja en Piura y Castilla')).toBeTruthy()
    expect(screen.getByText(/Registro MVCS N\.º 04821/)).toBeTruthy()
    const text = document.body.textContent ?? ''
    expect(text).not.toMatch(/calificaci|★|estrellas/i)
    expect(text).not.toMatch(/agente/i)
    expect(screen.queryByRole('link', { name: /WhatsApp/ })).toBeNull()
  })

  it('lists his properties as compact rows under «Sus propiedades» with the count apart', async () => {
    renderIt()
    await screen.findByRole('heading', { name: 'Lucía Paredes' })
    expect(await screen.findByRole('heading', { name: 'Sus propiedades' })).toBeTruthy()
    expect(screen.getByTestId('phone-listings-count').textContent).toBe('2')
    expect(screen.queryAllByTestId('listing-tile')).toHaveLength(0)
    expect(screen.getAllByRole('link', { name: /US\$ ?185,000/ })).toHaveLength(2)
  })

  it('switch off: the computer layout, even on a phone', async () => {
    sw.phoneProfiles = false
    renderIt()
    expect(await screen.findByRole('heading', { name: 'Sus propiedades · 2' })).toBeTruthy()
    expect(screen.queryByTestId('asesor-profile-phone')).toBeNull()
    expect(await screen.findAllByTestId('listing-tile')).toHaveLength(2)
  })

  it('a computer: unchanged', async () => {
    width(false)
    renderIt()
    expect(await screen.findByRole('heading', { name: 'Sus propiedades · 2' })).toBeTruthy()
    expect(screen.queryByTestId('asesor-profile-phone')).toBeNull()
  })
})

describe('Seguir on the asesor profile (phone)', () => {
  it('follows him by his uid and flips to Siguiendo', async () => {
    renderIt()
    fireEvent.click(await screen.findByRole('button', { name: 'Seguir a Lucía Paredes' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Siguiendo a Lucía Paredes' })).toBeTruthy())
    expect(fol.set).toHaveBeenCalledWith('carla', expect.objectContaining({ kind: 'asesor', id: 'lucia' }), true)
  })
  it('a visitor gets the sign-in window', async () => {
    fol.uid = null
    renderIt()
    fireEvent.click(await screen.findByRole('button', { name: 'Seguir a Lucía Paredes' }))
    expect(fol.openEntrar).toHaveBeenCalled()
    expect(fol.set).not.toHaveBeenCalled()
  })
  it('not on a computer', async () => {
    width(false)
    renderIt()
    await screen.findByRole('heading', { name: 'Sus propiedades · 2' })
    expect(screen.queryByRole('button', { name: /Seguir a/ })).toBeNull()
  })
})
