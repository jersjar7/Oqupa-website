// @vitest-environment jsdom
// PUB-23 — Mis propiedades on a shared house (concept w-misprops «Confirmada
// hace 3 días»; the shared status menu of board b-w-status-notif: «Solo tu
// oferta…», «Avisamos a los otros que la ofrecen»; the app's «Lo ofrecen 2»),
// and the «¿Sigue disponible?» email's SÍ / NO links landing here.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { ToastProvider } from '@/app/components/ui/Toast'

const sw = vi.hoisted(() => ({ on: new Set(['listingAvailability', 'shareKit', 'papelera', 'sharedHouses']) }))
vi.mock('@/lib/capabilitySwitches', () => ({ useCapabilitySwitch: (n: string) => sw.on.has(n) }))
vi.mock('@/hooks/useMediaQuery', () => ({ useMediaQuery: () => true }))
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
const houses = vi.hoisted(() => ({ map: new Map<string, unknown>() }))
// The real hook reads houses only while the sharedHouses switch is on (useSharedHouses.ts).
vi.mock('../useSharedHouses', () => ({ useSharedHouses: () => (sw.on.has('sharedHouses') ? houses.map : new Map()) }))
const pending = vi.hoisted(() => ({ id: null as string | null }))
vi.mock('../usePendingCheck', () => ({ usePendingCheck: () => pending.id }))
const profiles = vi.hoisted(() => ({ get: vi.fn() }))
vi.mock('@/app/features/companyPages/services/publicPagesService', () => ({ publicPagesService: { getProfiles: (...a: unknown[]) => profiles.get(...a) } }))
const ans = vi.hoisted(() => ({ fn: vi.fn() }))
vi.mock('../sharedCheckService', () => ({ answerSharedCheck: (...a: unknown[]) => ans.fn(...a) }))
vi.mock('@/app/features/boost/components/BoostPurchaseFlow', () => ({
  default: ({ children }: { children: (open: () => void) => React.ReactNode }) => <>{children(() => {})}</>,
}))
vi.mock('@/app/features/share/ShareWindow', () => ({ default: () => null }))
vi.mock('@/components/ShareFormatModal', () => ({ default: () => null }))
vi.mock('@/app/features/dashboard/components/CloseSurveyModal', () => ({ default: () => null }))
vi.mock('@/app/features/papelera/components/QuitarDialog', () => ({ default: () => null }))

// PUB-41: the owner's states come from the server; none here.
vi.mock('@/app/features/sharedHouseOwner/useOwnerHouseStates', () => ({ OWNER_HOUSE_KEY: 'ownerHouse', useOwnerHouseStates: () => new Map(), mayHaveOwnerState: () => false }))
import OwnerListingsTable, { type Item } from '../OwnerListingsTable'
import type { AnalyticsState } from '@/app/features/analytics/useOwnerAnalytics'
import type { OwnerAnalytics } from '@/app/features/analytics/types'
import type { Listing } from '@/types/listing'
import type { Property } from '@/types/property'

const DAY = 86400000
const LINK = `${'a'.repeat(20)}.${'b'.repeat(32)}`

function item(id: string, l: Partial<Listing> = {}, p: Partial<Property> = {}): Item {
  return {
    listing: {
      id, propertyId: `P${id}`, ownerId: 'me', status: 'active', version: 5, isBoosted: false,
      price: { amount: 96000, currency: 'USD' }, wantsRealtorHelp: false, currentClaimsCount: 0,
      createdAt: new Date(Date.now() - 40 * DAY), publishedAt: new Date(Date.now() - 40 * DAY), ...l,
    } as unknown as Listing,
    property: {
      operationType: 'venta', propertyType: 'casa', location: { distrito: 'Castilla', urbanizacion: 'Miraflores' },
      specs: {}, media: { photoKeys: [] }, ...p,
    } as unknown as Property,
  }
}
const ready: AnalyticsState = { status: 'ready', refreshing: false, data: { listings: [] } as unknown as OwnerAnalytics }

