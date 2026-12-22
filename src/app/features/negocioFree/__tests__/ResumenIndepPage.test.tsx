// @vitest-environment jsdom
// PRO-14 (F45 w-resumen-indep) — an independent asesor's Resumen: the owners
// asking for help and how many he used this month, his next visit, his
// available listings with their own 30 days, his profile link and «Unirme a
// una inmobiliaria». Each part only when its data is there; who he is never
// decides what the server lets him read.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, waitFor, within, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

const meta = vi.hoisted(() => ({ last: null as null | { title: string; subtitle?: string } }))
const svc = vi.hoisted(() => ({
  leads: { data: [] as unknown[], isLoading: false },
  claim: { canClaim: true, remaining: 5, limit: 5 },
  listings: { data: [] as unknown[], isLoading: false, isError: false },
  getAgenda: vi.fn(),
  loadRows: vi.fn(),
  getProfile: vi.fn(),
  switches: {} as Record<string, boolean>,
}))
vi.mock('@/app/components/shell/pageMetaContext', () => ({ useSetPageMeta: (m: { title: string; subtitle?: string }) => { meta.last = m } }))
vi.mock('@/stores/authStore', () => ({
  useAuthStore: (sel?: (s: unknown) => unknown) => {
    const s = { user: { id: 'me', name: 'Miguel Castro', isVerifiedRealtor: true }, firebaseUser: { uid: 'me' } }
    return sel ? sel(s) : s
  },
}))
vi.mock('@/lib/capabilitySwitches', () => ({
  useCapabilitySwitch: (n: string) => svc.switches[n] === true,
  useCapabilitySwitchState: (n: string) => svc.switches[n] === true,
}))
vi.mock('@/hooks/useRealtorLeads', () => ({ useAvailableLeads: () => svc.leads, useClaimStatus: () => svc.claim }))
vi.mock('@/hooks/useListings', () => ({ useUserListingsWithProperties: () => svc.listings }))
vi.mock('@/app/features/visitas/visitasService', () => ({ getAgenda: (...a: unknown[]) => svc.getAgenda(...a) }))
vi.mock('@/app/features/negocio/services/negocioService', () => ({ loadRows: (...a: unknown[]) => svc.loadRows(...a), LOAD_FAILED: 'No pudimos cargar tus propiedades. Vuelve a intentarlo.' }))
vi.mock('@/app/features/companyPages/services/publicPagesService', () => ({ publicPagesService: { getProfile: (...a: unknown[]) => svc.getProfile(...a) } }))
vi.mock('@/app/features/inmobiliaria/inmobiliariaSwitches', () => ({
  useMembershipJoinOn: () => svc.switches.membershipJoin === true,
  useInmobiliariaCreateOn: () => svc.switches.inmobiliariaCreate === true,
}))

import ResumenIndepPage from '../pages/ResumenIndepPage'

const NOW = new Date('2026-12-17T15:00:00Z') // Thursday 10:00 Lima

const lead = (distrito: string) => ({ listing: { id: `l-${distrito}` }, property: { location: { distrito } } })
const own = (id: string, status: string) => ({ listing: { id, status }, property: {} })
const row = (id: string, shown: number) => ({
  id, status: 'active', asesorUid: null, price: { amount: 120000, currency: 'USD' }, operationType: 'venta', propertyType: 'casa', rentalDurationType: null,
  district: 'Castilla', urbanizacion: null, photoKey: null, boosted: false, aTuCargo: true,
  numbers: { from: '2026-11-17', to: '2026-12-16', totals: { shown, seen: 38, saved: 1, whatsapp: 6 }, previous: null },
})
const visit = {
  visitId: 'v1', start: '2026-12-18T22:00:00.000Z', end: '2026-12-18T22:30:00.000Z', local: '2026-12-18 17:00', buyerName: 'Rosa Medina',
  listing: { title: 'Depto. en Castilla', photo: null },
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
  svc.switches = { asesorProfiles: true, membershipJoin: true, inmobiliariaCreate: true }
  svc.leads = { data: [lead('Castilla'), lead('Castilla')], isLoading: false }
  svc.claim = { canClaim: true, remaining: 5, limit: 5 }
  svc.listings = { data: [own('a', 'active'), own('b', 'active'), own('c', 'deactivated'), own('d', 'active')], isLoading: false, isError: false }
  svc.getAgenda.mockResolvedValue({ ok: true, agenda: { hours: null, visits: [visit], remindersOn: false, truncated: false } })
  svc.loadRows.mockResolvedValue([row('a', 410), row('b', 260), row('d', 190)])
  svc.getProfile.mockResolvedValue({ uid: 'me', slug: 'miguel-castro' })
})
afterEach(() => { cleanup(); vi.useRealTimers() })

