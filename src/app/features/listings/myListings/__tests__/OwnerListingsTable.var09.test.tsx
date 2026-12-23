// @vitest-environment jsdom
// VAR-09 — Mis propiedades at phone width (concept m-w-misprops), behind the
// phoneMisPropiedades switch: off, or on a computer, nothing changes.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { ToastProvider } from '@/app/components/ui/Toast'

const sw = vi.hoisted(() => ({ on: new Set(["listingAvailability", "shareKit", "papelera", "phoneMisPropiedades"]), phone: true }))
vi.mock("@/app/components/shell/phoneShell", () => ({ usePhoneWidth: () => sw.phone }))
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

function setup(items: Item[], analytics: AnalyticsState = ({ status: 'ready', refreshing: false, data: { listings: [] } as unknown as OwnerAnalytics })) {
  return render(
    <MemoryRouter>
      <ToastProvider>
        <OwnerListingsTable items={items} analytics={analytics} period="30" />
      </ToastProvider>
    </MemoryRouter>,
  )
}
const ready = (rows: OwnerListing[]): AnalyticsState =>
  ({ status: 'ready', refreshing: false, data: { listings: rows } as unknown as OwnerAnalytics })
const row = (id: string, t: { shown: number; seen: number; saved?: number }): OwnerListing =>
  ({ id, totals: { '7': t, '30': t, '90': t } } as unknown as OwnerListing)

beforeEach(() => {
  media.wide = false
  sw.phone = true
  sw.on.add('phoneMisPropiedades')
  svc.run.mockReset()
  boost.open.mockReset()
})

describe('VAR-09 phone card', () => {
  it('draws one card per listing with the status top right, the drawn numbers and VER NÚMEROS', () => {
    setup([item('A'), item('B')], ready([row('A', { shown: 312, seen: 41, saved: 9 }), row('B', { shown: 0, seen: 0, saved: 0 })]))
    const cards = screen.getAllByTestId('owner-row')
    expect(cards).toHaveLength(2)
    expect(cards[0]!.getAttribute('data-phone-card')).toBe('')
    expect(cards[0]!.textContent).toContain('312')
    expect(cards[1]!.textContent).toContain('0')
    expect(within(cards[0]!).getByRole('link', { name: 'Ver números' })).toBeTruthy()
    expect(within(cards[0]!).getByRole('button', { name: 'Estado: Disponible' }).textContent).toBe('Disponible')
    expect(document.body.textContent).not.toMatch(/Activo|Activa\b/)
  })

  it('the status chip has no chevron on the card and still opens the status sheet', () => {
    setup([item('A')])
    const chip = screen.getByRole('button', { name: 'Estado: Disponible' })
    expect(chip.closest('[class*="svg:last-child"]')).not.toBeNull()
    fireEvent.click(chip)
    expect(screen.getByRole('menu')).toBeTruthy()
  })

  it('the boosted badge is a full pill that reads «Destacado · hasta el …» in capitals', () => {
    setup([item('A', { isBoosted: true, boostedUntil: new Date(Date.now() + 10 * 86400000) })])
    const badge = screen.getByText(/^Destacado · hasta el \d{1,2} [a-z]{3}/)
    expect(badge.className).toContain('rounded-full')
    expect(badge.className).toContain('uppercase')
  })

  it('the status popup stays inside the screen: right-aligned and never wider than it', () => {
    setup([item('A')])
    fireEvent.click(screen.getByRole('button', { name: 'Estado: Disponible' }))
    const panel = screen.getByRole('menu')
    expect(panel.className).toContain('right-0')
    expect(panel.className).toContain('max-w-[calc(100vw-32px)]')
  })

  it('the price is never cut: no ellipsis, and the status drops under it when the row is tight', () => {
    setup([item('A', { price: { amount: 1800, currency: 'PEN' } }, { operationType: 'alquiler' })])
    const price = within(screen.getByTestId('owner-row')).getByText(/1,800/)
    expect(price.className).not.toContain('truncate')
    expect(price.className).toContain('whitespace-nowrap')
    expect(price.parentElement!.className).toContain('flex-wrap')
    expect(screen.getByRole('button', { name: 'Estado: Disponible' }).closest('.ml-auto')).not.toBeNull()
  })

  it('⋯ still opens its menu', () => {
    setup([item('A')])
    fireEvent.click(screen.getByRole('button', { name: /Más opciones de/ }))
    expect(within(screen.getByRole('menu')).getByRole('menuitem', { name: 'Editar' })).toBeTruthy()
  })

  it('switch off: the card is the one PUB-14 built', () => {
    sw.on.delete('phoneMisPropiedades')
    setup([item('A')])
    expect(screen.getByTestId('owner-row').hasAttribute('data-phone-card')).toBe(false)
  })

  it('on a computer the table is unchanged', () => {
    sw.phone = false
    media.wide = true
    setup([item('A')])
    expect(screen.getByRole('table', { name: 'Mis propiedades' })).toBeTruthy()
    expect(screen.queryByTestId('owner-row')).toBeNull()
  })
})
