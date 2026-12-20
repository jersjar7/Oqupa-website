// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'

/** RATE-03 — his stars and «Tu calificación» on the asesor's page (concept B11, B14); never on an agency's page. Behind `webRatings`. */

const svc = vi.hoisted(() => ({ resolveSlug: vi.fn(), getProfile: vi.fn(), getListingsByIds: vi.fn(), getCompany: vi.fn(), getFeed: vi.fn(), getCompanyListings: vi.fn(), getProfiles: vi.fn(), getMyRatingCount: vi.fn(), reportPage: vi.fn() }))
const rt = vi.hoisted(() => ({ mine: vi.fn(), invite: vi.fn(), remove: vi.fn() }))
const sw = vi.hoisted(() => ({ asesorProfiles: true, companyPages: true, phoneProfiles: false, webRatings: true, asesorRatings: true, commandGateway: true } as Record<string, boolean>))
const who = vi.hoisted(() => ({ uid: 'carla' as string | null }))
vi.mock('../../services/publicPagesService', () => ({ publicPagesService: svc, PAGE_REPORT_REASONS: ['Otro'] }))
vi.mock('@/app/features/ratings/ratingsService', () => ({ ratingsService: { mine: rt.mine, invite: rt.invite, remove: rt.remove, set: vi.fn(), answer: vi.fn() }, newRatingKey: () => 'k' }))
vi.mock('@/lib/capabilitySwitches', () => ({
  useCapabilitySwitchState: (n: string) => sw[n] === true,
  useCapabilitySwitch: (n: string) => sw[n] === true,
}))
vi.mock('@/hooks/useDocumentMeta', () => ({ useDocumentMeta: () => {} }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: (sel: (s: unknown) => unknown) => sel({ firebaseUser: who.uid ? { uid: who.uid } : null, user: null }) }))
vi.mock('@/hooks/useListingCounts', () => ({ useCountShownWhenVisible: () => () => {} }))
vi.mock('@/components/lists/SaveButton', () => ({ default: () => <button type="button">Guardar</button> }))
vi.mock('@/components/explore/ExploreMap', () => ({ default: () => <div /> }))
vi.mock('@/app/features/directory/directoryService', () => ({ setFollow: vi.fn(), readFollowing: vi.fn().mockResolvedValue(new Set()) }))
vi.mock('@/app/features/entrar/entrarStore', () => ({ useEntrarStore: (sel: (s: unknown) => unknown) => sel({ openEntrar: vi.fn() }) }))

import AsesorProfilePage from '../AsesorProfilePage'
import { CompanyBySlugPage } from '../CompanyPage'
import { parseProfile } from '../../lib/publicPages'
import { invite } from '@/app/features/ratings/__tests__/fixtures'

const RAW = { uid: 'lucia', reviewAccount: false, name: 'Lucía Paredes', slug: 'lucia-paredes', listingIds: [], listingCount: 0, rating: { avg: 4.8, count: 12 } }
const profile = (rating: unknown) => parseProfile('lucia', { ...RAW, rating })!
const width = (phone: boolean) => {
  window.matchMedia = ((q: string) => ({ matches: phone ? q.includes('max-width') : q.includes('min-width'), media: q, addEventListener() {}, removeEventListener() {} })) as never
}
const renderIt = () => render(
  <MemoryRouter initialEntries={['/a/lucia-paredes']}><Routes><Route path="/a/:slug" element={<AsesorProfilePage />} /></Routes></MemoryRouter>,
)

beforeEach(() => {
  vi.clearAllMocks()
  Object.assign(sw, { asesorProfiles: true, companyPages: true, phoneProfiles: false, webRatings: true, asesorRatings: true, commandGateway: true })
  who.uid = 'carla'
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) { this.open = true }
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) { this.open = false }
  width(false)
  svc.resolveSlug.mockResolvedValue({ kind: 'asesor', targetId: 'lucia', current: true })
  svc.getProfile.mockResolvedValue(profile({ avg: 4.8, count: 12 }))
  svc.getListingsByIds.mockResolvedValue([])
  rt.mine.mockResolvedValue(null)
  rt.invite.mockResolvedValue(null)
})
afterEach(cleanup)

