// @vitest-environment jsdom
// VAR-13 — shared houses at phone width (m-w-offerers, m-w-reportar, m-w-reportar-mine-ios, m-w-pubdup). Checked by the
// outcome a phone person sees: Lo ofrecen 2 with each price and WhatsApp, a report from the phone reaches the report
// service for the chosen offer, «¿Es tu propiedad?» is one page whose claim carries `shown`, and the join screen shows
// the drawn card. Switch off, every screen is as DISC-27 / DISC-37 / PUB-21 built it.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within, cleanup } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import type { Offerer } from '@/app/features/listings/detail/listingPageWords'
import { mapListing } from '@/lib/map/__tests__/mapListingFixture'
import type { Listing } from '@/types/listing'

const h = vi.hoisted(() => ({
  auth: { firebaseUser: { uid: 'owner' } as unknown, user: { name: 'Carmen Silva' } },
  switches: {} as Record<string, boolean>,
  phone: true,
  report: vi.fn(async (_i: unknown) => {}),
  claim: vi.fn(),
}))
vi.mock('@/stores/authStore', () => ({ useAuthStore: (sel?: (s: unknown) => unknown) => (sel ? sel(h.auth) : h.auth) }))
vi.mock('@/lib/capabilitySwitches', () => ({ useCapabilitySwitch: (n: string) => h.switches[n] === true }))
vi.mock('@/app/components/shell/phoneShell', () => ({ usePhoneWidth: () => h.phone }))
vi.mock('@/app/features/blocking/blockedOwnersStore', async (orig) => ({
  ...(await orig<typeof import('@/app/features/blocking/blockedOwnersStore')>()),
  useBlockedOwners: () => ({ uid: null, owners: [], ids: new Set<string>(), ready: false, failed: false }),
}))
vi.mock('@/services/reportService', () => ({ reportService: { reportListing: h.report } }))
vi.mock('@/app/features/listings/reportBlock/ownerClaimService', () => ({ claimOwnProperty: h.claim }))
vi.mock('@/app/features/companyPages/components/QrCode', () => ({ default: () => <div /> }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const { default: ListingMoreMenu } = await import('@/app/features/listings/reportBlock/ListingMoreMenu')
const { HouseOffersSheet, offerRowsOf } = await import('../HouseOfferers')
const { HouseMatchCard } = await import('@/app/features/publicar/sharedHouse/CasaYaEnOqupa')
const { placeLines } = await import('../phoneSharedHouses')

beforeEach(() => {
  vi.clearAllMocks()
  localStorage.clear()
  h.auth = { firebaseUser: { uid: 'owner' }, user: { name: 'Carmen Silva' } }
  h.switches = { webSharedReport: true, ownerClaim: true, accountBlocks: false, phoneSharedHouses: true }
  h.phone = true
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) { this.setAttribute('open', '') }
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) { this.removeAttribute('open') }
})
afterEach(cleanup)

const lucia: Offerer = { kind: 'asesor', name: 'Lucía Paredes', photoKey: null, handledBy: null }
const direct: Offerer = { kind: 'owner', name: 'Dueño directo', photoKey: null, handledBy: null }
const L = (id: string, ownerId: string) => ({ id, ownerId, ownerDisplayName: null, operationType: 'venta' as const })
const TWO = [{ listing: L('L1', 'lucia'), offerer: lucia }, { listing: L('L2', 'rosa'), offerer: direct }]
const renderMenu = () => render(
  <MemoryRouter>
    <ListingMoreMenu listing={TWO[0]!.listing} offerer={lucia} offers={TWO} point={null} place="Casa en Los Ejidos · Calle Los Robles" />
  </MemoryRouter>,
)
const openMenu = () => fireEvent.click(screen.getByRole('button', { name: 'Más opciones' }))

describe('Lo ofrecen 2 (m-w-offerers)', () => {
  const offer = (id: string, p: Partial<Listing>): Listing => ({ ...mapListing({ id }).listing, ...p })
  const rows = offerRowsOf([
    offer('a', { role: 'realtor', ownerDisplayName: 'Lucía Paredes', price: { amount: 185000, currency: 'USD' } }),
    offer('b', { role: 'owner', price: { amount: 182000, currency: 'USD' } }),
  ], null)

  it('shows each offer with its own price and its WhatsApp, with a grab bar and no visible ×', () => {
    render(<HouseOffersSheet open onClose={() => {}} rows={rows} onContact={() => {}} busyId={null} />)
    const sheet = screen.getByRole('dialog', { name: 'Lo ofrecen 2' })
    expect(sheet.textContent).toContain('US$ 185,000')
    expect(sheet.textContent).toContain('US$ 182,000')
    expect(within(sheet).getAllByRole('button', { name: /WhatsApp/ })).toHaveLength(2)
    expect(sheet.querySelector('[data-grabber]')).toBeTruthy()
    expect(within(sheet).getByRole('button', { name: /cerrar/i }).className).toContain('sr-only')
  })

  it('switch off: the sheet is as DISC-37 built it (no grab bar, a visible ×)', () => {
    h.switches.phoneSharedHouses = false
    render(<HouseOffersSheet open onClose={() => {}} rows={rows} onContact={() => {}} busyId={null} />)
    const sheet = screen.getByRole('dialog', { name: 'Lo ofrecen 2' })
    expect(sheet.querySelector('[data-grabber]')).toBeNull()
    expect(within(sheet).getByRole('button', { name: /cerrar/i }).className).not.toContain('sr-only')
  })
})