const show = () => render(<MemoryRouter><ResumenIndepPage /></MemoryRouter>)

describe('ResumenIndepPage', () => {
  it('greets him and says his plan', () => {
    show()
    expect(meta.last?.title).toBe('Buenos días, Miguel')
    expect(meta.last?.subtitle).toBe('Asesor independiente · Plan Gratis')
  })

  it('the owners asking for help, and how many he used this month', () => {
    show()
    const card = screen.getByRole('link', { name: /2 dueños piden ayuda en Castilla/ })
    expect(card.getAttribute('href')).toBe('/app/leads')
    expect(within(card).getByText('Usaste 0 de 5 este mes')).toBeTruthy()
  })

  it('nobody asking: no card', () => {
    svc.leads = { data: [], isLoading: false }
    show()
    expect(screen.queryByText(/piden ayuda|pide ayuda/)).toBeNull()
  })

  it('his next visit, from two weeks of his agenda', async () => {
    show()
    const card = await screen.findByRole('link', { name: /Tu próxima visita/ })
    expect(card.getAttribute('href')).toBe('/app/visitas')
    expect(within(card).getByText('Mañana, 17:00 · Rosa Medina')).toBeTruthy()
    expect(within(card).getByText('Depto. en Castilla')).toBeTruthy()
    expect(svc.getAgenda).toHaveBeenCalledWith('me', '2026-12-17', 14)
  })

  it('no visit to come, or the agenda off: no card', async () => {
    svc.getAgenda.mockResolvedValue({ ok: false, code: 'not_available', message: '' })
    show()
    await waitFor(() => expect(svc.getAgenda).toHaveBeenCalled())
    expect(screen.queryByText('Tu próxima visita')).toBeNull()
  })

  it('his available listings with their 30 days, most shown first; Ver las N', async () => {
    show()
    const table = await screen.findByRole('table', { name: 'Tus propiedades' })
    // The table can render before its rows arrive; under full-suite load wait for them (up to 5 s).
    await waitFor(() => expect(within(table).getAllByRole('row').slice(1)).toHaveLength(3), { timeout: 5000 })
    const rows = within(table).getAllByRole('row').slice(1)
    expect(within(rows[0]!).getByText('410')).toBeTruthy()
    // Only the available ones are read, with their numbers.
    expect(svc.loadRows).toHaveBeenCalledWith([
      { id: 'a', status: 'active', aTuCargo: true }, { id: 'b', status: 'active', aTuCargo: true }, { id: 'd', status: 'active', aTuCargo: true },
    ], true)
    expect(screen.getByRole('link', { name: 'Ver las 4' }).getAttribute('href')).toBe('/app/listings')
  })

  it('a failed read says so and offers to try again, never zeros', async () => {
    svc.loadRows.mockRejectedValue(new Error('offline'))
    show()
    expect(await screen.findByText('No pudimos cargar tus propiedades. Vuelve a intentarlo.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeTruthy()
  })

  // COV-07 — w-resumen-indep-error (F85): the table's title stays, and in its
  // place one card with the (!), the words and REINTENTAR, which reads again.
  it('COV-07: the failed table is the drawn card under its title, and REINTENTAR reads again', async () => {
    svc.loadRows.mockRejectedValueOnce(new Error('offline')).mockResolvedValue([])
    show()
    const words = await screen.findByText('No pudimos cargar tus propiedades. Vuelve a intentarlo.')
    const card = words.closest('[data-load-failed]') as HTMLElement
    expect(card).toBeTruthy()
    expect(card.querySelector('svg')).toBeTruthy()
    const section = card.closest('section') as HTMLElement
    expect(within(section).getByRole('heading', { name: 'Tus propiedades · últimos 30 días' })).toBeTruthy()
    fireEvent.click(within(card).getByRole('button', { name: 'Reintentar' }))
    await waitFor(() => expect(svc.loadRows).toHaveBeenCalledTimes(2))
  })

  it('his profile link and Unirme a una inmobiliaria', async () => {
    show()
    const profile = await screen.findByRole('link', { name: /oqupa\.com\/a\/miguel-castro/ })
    expect(profile.getAttribute('href')).toBe('/a/miguel-castro')
    const join = screen.getByRole('link', { name: /Unirme a una inmobiliaria/ })
    expect(join.getAttribute('href')).toBe('/app/inmobiliaria/crear')
  })

  it('profiles off or joining off: those cards are not offered', async () => {
    svc.switches = {}
    show()
    await waitFor(() => expect(svc.loadRows).toHaveBeenCalled())
    expect(screen.queryByText(/oqupa\.com\/a\//)).toBeNull()
    expect(screen.queryByText('Unirme a una inmobiliaria')).toBeNull()
    expect(svc.getProfile).not.toHaveBeenCalled()
  })
})
