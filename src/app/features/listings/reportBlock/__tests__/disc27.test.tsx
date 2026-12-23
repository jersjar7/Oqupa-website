// @vitest-environment jsdom
// DISC-27 — Reportar asks whom first (w-report) and «¿Es tu propiedad?» (w-report-mine), through the ⋯ menu.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import type { Offerer } from '@/app/features/listings/detail/listingPageWords'

const h = vi.hoisted(() => ({
  auth: { firebaseUser: { uid: 'owner' } as unknown, user: { name: 'Carmen Silva' } },
  switches: { webSharedReport: true, ownerClaim: true, accountBlocks: false } as Record<string, boolean>,
  report: vi.fn(async (_i: unknown) => {}),
  claim: vi.fn(),
  start: vi.fn(),
  read: vi.fn(),
}))
vi.mock('@/stores/authStore', () => ({
  useAuthStore: (sel?: (s: unknown) => unknown) => (sel ? sel(h.auth) : h.auth),
}))
vi.mock('@/lib/capabilitySwitches', () => ({ useCapabilitySwitch: (n: string) => h.switches[n] === true }))
vi.mock('@/app/features/blocking/blockedOwnersStore', async (orig) => ({
  ...(await orig<typeof import('@/app/features/blocking/blockedOwnersStore')>()),
  useBlockedOwners: () => ({ uid: null, owners: [], ids: new Set<string>(), ready: false, failed: false }),
}))
vi.mock('@/services/reportService', () => ({ reportService: { reportListing: h.report } }))
vi.mock('../ownerClaimService', () => ({ claimOwnProperty: h.claim }))
vi.mock('@/app/features/identityCheck/identityCheckService', async (orig) => ({
  ...(await orig<typeof import('@/app/features/identityCheck/identityCheckService')>()),
  startOwnerTakedownCheck: h.start,
  readCheck: h.read,
}))
vi.mock('@/app/features/companyPages/components/QrCode', () => ({ default: () => <div data-testid="qr" /> }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const { default: ListingMoreMenu } = await import('../ListingMoreMenu')

const lucia: Offerer = { kind: 'asesor', name: 'Lucía Paredes', photoKey: null, handledBy: null }
const ana: Offerer = { kind: 'asesor', name: 'Ana Lucía Ruiz', photoKey: null, handledBy: null }
const direct: Offerer = { kind: 'owner', name: 'Dueño directo', photoKey: null, handledBy: null }
const L = (id: string, ownerId: string) => ({ id, ownerId, ownerDisplayName: null, operationType: 'venta' as const })
const THREE = [
  { listing: L('L1', 'lucia'), offerer: lucia },
  { listing: L('L2', 'ana'), offerer: ana },
  { listing: L('L3', 'rosa'), offerer: direct },
]

function renderMenu(offers = THREE) {
  return render(
    <MemoryRouter>
      <ListingMoreMenu listing={offers[0]!.listing} offerer={offers[0]!.offerer} offers={offers} point={null} place="Casa en Los Ejidos · Calle Los Robles" />
    </MemoryRouter>,
  )
}
const openMenu = () => fireEvent.click(screen.getByRole('button', { name: 'Más opciones' }))
const send = () => screen.getByRole('button', { name: 'Enviar reporte' })
const off = (b: HTMLElement) => b.getAttribute('aria-disabled') === 'true'

beforeEach(() => {
  vi.clearAllMocks()
  localStorage.clear()
  h.auth = { firebaseUser: { uid: 'owner' }, user: { name: 'Carmen Silva' } }
  h.switches = { webSharedReport: true, ownerClaim: true, accountBlocks: false }
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) { this.setAttribute('open', '') }
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) { this.removeAttribute('open') }
})

