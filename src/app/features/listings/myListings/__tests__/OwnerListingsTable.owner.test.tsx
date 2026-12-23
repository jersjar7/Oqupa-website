// @vitest-environment jsdom
// PUB-41 — Mis propiedades for the owner of a shared house:
//   E24 w-owner-waiting   «Esperando tu DNI», why, the day it turns off, CONFIRMAR CON MI DNI, zeros
//   E22 w-status-reserved the confirmed owner's Reservada covers the whole house (the server, not the row, does it)
//   E23 w-stillreserved   «¿Sigue reservado?» above the table
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { ToastProvider } from '@/app/components/ui/Toast'

const sw = vi.hoisted(() => ({ on: new Set(['listingAvailability', 'shareKit', 'papelera', 'sharedHouses', 'sharedHouseOwner']) }))
vi.mock('@/lib/capabilitySwitches', () => ({ useCapabilitySwitch: (n: string) => sw.on.has(n) }))
vi.mock('@/hooks/useMediaQuery', () => ({ useMediaQuery: () => true }))
vi.mock('@/hooks/useListings', () => ({
  useDeleteListing: () => ({ mutate: vi.fn(), isPending: false }),
  useSetRealtorHelp: () => ({ mutate: vi.fn(), isPending: false }),
}))
const qc = vi.hoisted(() => ({ invalidateQueries: vi.fn(() => Promise.resolve()) }))
vi.mock('@tanstack/react-query', () => ({ useQueryClient: () => qc }))
vi.mock('@/lib/firebase', () => ({ db: {}, auth: {}, functions: {}, storage: {} }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: (sel?: (s: unknown) => unknown) => (sel ? sel({ user: { id: 'me', name: 'Carmen' } }) : { user: { id: 'me', name: 'Carmen' } }) }))
const svc = vi.hoisted(() => ({ run: vi.fn(), n: 0 }))
vi.mock('../listingStatusService', () => ({ runStatusSteps: (...a: unknown[]) => svc.run(...a), newIdempotencyKey: () => `key-${++svc.n}` }))
const houses = vi.hoisted(() => ({ map: new Map<string, unknown>() }))
vi.mock('../useSharedHouses', () => ({ useSharedHouses: () => houses.map }))
vi.mock('../usePendingCheck', () => ({ usePendingCheck: () => null }))
vi.mock('../sharedCheckService', () => ({ answerSharedCheck: vi.fn() }))
const owner = vi.hoisted(() => ({ states: new Map<string, unknown>(), call: vi.fn() }))
vi.mock('@/app/features/sharedHouseOwner/useOwnerHouseStates', () => ({
  OWNER_HOUSE_KEY: 'ownerHouse',
  useOwnerHouseStates: () => owner.states,
  mayHaveOwnerState: () => true,
}))
vi.mock('@/app/features/sharedHouseOwner/ownerHouseService', () => ({ callOwnerHouse: (...a: unknown[]) => owner.call(...a) }))
vi.mock('@/app/features/sharedHouseOwner/OwnerDniDialog', () => ({
  default: ({ open, listingId, houseId }: { open: boolean; listingId: string; houseId: string | null }) => (open ? <div data-testid="dni-dialog">{listingId}/{houseId}</div> : null),
}))
vi.mock('@/app/features/boost/components/BoostPurchaseFlow', () => ({
  default: ({ children }: { children: (open: () => void) => React.ReactNode }) => <>{children(() => {})}</>,
}))
vi.mock('@/app/features/share/ShareWindow', () => ({ default: () => null }))
vi.mock('@/components/ShareFormatModal', () => ({ default: () => null }))
vi.mock('@/app/features/dashboard/components/CloseSurveyModal', () => ({ default: () => null }))
vi.mock('@/app/features/papelera/components/QuitarDialog', () => ({ default: () => null }))

import OwnerListingsTable, { type Item } from '../OwnerListingsTable'
import type { AnalyticsState } from '@/app/features/analytics/useOwnerAnalytics'
import type { OwnerAnalytics } from '@/app/features/analytics/types'
import type { Listing } from '@/types/listing'
import type { Property } from '@/types/property'

