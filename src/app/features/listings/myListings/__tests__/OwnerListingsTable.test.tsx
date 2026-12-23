// @vitest-environment jsdom
// PUB-14 — Mis propiedades as a table (concept w-misprops, w-x-ownermenu,
// w-status). The gate on the page itself: change a status from the table,
// open the numbers, reach Destacar from ⋯; every status reads Disponible
// (never Activo); a boosted row reads "Destacado · hasta el …"; 0 stays 0;
// at phone width the rows stack (no sideways table).
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { ToastProvider } from '@/app/components/ui/Toast'

const sw = vi.hoisted(() => ({ on: new Set(['listingAvailability', 'shareKit', 'papelera']) }))
vi.mock('@/lib/capabilitySwitches', () => ({ useCapabilitySwitch: (n: string) => sw.on.has(n) }))
const media = vi.hoisted(() => ({ wide: true }))
vi.mock('@/hooks/useMediaQuery', () => ({ useMediaQuery: () => media.wide }))
vi.mock('@/hooks/useListings', () => ({
  useDeleteListing: () => ({ mutate: vi.fn(), isPending: false }),
  useSetRealtorHelp: () => ({ mutate: vi.fn(), isPending: false }),
}))
const qc = vi.hoisted(() => ({ invalidateQueries: vi.fn(() => Promise.resolve()) }))
vi.mock('@tanstack/react-query', () => ({ useQueryClient: () => qc }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: () => ({ user: { id: 'me' } }) }))
const svc = vi.hoisted(() => ({ run: vi.fn(), n: 0 }))
vi.mock('../listingStatusService', () => ({
  runStatusSteps: (...a: unknown[]) => svc.run(...a),
  newIdempotencyKey: () => `key-${++svc.n}`,
}))
// PUB-23's houses (no shared house here) and its answer service.
vi.mock('../useSharedHouses', () => ({ useSharedHouses: () => new Map() }))
vi.mock('../usePendingCheck', () => ({ usePendingCheck: () => null }))
vi.mock('../sharedCheckService', () => ({ answerSharedCheck: vi.fn() }))
const boost = vi.hoisted(() => ({ open: vi.fn() }))
vi.mock('@/app/features/boost/components/BoostPurchaseFlow', () => ({
  default: ({ children }: { children: (open: () => void) => React.ReactNode }) => <>{children(boost.open)}</>,
}))
vi.mock('@/app/features/share/ShareWindow', () => ({ default: () => <div data-testid="share-window" /> }))
vi.mock('@/components/ShareFormatModal', () => ({ default: () => null }))
const survey = vi.hoisted(() => ({ open: false }))
vi.mock('@/app/features/dashboard/components/CloseSurveyModal', () => ({
  default: ({ isOpen }: { isOpen: boolean }) => { survey.open = isOpen; return null },
}))
vi.mock('@/app/features/papelera/components/QuitarDialog', () => ({ default: () => <div data-testid="quitar" /> }))

// PUB-41: the owner's states come from the server; none here.
vi.mock('@/app/features/sharedHouseOwner/useOwnerHouseStates', () => ({ OWNER_HOUSE_KEY: 'ownerHouse', useOwnerHouseStates: () => new Map(), mayHaveOwnerState: () => false }))
import OwnerListingsTable, { type Item } from '../OwnerListingsTable'
import type { AnalyticsState } from '@/app/features/analytics/useOwnerAnalytics'
import type { OwnerAnalytics, OwnerListing } from '@/app/features/analytics/types'
import type { Listing } from '@/types/listing'
import type { Property } from '@/types/property'

function item(id: string, l: Partial<Listing> = {}, p: Partial<Property> = {}): Item {
  return {
    listing: {
      id, propertyId: `P${id}`, ownerId: 'me', status: 'active', version: 5, isBoosted: false,
      price: { amount: 96000, currency: 'USD' }, wantsRealtorHelp: false, currentClaimsCount: 0, ...l,
    } as unknown as Listing,
    property: {
      operationType: 'venta', propertyType: 'casa', location: { distrito: 'Castilla', urbanizacion: 'Miraflores' },
      specs: {}, media: { photoKeys: [] }, ...p,
    } as unknown as Property,
  }
}

const row = (id: string, t: { shown: number; seen: number; saved?: number }): OwnerListing =>
  ({ id, totals: { '7': t, '30': t, '90': t } } as unknown as OwnerListing)