describe('Reportar asks whom first (w-report)', () => {
  const openReport = () => { openMenu(); fireEvent.click(screen.getByRole('menuitem', { name: 'Reportar' })) }

  it('preselects nothing and keeps Enviar off until a person and a reason are chosen', () => {
    renderMenu()
    openReport()
    expect(screen.getByText('¿A quién reportas?')).toBeTruthy()
    expect(screen.getAllByRole('radio').every((r) => r.getAttribute('aria-checked') === 'false')).toBe(true)
    expect(off(send())).toBe(true)
    fireEvent.click(screen.getByRole('radio', { name: /Me pidieron dinero por adelantado/ }))
    expect(off(send())).toBe(true) // a reason alone is not enough
    fireEvent.click(screen.getByRole('radio', { name: /Lucía Paredes/ }))
    expect(off(send())).toBe(false)
  })

  it('has the five drawn reasons and a chip per offerer', () => {
    renderMenu()
    openReport()
    expect(screen.getByRole('radio', { name: /Ana Lucía Ruiz/ })).toBeTruthy()
    expect(screen.getByRole('radio', { name: /Dueño directo/ })).toBeTruthy()
    for (const r of ['Ya se vendió o alquiló', 'El precio o los datos son falsos', 'Las fotos no son de esta propiedad', 'Me pidieron dinero por adelantado', 'Otro motivo']) {
      expect(screen.getByRole('radio', { name: r })).toBeTruthy()
    }
  })

  it('reports the chosen offer, not the page\'s: its listing and its publisher', async () => {
    renderMenu()
    openReport()
    fireEvent.click(screen.getByRole('radio', { name: /Ana Lucía Ruiz/ }))
    fireEvent.click(screen.getByRole('radio', { name: 'Ya se vendió o alquiló' }))
    fireEvent.click(send())
    await waitFor(() => expect(h.report).toHaveBeenCalledTimes(1))
    expect(h.report).toHaveBeenCalledWith({ listingId: 'L2', ownerUserId: 'ana', reason: 'Propiedad no existe' })
    await waitFor(() => expect(screen.getByText('Gracias, lo revisamos')).toBeTruthy())
  })

  it('an offer already reported leaves the chips; the others can still be reported', async () => {
    renderMenu()
    openReport()
    fireEvent.click(screen.getByRole('radio', { name: /Lucía Paredes/ }))
    fireEvent.click(screen.getByRole('radio', { name: 'Otro motivo' }))
    fireEvent.click(send())
    await waitFor(() => expect(screen.getByText('Gracias, lo revisamos')).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: 'Listo' }))
    openReport()
    expect(screen.queryByRole('radio', { name: /Lucía Paredes/ })).toBeNull()
    expect(screen.getByRole('radio', { name: /Ana Lucía Ruiz/ })).toBeTruthy()
  })

  it('a house with one offer has no one to choose: the reason alone sends', async () => {
    renderMenu([THREE[0]!])
    openReport()
    expect(screen.queryByText('¿A quién reportas?')).toBeNull()
    fireEvent.click(screen.getByRole('radio', { name: 'Otro motivo' }))
    fireEvent.click(send())
    await waitFor(() => expect(h.report).toHaveBeenCalledWith({ listingId: 'L1', ownerUserId: 'lucia', reason: 'Otro' }))
  })

  it('with the switch off it is the one-tap list as before', () => {
    h.switches.webSharedReport = false
    renderMenu()
    openReport()
    expect(screen.queryByText('¿A quién reportas?')).toBeNull()
    expect(screen.getByRole('button', { name: 'Información incorrecta' })).toBeTruthy()
  })

  it('the owner\'s link shows with an account and the server switch on, and not otherwise', () => {
    renderMenu()
    openReport()
    expect(screen.getByText(/Esta es mi propiedad/)).toBeTruthy()
  })

  it('a visitor and an off server switch get no owner link and no row', () => {
    h.auth = { firebaseUser: null, user: { name: '' } }
    renderMenu()
    openMenu()
    expect(screen.queryByRole('menuitem', { name: 'Es mi propiedad' })).toBeNull()
    fireEvent.click(screen.getByRole('menuitem', { name: 'Reportar' }))
    expect(screen.queryByText(/Esta es mi propiedad/)).toBeNull()
  })

  it('the row «Es mi propiedad» is off with the server switch off', () => {
    h.switches.ownerClaim = false
    renderMenu()
    openMenu()
    expect(screen.queryByRole('menuitem', { name: 'Es mi propiedad' })).toBeNull()
  })
})