describe('Reportar from a phone (m-w-reportar)', () => {
  const openReport = () => { openMenu(); fireEvent.click(screen.getByRole('menuitem', { name: 'Reportar' })) }

  it('asks whom first and the report reaches the service for the chosen offer', async () => {
    h.auth = { firebaseUser: { uid: 'visitor' }, user: { name: 'Visitante' } }
    renderMenu()
    openReport()
    expect(screen.getByText('¿A quién reportas?')).toBeTruthy()
    fireEvent.click(screen.getByRole('radio', { name: /Dueño directo/ }))
    fireEvent.click(screen.getByRole('radio', { name: 'Las fotos no son de esta propiedad' }))
    fireEvent.click(screen.getByRole('button', { name: 'Enviar reporte' }))
    await waitFor(() => expect(h.report).toHaveBeenCalledWith({ listingId: 'L2', ownerUserId: 'rosa', reason: 'Fotos inapropiadas' }))
    await waitFor(() => expect(screen.getByText('Gracias, lo revisamos')).toBeTruthy())
  })

  it('the owner link has no arrow on a phone and keeps it on the old screen', () => {
    renderMenu()
    openReport()
    expect(screen.getByRole('button', { name: 'Esta es mi propiedad' })).toBeTruthy()
    cleanup()
    h.switches.phoneSharedHouses = false
    renderMenu()
    openReport()
    expect(screen.getByRole('button', { name: 'Esta es mi propiedad →' })).toBeTruthy()
  })
})

describe('Esta es mi propiedad as one page (m-w-reportar-mine-ios)', () => {
  const openMine = () => { openMenu(); fireEvent.click(screen.getByRole('menuitem', { name: 'Es mi propiedad' })) }

  it('is a full page with a back arrow and the house card, and the claim still carries what the page showed', async () => {
    h.claim.mockResolvedValue({ ok: true, reviewing: 1, authorised: 0, identity: 'needed' })
    h.auth = { firebaseUser: { uid: 'carmen' }, user: { name: 'Carmen Silva' } }
    renderMenu()
    openMine()
    const page = document.querySelector('[data-owner-claim-page]') as HTMLElement
    expect(page).toBeTruthy()
    expect(within(page).getByRole('heading', { name: '¿Es tu propiedad?' })).toBeTruthy()
    expect(within(page).getByText('Casa en Los Ejidos')).toBeTruthy()
    expect(within(page).getByText('Calle Los Robles')).toBeTruthy()
    expect(within(page).queryByRole('button', { name: 'Cancelar' })).toBeNull()
    fireEvent.click(within(page).getByRole('button', { name: 'No los autoricé' }))
    await waitFor(() => expect(h.claim).toHaveBeenCalledWith({ listingId: 'L1', authorised: [], shown: ['L1', 'L2'] }))
    await waitFor(() => expect(within(page).getByRole('button', { name: 'Confirmar con mi DNI' })).toBeTruthy())
    fireEvent.click(within(page).getByRole('button', { name: 'Atrás' }))
    expect(document.querySelector('[data-owner-claim-page]')).toBeNull()
  })

  it('on a computer, or with the switch off, it is the window as before', () => {
    h.phone = false
    renderMenu()
    openMine()
    expect(document.querySelector('[data-owner-claim-page]')).toBeNull()
    expect(screen.getByRole('button', { name: 'Cancelar' })).toBeTruthy()
  })
})

describe('Ya está en Oqupa (m-w-pubdup)', () => {
  const match = {
    houseId: 'h', leadPhoto: null, distrito: 'Los Ejidos', reasons: ['fotos', 'lugar', 'metros'] as ('fotos' | 'lugar' | 'metros')[],
    offers: { venta: { onPinCount: 2, minPrice: { amount: 182000, currency: 'USD' as const } }, alquiler: null }, yours: false,
  }
  const card = () => render(<HouseMatchCard match={match} view={{ leadPhotoHashes: [], bedrooms: 4, areaM2: 240, rows: [] }} typeWord="Casa" deal="venta" why="Coinciden algunas de tus fotos" />)

  it('a phone sees the drawn card: «Lo ofrecen 2» on the photo and the metres', () => {
    const { container } = card()
    expect(container.querySelector('article')!.className).toContain('flex-col')
    expect(screen.getByText(/Lo ofrecen 2/).closest('span[class*="absolute"]')!.className).not.toContain('hidden')
    expect(container.textContent).toContain('240\u00a0m²')
  })

  it('switch off: the small side photo as PUB-21 built it', () => {
    h.switches.phoneSharedHouses = false
    const { container } = card()
    expect(container.querySelector('article')!.className).not.toContain('flex-col')
    expect(screen.getByText(/Lo ofrecen 2/).closest('span[class*="absolute"]')!.className).toContain('hidden')
  })
})

describe('placeLines', () => {
  it('splits the place into the card\'s two lines', () => {
    expect(placeLines('Casa en Los Ejidos · Calle Los Robles')).toEqual({ title: 'Casa en Los Ejidos', sub: 'Calle Los Robles' })
    expect(placeLines('Casa')).toEqual({ title: 'Casa', sub: null })
    expect(placeLines(null)).toBeNull()
  })
})