let lastSearch = ''
function Spy() { lastSearch = useLocation().search; return null }

function setup(items: Item[], url = '/app/listings') {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <ToastProvider>
        <Routes>
          <Route path="/app/listings" element={<><OwnerListingsTable items={items} analytics={ready} period="30" /><Spy /></>} />
        </Routes>
      </ToastProvider>
    </MemoryRouter>,
  )
}

const shared = (n = 2, side: 'venta' | 'alquiler' = 'venta') => ({ summary: { [side]: { onPinCount: n } } })

beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) { this.setAttribute('open', '') }
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) { this.removeAttribute('open') }
  sw.on = new Set(['listingAvailability', 'shareKit', 'papelera', 'sharedHouses'])
  houses.map = new Map([['H1', shared(2)]])
  svc.run.mockReset()
  ans.fn.mockReset()
  pending.id = null
  profiles.get.mockReset().mockResolvedValue(new Map([['miguel', { slug: 'miguel-castro' }]]))
  lastSearch = ''
})

describe('the lines of a shared house', () => {
  it('«Lo ofrecen 2» and «Confirmada hace 3 días» under the chip of a shared offer', () => {
    setup([item('A', { houseId: 'H1', availabilityConfirmedAt: new Date(Date.now() - 3 * DAY) } as Partial<Listing>)])
    const cell = screen.getByRole('button', { name: 'Estado: Disponible' }).closest('td')!
    expect(within(cell).getByText('Lo ofrecen 2')).toBeTruthy()
    expect(within(cell).getByText('Confirmada hace 3 días')).toBeTruthy()
  })

  it('a departamento: «Confirmado»; a rental counts the rentals', () => {
    houses.map = new Map([['H1', { summary: { venta: { onPinCount: 4 }, alquiler: { onPinCount: 3 } } }]])
    setup([item('A', { houseId: 'H1', availabilityConfirmedAt: new Date() } as Partial<Listing>, { operationType: 'alquiler', propertyType: 'departamento' } as Partial<Property>)])
    expect(screen.getByText('Lo ofrecen 3')).toBeTruthy()
    expect(screen.getByText('Confirmado hoy')).toBeTruthy()
  })

  it('a house of her own (one offer), no house, or the switch off: no shared lines', () => {
    houses.map = new Map([['H1', shared(1)]])
    setup([item('A', { houseId: 'H1' } as Partial<Listing>), item('B')])
    expect(screen.queryByText(/Lo ofrecen/)).toBeNull()
    expect(screen.queryByText(/Confirmad/)).toBeNull()
  })

  it('switch sharedHouses off: no shared lines even on a shared house', () => {
    sw.on.delete('sharedHouses')
    setup([item('A', { houseId: 'H1' } as Partial<Listing>)])
    expect(screen.queryByText(/Lo ofrecen/)).toBeNull()
  })

  it('a paused or closed offer shows no «Confirmada»', () => {
    setup([item('A', { houseId: 'H1', status: 'deactivated' } as Partial<Listing>)])
    expect(screen.queryByText(/Confirmad/)).toBeNull()
  })
})