const ready = (rows: OwnerListing[]): AnalyticsState =>
  ({ status: 'ready', refreshing: false, data: { listings: rows } as unknown as OwnerAnalytics })

function setup(items: Item[], analytics: AnalyticsState = ready([])) {
  return render(
    <MemoryRouter>
      <ToastProvider>
        <OwnerListingsTable items={items} analytics={analytics} period="30" />
      </ToastProvider>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  media.wide = true
  svc.run.mockReset()
  boost.open.mockReset()
  survey.open = false
})

describe('the table at computer width', () => {
  it('has the concept columns and the measured numbers; 0 stays 0; a listing without numbers shows «—»', () => {
    setup([item('A'), item('B'), item('C')], ready([row('A', { shown: 1048, seen: 126, saved: 22 }), row('B', { shown: 0, seen: 0, saved: 0 }), row('C', { shown: 4, seen: 1 })]))
    const table = screen.getByRole('table', { name: 'Mis propiedades' })
    const heads = within(table).getAllByRole('columnheader').map((h) => h.textContent)
    expect(heads.slice(0, 5)).toEqual(['Propiedad', 'Estado', 'Se mostró', 'La abrieron', 'La guardaron'])
    const rows = within(table).getAllByRole('row').slice(1)
    const nums = (r: HTMLElement) => ['shown', 'seen', 'saved'].map((k) => r.querySelector(`[data-num="${k}"]`)!.textContent)
    expect(nums(rows[0]!)).toEqual(['1,048', '126', '22'])
    expect(nums(rows[1]!)).toEqual(['0', '0', '0'])
    expect(nums(rows[2]!)).toEqual(['4', '1', '—'])
  })

  it('a row the nightly build has not reached shows «—» and says why', () => {
    setup([item('A')], ready([]))
    expect(screen.getByRole('table').querySelector('[data-num="shown"]')!.textContent).toBe('—')
    expect(screen.getByText(/todavía sin números/)).toBeTruthy()
  })

  it('every status reads Disponible, never Activo', () => {
    setup([item('A'), item('B', { status: 'deactivated' })])
    expect(screen.getByRole('button', { name: 'Estado: Disponible' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Estado: Pausada' })).toBeTruthy()
    expect(document.body.textContent).not.toMatch(/Activo|Activa\b/)
  })

  it('a boosted row reads "Destacado · hasta el …" with the end date, no day count', () => {
    const until = new Date(Date.now() + 10 * 86400000)
    setup([item('A', { isBoosted: true, boostedUntil: until })])
    const badge = screen.getByText(/^Destacado · hasta el \d{1,2} [a-z]{3}/)
    expect(badge).toBeTruthy()
    expect(document.body.textContent).not.toMatch(/días? restantes?|quedan/)
  })

  it('VER NÚMEROS is the main button and opens the listing\'s numbers', () => {
    setup([item('A')])
    expect(screen.getByRole('link', { name: 'Ver números' }).getAttribute('href')).toBe('/app/listings/A/numeros')
  })

  it('⋯ holds Editar, Compartir, Destacar, Ver como la ven and Eliminar; Destacar opens the boost', () => {
    setup([item('A')])
    fireEvent.click(screen.getByRole('button', { name: /Más opciones de/ }))
    const menu = screen.getByRole('menu')
    const labels = within(menu).getAllByRole('menuitem').map((m) => m.textContent)
    expect(labels).toEqual(['Editar', 'Compartir', 'Destacar', 'Ver como la ven', 'Quiero ayuda de asesores', 'Eliminar'])
    fireEvent.click(within(menu).getByRole('menuitem', { name: 'Destacar' }))
    expect(boost.open).toHaveBeenCalledTimes(1)
  })

  it('a boosted listing has no Destacar; Compartir opens IA-02\'s window', async () => {
    setup([item('A', { isBoosted: true, boostedUntil: new Date(Date.now() + 86400000) })])
    fireEvent.click(screen.getByRole('button', { name: /Más opciones de/ }))
    expect(within(screen.getByRole('menu')).queryByRole('menuitem', { name: 'Destacar' })).toBeNull()
    fireEvent.click(within(screen.getByRole('menu')).getByRole('menuitem', { name: 'Compartir' }))
    expect(await screen.findByTestId('share-window')).toBeTruthy()
  })
})

describe('the status popover', () => {
  const pick = (current: string, to: string) => {
    fireEvent.click(screen.getByRole('button', { name: `Estado: ${current}` }))
    fireEvent.click(within(screen.getByRole('menu')).getByRole('menuitemradio', { name: new RegExp(`^${to}`) }))
  }

  it('Reservada in one click, through the gateway, with Deshacer', async () => {
    svc.run.mockResolvedValue({ ok: true, version: 6 })
    setup([item('A')])
    pick('Disponible', 'Reservada')
    await waitFor(() => expect(svc.run).toHaveBeenCalledTimes(1))
    expect(svc.run.mock.calls[0]![0]).toMatchObject({
      listingId: 'A', uid: 'me', version: 5,
      steps: [{ command: 'listing.setAvailability', availability: 'reserved', expectedAvailability: 'available' }],
    })
    expect(await screen.findByText('Marcada como reservada')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Deshacer' }))
    await waitFor(() => expect(svc.run).toHaveBeenCalledTimes(2))
    expect(svc.run.mock.calls[1]![0]).toMatchObject({
      version: 6, steps: [{ command: 'listing.setAvailability', availability: 'available', expectedAvailability: 'reserved' }],
    })
  })

  it('Vendida asks once, then closes and opens the close survey', async () => {
    svc.run.mockResolvedValue({ ok: true, version: 6 })
    setup([item('A')])
    pick('Disponible', 'Vendida')
    expect(svc.run).not.toHaveBeenCalled()
    const d = screen.getByRole('alertdialog')
    expect(within(d).getByRole('heading', { name: 'Marcar como vendida' })).toBeTruthy()
    fireEvent.click(within(d).getByRole('button', { name: 'Sí, vendida' }))
    await waitFor(() => expect(svc.run).toHaveBeenCalledTimes(1))
    expect(svc.run.mock.calls[0]![0].steps).toEqual([{ command: 'listing.setStatus', status: 'sold', expectedStatus: 'active' }])
    await waitFor(() => expect(survey.open).toBe(true))
  })

  it('a rental offers Alquilado (el departamento), never Vendido', () => {
    setup([item('A', {}, { operationType: 'alquiler', propertyType: 'departamento' } as Partial<Property>)])
    fireEvent.click(screen.getByRole('button', { name: 'Estado: Disponible' }))
    const names = within(screen.getByRole('menu')).getAllByRole('menuitemradio').map((m) => m.textContent)
    expect(names.some((n) => n?.startsWith('Alquilado'))).toBe(true)
    expect(names.some((n) => n?.startsWith('Vendid'))).toBe(false)
  })

  it('a refusal shows the server\'s sentence and changes nothing on screen', async () => {
    svc.run.mockResolvedValue({ ok: false, code: 'stale', message: 'Alguien cambió esto. Vuelve a abrirlo.', applied: 0 })
    setup([item('A')])
    pick('Disponible', 'Pausada')
    expect(await screen.findByText('Alguien cambió esto. Vuelve a abrirlo.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Estado: Disponible' })).toBeTruthy()
  })

  it('pausing a live boost asks first and says the days are kept', () => {
    setup([item('A', { isBoosted: true, boostedUntil: new Date(Date.now() + 5 * 86400000) })])
    pick('Disponible', 'Pausada')
    expect(svc.run).not.toHaveBeenCalled()
    expect(screen.getByRole('alertdialog').textContent).toMatch(/destacado se guarda/)
  })
})

describe('at phone width', () => {
  it('rows stack as cards: no table, the three numbers, VER NÚMEROS and ⋯ in each', () => {
    media.wide = false
    setup([item('A'), item('B')], ready([row('A', { shown: 0, seen: 0, saved: 0 })]))
    expect(screen.queryByRole('table')).toBeNull()
    const rows = screen.getAllByTestId('owner-row')
    expect(rows).toHaveLength(2)
    expect(within(rows[0]!).getByText('Se mostró')).toBeTruthy()
    expect(rows[0]!.querySelector('[data-num="seen"]')!.textContent).toBe('0')
    expect(within(rows[0]!).getByRole('link', { name: 'Ver números' })).toBeTruthy()
    expect(within(rows[0]!).getByRole('button', { name: /Más opciones de/ })).toBeTruthy()
  })
})