const DAY = 86400000
function item(id: string, l: Partial<Listing> = {}, p: Partial<Property> = {}): Item {
  return {
    listing: {
      id, propertyId: `P${id}`, ownerId: 'me', role: 'owner', status: 'active', version: 5, isBoosted: false, houseId: 'H1',
      price: { amount: 950, currency: 'PEN' }, wantsRealtorHelp: false, currentClaimsCount: 0,
      createdAt: new Date(Date.now() - 40 * DAY), publishedAt: new Date(Date.now() - 40 * DAY), ...l,
    } as unknown as Listing,
    property: {
      operationType: 'alquiler', propertyType: 'departamento', location: { distrito: 'Castilla', urbanizacion: 'Miraflores' },
      specs: {}, media: { photoKeys: [] }, ...p,
    } as unknown as Property,
  }
}
const ready: AnalyticsState = { status: 'ready', refreshing: false, data: { listings: [] } as unknown as OwnerAnalytics }
const setup = (items: Item[]) => render(<MemoryRouter><ToastProvider><OwnerListingsTable items={items} analytics={ready} period="30" /></ToastProvider></MemoryRouter>)

const state = (over: Record<string, unknown>) => ({ state: 'none', deadline: null, houseId: 'H1', reserved: null, told: 0, ...over })

beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) { this.setAttribute('open', '') }
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) { this.removeAttribute('open') }
  houses.map = new Map()
  owner.states = new Map()
  owner.call.mockReset()
  svc.run.mockReset().mockResolvedValue({ ok: true, version: 6 })
})

describe('E24 «Esperando tu DNI»', () => {
  const waiting = () => {
    owner.states = new Map([['A', state({ state: 'waiting', deadline: new Date(Date.UTC(2026, 11, 30, 17)) })]])
    setup([item('A', { status: 'draft' })])
  }
  it('the grey chip, why it is off the map, the day it turns off, and CONFIRMAR CON MI DNI instead of VER NÚMEROS', () => {
    waiting()
    expect(screen.getByText('Esperando tu DNI')).toBeTruthy()
    expect(screen.getByText('No se ve en el mapa hasta que confirmes que eres el dueño.')).toBeTruthy()
    expect(screen.getByText('Si no confirmas antes del 30 de diciembre, se desactiva.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Confirmar con mi DNI' })).toBeTruthy()
    expect(screen.queryByRole('link', { name: 'Ver números' })).toBeNull()
  })
  it('zeros in the numbers, no «Lo ofrecen» (it is on no pin), and no status menu she could use to switch it on herself', () => {
    houses.map = new Map([['H1', { summary: { alquiler: { onPinCount: 2 } } }]])
    waiting()
    expect(screen.queryByText(/Lo ofrecen/)).toBeNull()
    const cells = [...document.querySelectorAll('[data-num]')].map((c) => c.textContent)
    expect(cells).toEqual(['0', '0', '0'])
    expect(screen.queryByRole('button', { name: /^Estado:/ })).toBeNull()
  })
  it('CONFIRMAR CON MI DNI opens the check for the HOUSE of this listing', () => {
    waiting()
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar con mi DNI' }))
    expect(screen.getByTestId('dni-dialog').textContent).toBe('A/H1')
  })
  it('with the switch off the server answers nothing and the row is as before', () => {
    setup([item('A', { status: 'draft' })])
    expect(screen.queryByText('Esperando tu DNI')).toBeNull()
  })
})