describe('the status menu on a shared house', () => {
  it('says what touches only her offer, and that the others are told when it closes', () => {
    setup([item('A', { houseId: 'H1' } as Partial<Listing>)])
    fireEvent.click(screen.getByRole('button', { name: 'Estado: Disponible' }))
    const menu = screen.getByRole('menu')
    expect(within(menu).getByText('Solo tu oferta: sin contactos nuevos')).toBeTruthy()
    expect(within(menu).getByText('Solo tu oferta deja de verse')).toBeTruthy()
    expect(within(menu).getByText('Deja de recibir contactos. Avisamos a los otros que la ofrecen')).toBeTruthy()
  })

  it('Vendida asks first, and says the others are told and it can be undone for 3 days', () => {
    setup([item('A', { houseId: 'H1' } as Partial<Listing>)])
    fireEvent.click(screen.getByRole('button', { name: 'Estado: Disponible' }))
    fireEvent.click(within(screen.getByRole('menu')).getByRole('menuitemradio', { name: /^Vendida/ }))
    const d = screen.getByRole('alertdialog')
    expect(d.textContent).toContain('Avisamos a los otros que la ofrecen.')
    expect(d.textContent).toContain('Puedes deshacerlo aquí durante 3 días.')
  })

  it('choosing Disponible again confirms it: «sigue disponible» to the server, then «Confirmada hoy»', async () => {
    ans.fn.mockResolvedValue({ ok: true })
    setup([item('A', { houseId: 'H1', availabilityConfirmedAt: new Date(Date.now() - 20 * DAY) } as Partial<Listing>)])
    fireEvent.click(screen.getByRole('button', { name: 'Estado: Disponible' }))
    fireEvent.click(within(screen.getByRole('menu')).getByRole('menuitemradio', { name: /^Disponible/ }))
    await waitFor(() => expect(ans.fn).toHaveBeenCalledTimes(1))
    expect(ans.fn.mock.calls[0]![0]).toMatchObject({ listingId: 'A', uid: 'me', accountKey: 'me' })
    expect(ans.fn.mock.calls[0]![0].link).toBeUndefined()
    expect(await screen.findByText('Confirmada hoy', { selector: '[role=status] *, [role=status]' })).toBeTruthy()
    expect(svc.run).not.toHaveBeenCalled()
  })

  it('not shared: choosing the same status does nothing, as before', () => {
    setup([item('A')])
    fireEvent.click(screen.getByRole('button', { name: 'Estado: Disponible' }))
    fireEvent.click(within(screen.getByRole('menu')).getByRole('menuitemradio', { name: /^Disponible/ }))
    expect(ans.fn).not.toHaveBeenCalled()
    expect(svc.run).not.toHaveBeenCalled()
  })
})

describe('the email\'s links', () => {
  it('SÍ: answered once for the signed-in person, with the link; the address is cleaned', async () => {
    ans.fn.mockResolvedValue({ ok: true })
    setup([item('A', { houseId: 'H1' } as Partial<Listing>)], `/app/listings?sigue=${LINK}&estado=A`)
    await waitFor(() => expect(ans.fn).toHaveBeenCalledTimes(1))
    expect(ans.fn.mock.calls[0]![0]).toMatchObject({ listingId: 'A', uid: 'me', link: LINK })
    expect(await screen.findByText('Confirmada hoy', { selector: '[role=status] *, [role=status]' })).toBeTruthy()
    await waitFor(() => expect(lastSearch).toBe(''))
  })

  it('SÍ: the token leaves the address bar before the server answers', async () => {
    let release: (v: { ok: true }) => void = () => {}
    ans.fn.mockReturnValue(new Promise((r) => { release = r }))
    setup([item('A', { houseId: 'H1' } as Partial<Listing>)], `/app/listings?sigue=${LINK}&estado=A`)
    await waitFor(() => expect(ans.fn).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(lastSearch).toBe(''))
    release({ ok: true })
    expect(await screen.findByText('Confirmada hoy', { selector: '[role=status] *, [role=status]' })).toBeTruthy()
  })

  it('SÍ refused (expired): the server\'s sentence, and the status menu opens to choose', async () => {
    ans.fn.mockResolvedValue({ ok: false, message: 'Este enlace venció. Elige el estado de tu propiedad aquí.' })
    setup([item('A', { houseId: 'H1' } as Partial<Listing>)], `/app/listings?sigue=${LINK}&estado=A`)
    expect(await screen.findByText('Este enlace venció. Elige el estado de tu propiedad aquí.')).toBeTruthy()
    expect(await screen.findByRole('menu')).toBeTruthy()
  })

  it('NO: opens that row\'s status menu; nothing is sent', async () => {
    setup([item('A', { houseId: 'H1' } as Partial<Listing>), item('B', { houseId: 'H1' } as Partial<Listing>)], '/app/listings?estado=B')
    const menu = await screen.findByRole('menu')
    expect(menu).toBeTruthy()
    const rowB = screen.getAllByRole('button', { name: 'Estado: Disponible' })[1]!
    expect(rowB.getAttribute('aria-expanded')).toBe('true')
    expect(ans.fn).not.toHaveBeenCalled()
    expect(svc.run).not.toHaveBeenCalled()
  })

  it('a link for a listing that is not hers here: says so, sends nothing', async () => {
    setup([item('A', { houseId: 'H1' } as Partial<Listing>)], `/app/listings?sigue=${LINK}&estado=ZZZ`)
    expect(await screen.findByText('Este enlace es de otra cuenta. Entra con la cuenta que recibió el correo.')).toBeTruthy()
    expect(ans.fn).not.toHaveBeenCalled()
  })

  it('a made-up SÍ link: refused on the page, nothing sent, the menu opens', async () => {
    setup([item('A', { houseId: 'H1' } as Partial<Listing>)], '/app/listings?sigue=nope&estado=A')
    expect(await screen.findByText('Este enlace no es válido. Elige el estado de tu propiedad aquí.')).toBeTruthy()
    expect(ans.fn).not.toHaveBeenCalled()
    expect(await screen.findByRole('menu')).toBeTruthy()
  })
})

