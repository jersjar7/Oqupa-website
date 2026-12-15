// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, act } from '@testing-library/react'
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom'

/** DISC-25 — Modo vitrina (concept w-vitrina, B15): the office TV, unattended for hours. */

const svc = vi.hoisted(() => ({ resolveSlug: vi.fn(), getCompany: vi.fn(), getFeed: vi.fn(), getCompanyListings: vi.fn(), getProfiles: vi.fn() }))
vi.mock('../../services/publicPagesService', () => ({ publicPagesService: svc }))
vi.mock('@/lib/capabilitySwitches', () => ({ useCapabilitySwitchState: (n: string) => n === 'companyPages', useCapabilitySwitch: () => false }))
vi.mock('@/components/explore/ExploreMap', () => ({
  default: (p: { items: unknown[]; selectedId: string | null }) => <div data-testid="map" data-count={p.items.length} data-selected={p.selectedId ?? ''} />,
}))
vi.mock('qrcode', () => ({ toString: (t: string) => Promise.resolve(`<svg data-t="${t}"></svg>`) }))

import VitrinaPage, { VITRINA_REFRESH_MS, VITRINA_SLIDE_MS } from '../VitrinaPage'

const COMPANY = { id: 'inmA', name: 'Sol del Norte', slug: 'sol-del-norte', about: '', logoKey: null, coverKey: null, districts: [], whatsapp: null, rucVerified: true, sinceYear: 2026,
  vitrina: { on: true, show: 'todas', seconds: 12 } }
const FEED = { public: true, slug: 'sol-del-norte', shortCode: 'abc2def', listingIds: ['l1', 'l2', 'l3'], listingCount: 3, vitrinaIds: ['l1', 'l3'], extras: true }
const item = (id: string, distrito: string, op: 'venta' | 'alquiler' = 'venta') => ({
  listing: { id, ownerId: 'ada', inmId: 'inmA', operationType: op, status: 'active', price: { amount: 320000, currency: 'USD' }, showExactLocation: true, isBoosted: false, boostScore: 0 },
  property: { propertyType: 'casa', specs: { bedroomCount: 5 }, location: { distrito, latitude: -5.2, longitude: -80.6 }, media: { photoKeys: [`property-photos/${id}/1.webp`] } },
})

function Where() {
  return <div data-testid="where" data-path={useLocation().pathname} />
}
const renderAt = () => render(
  <MemoryRouter initialEntries={['/inmobiliaria/inmA/vitrina']}>
    <Routes>
      <Route path="/inmobiliaria/:inmId/vitrina" element={<VitrinaPage />} />
      <Route path="/:slug" element={<Where />} />
    </Routes>
  </MemoryRouter>,
)
const qrText = () => screen.getByRole('img', { name: 'Código QR de esta propiedad' }).getAttribute('data-qr-text')

beforeEach(() => {
  vi.clearAllMocks()
  vi.useFakeTimers({ shouldAdvanceTime: true })
  svc.getCompany.mockResolvedValue(COMPANY)
  svc.getFeed.mockResolvedValue(FEED)
  svc.getCompanyListings.mockResolvedValue([item('l1', 'El Chipe'), item('l2', 'Castilla'), item('l3', 'Los Ejidos')])
})
afterEach(() => { vi.useRealTimers() })

