// @vitest-environment jsdom
// RE-01 (concept E15 w-misprops-held): a listing the Oqupa team took down
// reads «En revisión» in Mis propiedades — the row spans the numbers' columns
// with why it is off the map, the reason, that it was not deleted and
// «¿Crees que es un error? Escríbenos»; CORREGIR instead of VER NÚMEROS; no
// status she can change. Behind `webConceptAlign`. Never red.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { ToastProvider } from '@/app/components/ui/Toast'

const sw = vi.hoisted(() => ({ on: new Set(['listingAvailability', 'shareKit', 'papelera', 'webConceptAlign']) }))
vi.mock('@/lib/capabilitySwitches', () => ({ useCapabilitySwitch: (n: string) => sw.on.has(n) }))
const media = vi.hoisted(() => ({ wide: true }))
vi.mock('@/lib/firebase', () => ({ db: {}, auth: {}, functions: {}, storage: {} }))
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

import { listingFromDoc } from '@/services/firestoreService'
import { HELD_WORDS, heldReasonLine } from '../heldListingWords'

const held = (id: string, reason: string | null = 'misleading_price') =>
  item(id, { status: 'deactivated', moderationHold: { reason } } as Partial<Listing>, { operationType: 'alquiler', propertyType: 'departamento', location: { distrito: 'Piura', urbanizacion: 'Urb. Piura' } } as Partial<Property>)

describe('the hold, read from the listing', () => {
  const doc = (extra: Record<string, unknown>) => ({ ownerId: 'me', propertyId: 'P', status: 'deactivated', price: { amount: 1, currency: 'PEN' }, ...extra })
  it('moderationHold with a case reads as held, with its reason', () => {
    expect(listingFromDoc('L', doc({ moderationHold: { caseIds: ['report_L'], reason: 'spam', previousStatus: 'active' } })).moderationHold).toEqual({ reason: 'spam' })
  })
  it('no hold, an empty or malformed one: not held', () => {
    for (const h of [undefined, { caseIds: [] }, { reason: 'spam' }, 'x']) {
      expect(listingFromDoc('L', doc(h === undefined ? {} : { moderationHold: h })).moderationHold).toBeUndefined()
    }
  })
})

describe('the words', () => {
  it('each reason code is one sentence, the same as the app; anything else none', () => {
    expect(heldReasonLine('misleading_price')).toBe('El precio publicado no es el real.')
    expect(heldReasonLine('incorrect_info')).toBe('La información no corresponde a la propiedad.')
    expect(heldReasonLine('inappropriate_photos')).toBe('Tiene fotos que no se pueden mostrar en Oqupa.')
    expect(heldReasonLine('spam')).toBe('Es publicidad, no una propiedad en venta o alquiler.')
    expect(heldReasonLine('not_available')).toBe('La propiedad no existe o ya no está disponible.')
    expect(heldReasonLine('not_authorised')).toBe('No tenemos la autorización del dueño para mostrarla.')
    for (const x of ['other', null, 'x']) expect(heldReasonLine(x)).toBeNull()
  })
})

describe.each([true, false])('a held listing (computer width: %s)', (wide) => {
  beforeEach(() => { media.wide = wide; sw.on.add('webConceptAlign') })

  it('as drawn: EN REVISIÓN, off the map while we review it, the reason, not deleted, Escríbenos → Ayuda', () => {
    setup([held('H'), item('A')], ready([row('A', { shown: 3, seen: 1, saved: 0 })]))
    expect(screen.getByText(HELD_WORDS.pill)).toBeTruthy()
    expect(screen.getByText(HELD_WORDS.title)).toBeTruthy()
    expect(screen.getByText(/El precio publicado no es el real\./)).toBeTruthy()
    expect(screen.getByText(/No la borramos: corrígela y la revisamos de nuevo\./)).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Escríbenos' }).getAttribute('href')).toBe('/app/ayuda')
  })

  it('CORREGIR instead of VER NÚMEROS opens Editar; no status chip; no numbers for it', () => {
    setup([held('H')])
    expect(screen.getByRole('link', { name: 'Corregir' }).getAttribute('href')).toBe('/app/listings/H/edit')
    expect(screen.queryByRole('link', { name: 'Ver números' })).toBeNull()
    expect(screen.queryByRole('button', { name: /^Estado:/ })).toBeNull()
    expect(document.querySelector('[data-num]')).toBeNull()
    expect(document.body.textContent).not.toMatch(/Pausada/)
  })

  it('nothing is red', () => {
    setup([held('H', 'spam')], ready([]))
    expect(document.body.innerHTML).not.toMatch(/alert|text-red|bg-red|danger/)
  })

  it('reason «other»: no reason sentence, the rest as drawn', () => {
    setup([held('H', 'other')])
    expect(screen.getByText(HELD_WORDS.title)).toBeTruthy()
    expect(screen.getByText(/No la borramos/)).toBeTruthy()
  })

  it('switch off: the row as built (its status chip), no En revisión', () => {
    sw.on.delete('webConceptAlign')
    setup([held('H')])
    expect(screen.queryByText(HELD_WORDS.pill)).toBeNull()
    expect(screen.getByRole('button', { name: /^Estado:/ })).toBeTruthy()
  })
})

describe('the photo of a held listing', () => {
  it('is shown in grey', () => {
    media.wide = true
    sw.on.add('webConceptAlign')
    setup([item('H', { status: 'deactivated', moderationHold: { reason: 'spam' } } as Partial<Listing>, { media: { photoKeys: ['property-photos/h/1.webp'] } } as Partial<Property>)])
    expect(document.querySelector('img')!.className).toMatch(/grayscale/)
  })
})