describe('the email\'s links, when the rows arrive after the page opens (go-live proof)', () => {
  function setupLate(url: string) {
    const ui = (items: Item[]) => (
      <MemoryRouter initialEntries={[url]}>
        <ToastProvider>
          <Routes>
            <Route path="/app/listings" element={<><OwnerListingsTable items={items} analytics={ready} period="30" /><Spy /></>} />
          </Routes>
        </ToastProvider>
      </MemoryRouter>
    )
    const r = render(ui([]))
    return { later: (items: Item[]) => r.rerender(ui(items)) }
  }

  it('NO: waits for the rows, then opens that row\'s status menu once, with no «otra cuenta» message', async () => {
    const { later } = setupLate('/app/listings?estado=A')
    expect(screen.queryByText(/otra cuenta/)).toBeNull()
    later([item('A', { houseId: 'H1' } as Partial<Listing>)])
    expect(await screen.findByRole('menu')).toBeTruthy()
    expect(screen.queryByText(/otra cuenta/)).toBeNull()
    await waitFor(() => expect(lastSearch).toBe(''))
  })

  it('SÍ: waits for the rows, then answers once', async () => {
    ans.fn.mockResolvedValue({ ok: true })
    const { later } = setupLate(`/app/listings?sigue=${LINK}&estado=A`)
    expect(ans.fn).not.toHaveBeenCalled()
    later([item('A', { houseId: 'H1' } as Partial<Listing>)])
    await waitFor(() => expect(ans.fn).toHaveBeenCalledTimes(1))
  })
})

const MIGUEL = { kind: 'asesor' as const, name: 'Miguel Castro', short: 'Miguel', line: 'Asesor independiente · US$ 99,000', uid: 'miguel', inmId: null }
const withOthers = () => ({
  summary: { venta: { onPinCount: 2 } },
  offers: { A: { operationType: 'venta', onPin: true, publishedAt: 1 }, M: { operationType: 'venta', onPin: true, publishedAt: 2 } },
  offerers: { M: MIGUEL },
})