describe('E22 the confirmed owner reserves the whole house', () => {
  const OWNER = { state: 'confirmed', reserved: null }
  const others = {
    summary: { alquiler: { onPinCount: 2 } },
    ownerListingId: 'A',
    offers: { A: { operationType: 'alquiler', onPin: true, publishedAt: 3 }, B: { operationType: 'alquiler', onPin: true, publishedAt: 2 } },
    offerers: { B: { kind: 'asesor', name: 'Rosa Quispe', short: 'Rosa', line: '', uid: 'r', inmId: null } },
  }
  const pick = (to: string) => {
    fireEvent.click(screen.getByRole('button', { name: /^Estado:/ }))
    fireEvent.click(within(screen.getByRole('menu')).getByRole('menuitemradio', { name: new RegExp(`^${to}`) }))
  }
  beforeEach(() => { houses.map = new Map([['H1', others]]) })

  it('Reservada goes to the server for the whole house, never to this listing alone; the toast names who was told', async () => {
    owner.states = new Map([['A', state(OWNER)]])
    owner.call.mockResolvedValue({ ok: true, state: 'confirmed', told: 1 })
    setup([item('A')])
    pick('Reservado')
    await waitFor(() => expect(owner.call).toHaveBeenCalledWith('reserve', 'A'))
    expect(svc.run).not.toHaveBeenCalled()
    expect(await screen.findByText('Reservaste todo el departamento. Le avisamos a Rosa.')).toBeTruthy()
  })
  it('a refusal shows the server\'s sentence', async () => {
    owner.states = new Map([['A', state(OWNER)]])
    owner.call.mockResolvedValue({ ok: false, message: 'Primero confirma que eres el dueño con tu DNI.' })
    setup([item('A')])
    pick('Reservado')
    expect(await screen.findByText('Primero confirma que eres el dueño con tu DNI.')).toBeTruthy()
  })
  it('already reserved: the chip says Reservado, the row says whole house and when she is asked again; Disponible ends it', async () => {
    owner.states = new Map([['A', state({ ...OWNER, reserved: { at: new Date(), askAgain: new Date(Date.UTC(2026, 11, 30, 17)), askDue: false } })]])
    owner.call.mockResolvedValue({ ok: true, state: 'confirmed', told: 1 })
    setup([item('A')])
    expect(screen.getByRole('button', { name: 'Estado: Reservado' })).toBeTruthy()
    expect(screen.getByText('Todo el departamento: nadie recibe contactos nuevos')).toBeTruthy()
    expect(screen.getByText('Te preguntamos de nuevo el 30 de diciembre')).toBeTruthy()
    expect(screen.queryByText(/Confirmad[ao] (hoy|hace)/)).toBeNull()
    pick('Disponible')
    await waitFor(() => expect(owner.call).toHaveBeenCalledWith('release', 'A'))
  })
  it('an ordinary offer (not the one her house names) reserves only itself, as before', () => {
    houses.map = new Map([['H1', { ...others, ownerListingId: 'B' }]])
    owner.states = new Map()
    setup([item('A')])
    pick('Reservado')
    expect(owner.call).not.toHaveBeenCalled()
  })
})

describe('E23 «¿Sigue reservado?»', () => {
  const due = { state: 'confirmed', reserved: { at: new Date(Date.UTC(2026, 11, 16, 17)), askAgain: null, askDue: true } }
  beforeEach(() => {
    houses.map = new Map([['H1', { summary: { alquiler: { onPinCount: 2 } }, ownerListingId: 'A' }]])
    owner.states = new Map([['A', state(due)]])
    owner.call.mockResolvedValue({ ok: true, state: 'confirmed', told: 0 })
  })
  it('the card, as drawn, above the table', () => {
    setup([item('A')])
    expect(screen.getByRole('heading', { name: '¿Sigue reservado?' })).toBeTruthy()
    expect(screen.getByText(/Departamento en Castilla · S\/\. 950 \/mes · reservado desde el 16 de diciembre/)).toBeTruthy()
    expect(screen.getByText('Vale para todo el departamento. Sin respuesta dos veces seguidas, la reserva termina.')).toBeTruthy()
    for (const n of ['Ya está disponible', 'Ya se alquiló', 'Sigue reservado']) expect(screen.getByRole('button', { name: n })).toBeTruthy()
  })
  it('SIGUE RESERVADO re-confirms through the server and the card goes', async () => {
    setup([item('A')])
    fireEvent.click(screen.getByRole('button', { name: 'Sigue reservado' }))
    await waitFor(() => expect(owner.call).toHaveBeenCalledWith('reserve', 'A'))
    await waitFor(() => expect(screen.queryByRole('heading', { name: '¿Sigue reservado?' })).toBeNull())
  })
  it('YA ESTÁ DISPONIBLE ends the house-wide reservation', async () => {
    setup([item('A')])
    fireEvent.click(screen.getByRole('button', { name: 'Ya está disponible' }))
    await waitFor(() => expect(owner.call).toHaveBeenCalledWith('release', 'A'))
  })
  it('YA SE ALQUILÓ closes her offer with her own status command (the owner\'s word closes the house on the server)', async () => {
    setup([item('A')])
    fireEvent.click(screen.getByRole('button', { name: 'Ya se alquiló' }))
    await waitFor(() => expect(svc.run).toHaveBeenCalled())
    expect(svc.run.mock.calls[0]![0].steps).toEqual([{ command: 'listing.setStatus', status: 'rented', expectedStatus: 'active' }])
    expect(owner.call).not.toHaveBeenCalled()
  })
  it('not due: no card', () => {
    owner.states = new Map([['A', state({ ...due, reserved: { ...due.reserved, askDue: false } })]])
    setup([item('A')])
    expect(screen.queryByRole('heading', { name: '¿Sigue reservado?' })).toBeNull()
  })
})