describe('¿Es tu propiedad? (w-report-mine)', () => {
  const openMine = () => { openMenu(); fireEvent.click(screen.getByRole('menuitem', { name: 'Es mi propiedad' })) }
  const mine = () => screen.getByRole('dialog', { name: '¿Es tu propiedad?' })

  it('names the place and lists everyone who offers the house, unticked', () => {
    renderMenu()
    openMine()
    expect(screen.getByText('Casa en Los Ejidos · Calle Los Robles')).toBeTruthy()
    expect(screen.getByText('1. Marca a quién autorizaste de los 3 que la ofrecen')).toBeTruthy()
    const boxes = within(mine()).getAllByRole('checkbox')
    expect(boxes).toHaveLength(3)
    expect(boxes.every((b) => b.getAttribute('aria-checked') === 'false')).toBe(true)
  })

  it('files the claim with the offers she ticked as authorised', async () => {
    h.claim.mockResolvedValue({ ok: true, reviewing: 2, authorised: 1, identity: 'needed' })
    renderMenu()
    openMine()
    fireEvent.click(within(mine()).getByRole('checkbox', { name: /Ana Lucía Ruiz/ }))
    fireEvent.click(screen.getByRole('button', { name: 'No los autoricé' }))
    await waitFor(() => expect(h.claim).toHaveBeenCalledWith({ listingId: 'L1', authorised: ['L2'], shown: ['L1', 'L2', 'L3'] }))
    // The DNI card now opens.
    await waitFor(() => expect(screen.getByRole('button', { name: 'Confirmar con mi DNI' })).toBeTruthy())
  })

  it('cannot claim a house she ticked entirely', () => {
    renderMenu()
    openMine()
    for (const b of within(mine()).getAllByRole('checkbox')) fireEvent.click(b)
    expect(off(screen.getByRole('button', { name: 'No los autoricé' }))).toBe(true)
  })

  it('never lists her own offer', () => {
    h.auth = { firebaseUser: { uid: 'ana' }, user: { name: 'Ana' } }
    renderMenu()
    openMine()
    expect(within(mine()).getAllByRole('checkbox')).toHaveLength(2)
    expect(within(mine()).queryByText('Ana Lucía Ruiz')).toBeNull()
  })

  it('shows only the server\'s own sentence when the claim fails and stays on the marks', async () => {
    h.claim.mockResolvedValue({ ok: false, message: 'Ya hiciste varios pedidos hoy. Escríbenos a admin@oqupa.com.' })
    renderMenu()
    openMine()
    fireEvent.click(screen.getByRole('button', { name: 'No los autoricé' }))
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('Ya hiciste varios pedidos hoy'))
    expect(screen.getByRole('button', { name: 'No los autoricé' })).toBeTruthy()
  })

  it('walks the DNI check: consent, then the phone, then the claim again so the offers move now', async () => {
    h.claim.mockResolvedValue({ ok: true, reviewing: 3, authorised: 0, identity: 'needed' })
    h.start.mockResolvedValue({ ok: true, checkId: 'c1', url: 'https://verify.didit.me/s/1' })
    h.read.mockResolvedValue({ ok: true, state: 'approved', final: true, outcome: 'approved', reviewRequested: false, canRequestReview: false })
    renderMenu()
    openMine()
    fireEvent.click(screen.getByRole('button', { name: 'No los autoricé' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Confirmar con mi DNI' }))
    expect(off(screen.getByRole('button', { name: 'Aceptar y continuar' }))).toBe(true)
    fireEvent.change(screen.getByLabelText('DNI'), { target: { value: '12345678' } })
    fireEvent.click(screen.getByRole('checkbox', { name: /Autorizo expresamente/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Aceptar y continuar' }))
    await waitFor(() => expect(h.start).toHaveBeenCalledWith({ listingId: 'L1', fullName: 'Carmen Silva', dni: '12345678', agreed: true }))
    expect(await screen.findByText('Sigue en tu celular')).toBeTruthy()
    h.claim.mockResolvedValue({ ok: true, reviewing: 3, authorised: 0, identity: 'confirmed' })
    await waitFor(() => expect(screen.getByText('Confirmamos que eres tú')).toBeTruthy(), { timeout: 6000 })
    expect(h.claim).toHaveBeenCalledTimes(2)
    // The claim said again after the check repeats exactly the offers the first one showed.
    expect(h.claim.mock.calls[1]![0].shown).toEqual(h.claim.mock.calls[0]![0].shown)
    expect(h.claim.mock.calls[0]![0].shown).toEqual(['L1', 'L2', 'L3'])
  })

  it('an identity that is already confirmed goes straight to done', async () => {
    h.claim.mockResolvedValue({ ok: true, reviewing: 1, authorised: 0, identity: 'confirmed' })
    renderMenu()
    openMine()
    fireEvent.click(screen.getByRole('button', { name: 'No los autoricé' }))
    expect(await screen.findByText('Confirmamos que eres tú')).toBeTruthy()
  })

  it('a house with another confirmed owner goes to the team: nothing promised', async () => {
    h.claim.mockResolvedValue({ ok: true, reviewing: 1, authorised: 0, identity: 'review' })
    renderMenu()
    openMine()
    fireEvent.click(screen.getByRole('button', { name: 'No los autoricé' }))
    expect(await screen.findByText('Una persona del equipo lo revisa.')).toBeTruthy()
  })
})