describe('his stars (B11)', () => {
  it('from 5 people: «4.8 · 12 calificaciones» and «Se actualiza cada lunes», on a computer and on a phone', async () => {
    renderIt()
    const line = await screen.findByTestId('public-stars')
    expect(line.textContent).toContain('4.8 · 12 calificaciones')
    expect(line.textContent).toContain('Se actualiza cada lunes')
    cleanup()
    sw.phoneProfiles = true; width(true)
    renderIt()
    expect((await screen.findByTestId('public-stars')).textContent).toContain('4.8 · 12 calificaciones')
    expect(screen.getByTestId('asesor-profile-phone').contains(screen.getByTestId('public-stars'))).toBe(true)
  })

  it('under 5 people the server writes no stars, and a stray one is not shown', async () => {
    expect(profile({ avg: 5, count: 4 }).rating).toBeNull()
    svc.getProfile.mockResolvedValue(profile({ avg: 5, count: 4 }))
    renderIt()
    await screen.findByRole('heading', { name: 'Lucía Paredes' })
    expect(screen.queryByTestId('public-stars')).toBeNull()
    expect(document.body.textContent).not.toMatch(/calificaci/i)
  })

  it('switch off: nothing, whatever the profile holds', async () => {
    sw.webRatings = false
    renderIt()
    await screen.findByRole('heading', { name: 'Lucía Paredes' })
    expect(screen.queryByTestId('public-stars')).toBeNull()
    expect(rt.mine).not.toHaveBeenCalled()
    cleanup()
    sw.webRatings = true; sw.asesorRatings = false
    renderIt()
    await screen.findByRole('heading', { name: 'Lucía Paredes' })
    expect(screen.queryByTestId('public-stars')).toBeNull()
  })

  it('an agency page never shows stars', async () => {
    svc.resolveSlug.mockResolvedValue({ kind: 'inmobiliaria', targetId: 'inmA', current: true })
    svc.getCompany.mockResolvedValue({ id: 'inmA', name: 'Norte Hogar', slug: 'norte-hogar', about: '', logoKey: null, coverKey: null, districts: ['PE200101'], whatsapp: null, rucVerified: true, sinceYear: 2026 })
    svc.getFeed.mockResolvedValue({ public: true, slug: 'norte-hogar', shortCode: 'abc2def', listingIds: [], listingCount: 0, vitrinaIds: [], extras: false })
    svc.getCompanyListings.mockResolvedValue([])
    svc.getProfiles.mockResolvedValue(new Map())
    render(<MemoryRouter initialEntries={['/norte-hogar']}><Routes><Route path="/:slug" element={<CompanyBySlugPage />} /></Routes></MemoryRouter>)
    await screen.findByRole('heading', { name: 'Norte Hogar' })
    expect(screen.queryByTestId('public-stars')).toBeNull()
    expect(screen.queryByTestId('my-rating')).toBeNull()
    expect(document.body.textContent).not.toMatch(/★|calificaci/i)
  })
})

describe('«Tu calificación» (B14)', () => {
  it('only for the person who rated him: her stars, Borrar, «Solo tú la ves.»', async () => {
    rt.mine.mockResolvedValue({ stars: 4 })
    renderIt()
    const card = await screen.findByTestId('my-rating')
    expect(card.textContent).toContain('Tu calificación')
    expect(card.querySelector('[aria-label="4 de 5"]')).toBeTruthy()
    expect(card.textContent).toContain('Solo tú la ves. Podrás cambiarla después de otra visita o conversación con ella.')
    expect(screen.queryByRole('button', { name: 'Cambiar' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Borrar' })).toBeTruthy()
  })

  it('nothing for a visitor who did not rate, or one not signed in', async () => {
    renderIt()
    await screen.findByTestId('public-stars')
    await waitFor(() => expect(rt.mine).toHaveBeenCalled())
    expect(screen.queryByTestId('my-rating')).toBeNull()
    cleanup()
    who.uid = null; rt.mine.mockClear()
    renderIt()
    await screen.findByTestId('public-stars')
    expect(screen.queryByTestId('my-rating')).toBeNull()
    expect(rt.mine).not.toHaveBeenCalled()
  })

  it('«Cambiar» only while a fresh right to rate is open', async () => {
    rt.mine.mockResolvedValue({ stars: 4 })
    rt.invite.mockResolvedValue(invite({}))
    renderIt()
    expect(await screen.findByRole('button', { name: 'Cambiar' })).toBeTruthy()
    expect(screen.getByTestId('my-rating').textContent).toContain('Solo tú la ves.')
    expect(screen.getByTestId('my-rating').textContent).not.toContain('Podrás cambiarla')
  })

  it('Borrar asks, then deletes and the card goes', async () => {
    rt.mine.mockResolvedValue({ stars: 4 })
    rt.remove.mockResolvedValue({ ok: true })
    renderIt()
    fireEvent.click(await screen.findByRole('button', { name: 'Borrar' }))
    expect(await screen.findByText('¿Borrar tu calificación?')).toBeTruthy()
    expect(screen.getByText('Se borrará el lunes, cuando se actualizan sus números.')).toBeTruthy()
    fireEvent.click((() => { const b = screen.getAllByRole('button', { name: 'Borrar' }); return b[b.length - 1]! })())
    await waitFor(() => expect(rt.remove).toHaveBeenCalledWith('lucia', 'k'))
    await waitFor(() => expect(screen.queryByTestId('my-rating')).toBeNull())
  })

  it('the asesor himself never sees it on his own page', async () => {
    who.uid = 'lucia'
    rt.mine.mockResolvedValue({ stars: 4 })
    renderIt()
    await screen.findByTestId('public-stars')
    expect(screen.queryByTestId('my-rating')).toBeNull()
  })
})
