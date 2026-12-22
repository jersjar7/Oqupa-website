// @vitest-environment jsdom
// PRO-15 (F57 w-resumen-gratis) — the Resumen of a Gratis inmobiliaria: the plan
// card with ACTIVAR NEGOCIO, owners asking, her page, and three of her
// available listings with their own 30 days. A part that failed or is empty is
// left out.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

const st = vi.hoisted(() => ({
  meta: null as null | { title: string; subtitle?: string },
  leads: { data: [] as unknown[] }, claim: { remaining: 1, limit: 1 },
  list: vi.fn(), rows: vi.fn(), company: vi.fn(),
  switches: { negocioBilling: true } as Record<string, boolean>, access: 'on',
}))
vi.mock('@/app/components/shell/pageMetaContext', () => ({ useSetPageMeta: (m: { title: string; subtitle?: string }) => { st.meta = m } }))
vi.mock('@/stores/authStore', () => ({
  useAuthStore: (sel?: (s: unknown) => unknown) => { const s = { user: { id: 'me', name: 'Raúl Chiroque' }, firebaseUser: { uid: 'me' } }; return sel ? sel(s) : s },
}))
vi.mock('@/lib/capabilitySwitches', () => ({
  useCapabilitySwitch: (n: string) => st.switches[n] === true,
  useCapabilitySwitchState: (n: string) => st.switches[n] === true,
}))
vi.mock('@/lib/fxRate', async (orig) => ({ ...(await orig<typeof import('@/lib/fxRate')>()), useFxRate: () => null }))
vi.mock('@/hooks/useRealtorLeads', () => ({ useAvailableLeads: () => st.leads, useClaimStatus: () => st.claim }))
vi.mock('@/app/features/negocio/services/negocioService', () => ({
  listCompanyListings: (...a: unknown[]) => st.list(...a), loadRows: (...a: unknown[]) => st.rows(...a),
  LOAD_FAILED: 'No pudimos cargar tus propiedades. Vuelve a intentarlo.',
}))
vi.mock('@/app/features/companyPages/services/publicPagesService', () => ({ publicPagesService: { getCompany: (...a: unknown[]) => st.company(...a) } }))
vi.mock('@/app/features/tuPagina/hooks/useTuPaginaAccess', () => ({ useTuPaginaAccess: () => ({ status: st.access }) }))

import ResumenGratisPage from '../pages/ResumenGratisPage'

const lead = { listing: { id: 'l1' }, property: { location: { distrito: 'Piura' } } }
const row = (id: string, shown: number) => ({
  id, status: 'active', asesorUid: null, price: { amount: 150000, currency: 'USD' }, operationType: 'venta', propertyType: 'casa', rentalDurationType: null,
  district: 'San Eduardo', urbanizacion: null, photoKey: null, boosted: false, aTuCargo: true,
  numbers: { from: 'a', to: 'b', totals: { shown, seen: 26, saved: 1, whatsapp: 3 }, previous: null },
})
const listed = (n: number, status = 'active') => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, status, aTuCargo: true }))

beforeEach(() => {
  vi.clearAllMocks()
  st.leads = { data: [lead] }; st.claim = { remaining: 1, limit: 1 }
  st.switches = { negocioBilling: true }; st.access = 'on'
  st.list.mockResolvedValue({ ok: true, listings: listed(6), truncated: false })
  st.rows.mockResolvedValue([row('a', 300), row('b', 520), row('c', 180), row('d', 90)])
  st.company.mockResolvedValue({ id: 'inm1', slug: 'tangarara', name: 'Tangarará' })
})
afterEach(cleanup)
const show = () => render(<MemoryRouter><ResumenGratisPage inmId="inm1" inmName="Tangarará" /></MemoryRouter>)

describe('ResumenGratisPage', () => {
  it('greets her and says the inmobiliaria and its plan', () => {
    show()
    expect(st.meta?.title).toMatch(/^Buen(os días|as tardes|as noches), Raúl$/)
    expect(st.meta?.subtitle).toBe('Tangarará · Plan Gratis')
  })
  it('the plan card names the plan and ACTIVAR NEGOCIO goes to /negocio/activar', () => {
    show()
    expect(screen.getByText('Plan Gratis · 1 lugar, lo usas tú')).toBeTruthy()
    expect(screen.getByText('Con Oqupa Negocio sumas asesores, juntas propiedades en grupos y ves los números de toda la inmobiliaria.')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Activar Negocio' }).getAttribute('href')).toBe('/negocio/activar')
  })
  it('billing off: the plan is said, nothing is sold', () => {
    st.switches = {}
    show()
    expect(screen.getByText('Plan Gratis · 1 lugar, lo usas tú')).toBeTruthy()
    expect(screen.queryByRole('link', { name: 'Activar Negocio' })).toBeNull()
  })
  it('owners asking, with how many she used this month', () => {
    show()
    expect(screen.getByText('1 dueño pide ayuda en Piura')).toBeTruthy()
    expect(screen.getByText('Usaste 0 de 1 este mes')).toBeTruthy()
  })
  it('the owners-asking card is green here, as drawn (orange-soft stays the independent asesor\'s)', () => {
    show()
    const card = screen.getByText('1 dueño pide ayuda en Piura').closest('a')!
    expect(card.className).toContain('bg-green-soft')
    expect(card.className).not.toContain('bg-orange-soft')
  })
  it('nobody asking: that card is left out', () => {
    st.leads = { data: [] }
    show()
    expect(screen.queryByText(/pide ayuda|piden ayuda/)).toBeNull()
  })
  it('her page and QR', async () => {
    show()
    const link = await screen.findByRole('link', { name: /oqupa\.com\/inmobiliaria|oqupa\.com\/tangarara/ })
    expect(link.getAttribute('href')).toBe('/app/pagina')
    expect(within(link).getByText('Tu página, con tu mapa y tu QR')).toBeTruthy()
  })
  it('three most-shown available listings and «Ver las 6»', async () => {
    show()
    await waitFor(() => expect(screen.getByText('Tus propiedades · últimos 30 días')).toBeTruthy())
    await waitFor(() => expect(screen.getAllByRole('row').length).toBeGreaterThanOrEqual(4))
    const cells = screen.getAllByRole('row').slice(1).map((r) => r.textContent ?? '')
    expect(cells).toHaveLength(3)
    expect(cells[0]).toContain('520')
    expect(cells[1]).toContain('300')
    expect(cells[2]).toContain('180')
    expect(screen.getByRole('link', { name: 'Ver las 6' }).getAttribute('href')).toBe('/app/listings')
    expect(st.rows).toHaveBeenCalledWith(expect.any(Array), true)
  })
  it('only available listings are read', async () => {
    st.list.mockResolvedValue({ ok: true, listings: [...listed(2), ...listed(3, 'deactivated').map((l, i) => ({ ...l, id: `x${i}` }))], truncated: false })
    show()
    await waitFor(() => expect(st.rows).toHaveBeenCalled())
    expect((st.rows.mock.calls[0]![0] as unknown[]).length).toBe(2)
  })
  it('no available listing: the table is left out', async () => {
    st.list.mockResolvedValue({ ok: true, listings: listed(2, 'deactivated'), truncated: false })
    show()
    await waitFor(() => expect(st.list).toHaveBeenCalled())
    expect(screen.queryByText('Tus propiedades · últimos 30 días')).toBeNull()
  })
  it('a failed read says so with Reintentar, never zeros', async () => {
    st.rows.mockRejectedValue(new Error('x'))
    show()
    expect(await screen.findByText('No pudimos cargar tus propiedades. Vuelve a intentarlo.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeTruthy()
  })
})