describe('PUB-21b (E18, E19): «Lo ofrecen 2 · Miguel y tú» and «Quiénes la ofrecen»', () => {
  it('names the others under the chip; the link opens who offers it, each with a price and «Ver perfil»', async () => {
    houses.map = new Map([['H1', withOthers()]])
    setup([item('A', { houseId: 'H1', role: 'owner' } as Partial<Listing>)])
    fireEvent.click(screen.getByRole('button', { name: 'Miguel y tú' }))
    const d = screen.getByRole('dialog', { name: 'Lo ofrecen 2' })
    expect(d.textContent).toContain('Tu casa en Castilla')
    expect(d.textContent).toContain('Dueño directo · US$ 96,000')
    expect(d.textContent).toContain('Miguel Castro')
    expect(d.textContent).toContain('Asesor independiente · US$ 99,000')
    expect(d.textContent).toContain('Cada uno con sus fotos y su precio. El comprador elige con quién hablar.')
    const link = await within(d).findByRole('link', { name: 'Ver perfil de Miguel Castro' })
    expect(link.getAttribute('href')).toBe('/a/miguel-castro')
    // The confirmed owner's word has no server yet: never a dead button.
    expect(d.textContent).not.toMatch(/no me representa/i)
  })
  it('the others not readable: «Lo ofrecen 2» alone, as before', () => {
    houses.map = new Map([['H1', { ...withOthers(), offerers: {} }]])
    setup([item('A', { houseId: 'H1' } as Partial<Listing>)])
    expect(screen.getByText('Lo ofrecen 2')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /y tú/ })).toBeNull()
  })
})

describe('PUB-21b (E18): the «¿Sigue disponible?» card', () => {
  it('above the table for the offer whose question waits: its place, price and «Lo ofrecen 2»', () => {
    pending.id = 'A'
    setup([item('A', { houseId: 'H1' } as Partial<Listing>), item('B')])
    const card = screen.getByRole('region', { name: '¿Sigue disponible?' })
    expect(card.textContent).toContain('Casa en Castilla · US$ 96,000 · Lo\u00a0ofrecen\u00a02')
    expect(card.textContent).toContain('Si no respondes dos veces seguidas, tu oferta sale de esta casa. Con NO, eliges el nuevo estado.')
  })
  it('SÍ, SIGUE DISPONIBLE answers it for her account; the card goes and «Confirmada hoy»', async () => {
    pending.id = 'A'
    ans.fn.mockResolvedValue({ ok: true })
    setup([item('A', { houseId: 'H1' } as Partial<Listing>)])
    fireEvent.click(screen.getByRole('button', { name: 'Sí, sigue disponible' }))
    await waitFor(() => expect(ans.fn).toHaveBeenCalledWith({ listingId: 'A', uid: 'me', accountKey: 'me' }))
    await waitFor(() => expect(screen.queryByRole('region', { name: '¿Sigue disponible?' })).toBeNull())
    expect(await screen.findByText('Confirmada hoy')).toBeTruthy()
  })
  it('a refused answer: the server\'s words, and the card stays', async () => {
    pending.id = 'A'
    ans.fn.mockResolvedValue({ ok: false, message: 'No pudimos guardar tu respuesta. Vuelve a intentarlo.' })
    setup([item('A', { houseId: 'H1' } as Partial<Listing>)])
    fireEvent.click(screen.getByRole('button', { name: 'Sí, sigue disponible' }))
    expect(await screen.findByText('No pudimos guardar tu respuesta. Vuelve a intentarlo.')).toBeTruthy()
    expect(screen.getByRole('region', { name: '¿Sigue disponible?' })).toBeTruthy()
  })
  it('NO, YA NO opens that row\'s status menu; nothing is sent', () => {
    pending.id = 'A'
    setup([item('A', { houseId: 'H1' } as Partial<Listing>)])
    fireEvent.click(screen.getByRole('button', { name: 'No, ya no' }))
    expect(screen.getByRole('menu')).toBeTruthy()
    expect(ans.fn).not.toHaveBeenCalled()
    expect(svc.run).not.toHaveBeenCalled()
  })
  it('no question waiting: no card', () => {
    setup([item('A', { houseId: 'H1' } as Partial<Listing>)])
    expect(screen.queryByRole('region', { name: '¿Sigue disponible?' })).toBeNull()
  })
})