describe('VitrinaPage', () => {
  it('goes through the vitrina listings one by one, each with a QR to this site’s listing page', async () => {
    renderAt()
    expect(await screen.findByText('Casa en El Chipe')).toBeTruthy()
    expect(qrText()).toBe(`${window.location.origin}/property/l1?utm_source=share&utm_medium=qr&utm_content=vitrina`)
    expect((await screen.findByTestId('map')).dataset.selected).toBe('l1')
    await act(async () => { vi.advanceTimersByTime(VITRINA_SLIDE_MS) })
    expect(screen.getByText('Casa en Los Ejidos')).toBeTruthy()
    expect(qrText()).toContain('/property/l3?')
    // l2 has no photo in the feed's vitrina list: never shown.
    await act(async () => { vi.advanceTimersByTime(VITRINA_SLIDE_MS) })
    expect(screen.getByText('Casa en El Chipe')).toBeTruthy()
  })

  it('keeps going for an hour, re-reading the feed every 10 minutes; a failed read keeps the screen', async () => {
    renderAt()
    await screen.findByText('Casa en El Chipe')
    svc.getFeed.mockRejectedValueOnce(new Error('offline'))
    for (let m = 0; m < 60; m += 1) {
      await act(async () => { vi.advanceTimersByTime(60_000) })
    }
    expect(svc.getFeed.mock.calls.length).toBe(1 + Math.floor(60 * 60_000 / VITRINA_REFRESH_MS))
    expect(screen.getByTestId('vitrina')).toBeTruthy()
    expect(qrText()).toMatch(/\/property\/l[13]\?/)
  })

  it('a listing that left the page leaves the vitrina at the next read', async () => {
    renderAt()
    await screen.findByText('Casa en El Chipe')
    svc.getFeed.mockResolvedValue({ ...FEED, listingIds: ['l3'], listingCount: 1, vitrinaIds: ['l3'] })
    svc.getCompanyListings.mockResolvedValue([item('l3', 'Los Ejidos')])
    await act(async () => { vi.advanceTimersByTime(VITRINA_REFRESH_MS) })
    await act(async () => { vi.advanceTimersByTime(VITRINA_SLIDE_MS) })
    expect(screen.getByText('Casa en Los Ejidos')).toBeTruthy()
    expect(screen.queryByText('Casa en El Chipe')).toBeNull()
  })

  it('without the Negocio extras the address shows the page instead', async () => {
    svc.getFeed.mockResolvedValue({ ...FEED, extras: false })
    renderAt()
    expect((await screen.findByTestId('where')).dataset.path).toBe('/sol-del-norte')
  })

  it('a page that is not public → Página no encontrada', async () => {
    svc.getCompany.mockResolvedValue(null)
    renderAt()
    expect(await screen.findByText('Página no encontrada')).toBeTruthy()
  })

  // NEG-22: the settings in «Tu página y QR».
  it('switched off in Tu página y QR: the address shows the page instead', async () => {
    svc.getCompany.mockResolvedValue({ ...COMPANY, vitrina: { on: false, show: 'todas', seconds: 12 } })
    renderAt()
    expect((await screen.findByTestId('where')).dataset.path).toBe('/sol-del-norte')
  })
  it('«Mostrar: solo las de alquiler» keeps only those; «Cambiar cada 20 segundos» is the pace', async () => {
    svc.getCompany.mockResolvedValue({ ...COMPANY, vitrina: { on: true, show: 'alquiler', seconds: 20 } })
    svc.getCompanyListings.mockResolvedValue([item('l1', 'El Chipe'), item('l2', 'Castilla'), item('l3', 'Los Ejidos', 'alquiler')])
    renderAt()
    expect(await screen.findByText('Casa en Los Ejidos')).toBeTruthy()
    expect(screen.queryByText('Casa en El Chipe')).toBeNull()
    expect(screen.getByTestId('map').dataset.count).toBe('1')
  })
  it('the slide changes at the chosen pace, not before', async () => {
    svc.getCompany.mockResolvedValue({ ...COMPANY, vitrina: { on: true, show: 'todas', seconds: 20 } })
    renderAt()
    await screen.findByText('Casa en El Chipe')
    await act(async () => { vi.advanceTimersByTime(12_000) })
    expect(screen.getByText('Casa en El Chipe')).toBeTruthy()
    await act(async () => { vi.advanceTimersByTime(8_000) })
    expect(screen.getByText('Casa en Los Ejidos')).toBeTruthy()
  })
})
