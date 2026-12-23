// @vitest-environment jsdom
// GAP-02 (ADR-099 #8, #4) — the listing's ⋯ on the website, with the app's
// choices (A25 w-x-listingmore); Reportar ends in Reporte enviado with
// «¿Bloquear a …?» (A22 w-x-reportsent); Bloquear usuario asks whom (A23
// w-x-block). A block is the account's: the app hides the same publisher.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import type { Offerer } from '@/app/features/listings/detail/listingPageWords'

const h = vi.hoisted(() => ({
  auth: { firebaseUser: { uid: 'buyer' } as unknown },
  blocksOn: true,
  blocked: { uid: 'buyer', owners: [], ids: new Set<string>(), ready: true, failed: false } as {
    uid: string | null; owners: unknown[]; ids: Set<string>; ready: boolean; failed: boolean
  },
  block: vi.fn(async (_uid: string, _o: unknown) => {}),
  report: vi.fn(async (_i: unknown) => {}),
  toast: { success: vi.fn(), error: vi.fn() },
}))
vi.mock('@/stores/authStore', () => ({
  useAuthStore: (sel?: (s: unknown) => unknown) => (sel ? sel(h.auth) : h.auth),
}))
vi.mock('@/lib/capabilitySwitches', () => ({ useCapabilitySwitch: (n: string) => n === 'accountBlocks' && h.blocksOn }))
vi.mock('@/app/features/blocking/blockedOwnersStore', async (orig) => ({
  ...(await orig<typeof import('@/app/features/blocking/blockedOwnersStore')>()),
  useBlockedOwners: () => h.blocked,
}))
vi.mock('@/app/features/blocking/blockedOwnersService', () => ({ blockedOwnersService: { block: h.block, unblock: vi.fn() } }))
vi.mock('@/services/reportService', () => ({ reportService: { reportListing: h.report } }))
vi.mock('sonner', () => ({ toast: h.toast }))

const { default: ListingMoreMenu } = await import('../ListingMoreMenu')

const lucia: Offerer = { kind: 'asesor', name: 'Lucía Paredes', photoKey: 'user-photos/lucia/1.webp', handledBy: null }
const ana: Offerer = { kind: 'asesor', name: 'Ana Lucía Ruiz', photoKey: null, handledBy: null }
const owner: Offerer = { kind: 'owner', name: 'Dueño directo', photoKey: null, handledBy: null }
const L1 = { id: 'L1', ownerId: 'lucia', ownerDisplayName: 'Lucía Paredes', operationType: 'venta' as const }
const L2 = { id: 'L2', ownerId: 'ana', ownerDisplayName: 'Ana Lucía Ruiz', operationType: 'venta' as const }
const L3 = { id: 'L3', ownerId: 'rosa', ownerDisplayName: 'Rosa Prueba', operationType: 'venta' as const }

function Where() {
  const l = useLocation()
  return <div data-testid="where" data-state={JSON.stringify(l.state ?? null)}>{l.pathname}</div>
}

function renderMenu(offers: { listing: typeof L1; offerer: Offerer }[] = [{ listing: L1, offerer: lucia }]) {
  return render(
    <MemoryRouter initialEntries={['/property/L1']}>
      <Routes>
        <Route path="/property/:id" element={<ListingMoreMenu listing={offers[0]!.listing} offerer={offers[0]!.offerer} offers={offers} point={{ lat: -5.19, lng: -80.63 }} />} />
        <Route path="*" element={<div />} />
      </Routes>
      <Where />
    </MemoryRouter>,
  )
}

const openMenu = () => fireEvent.click(screen.getByRole('button', { name: 'Más opciones' }))
const where = () => screen.getByTestId('where')

async function reportOtro() {
  openMenu()
  fireEvent.click(screen.getByRole('menuitem', { name: 'Reportar' }))
  fireEvent.click(screen.getByRole('button', { name: 'Otro' }))
  await waitFor(() => expect(screen.getByText('Gracias, lo revisamos')).toBeTruthy())
}

beforeEach(() => {
  vi.clearAllMocks()
  localStorage.clear()
  h.auth = { firebaseUser: { uid: 'buyer' } }
  h.blocksOn = true
  h.blocked = { uid: 'buyer', owners: [], ids: new Set(), ready: true, failed: false }
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) { this.setAttribute('open', '') }
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) { this.removeAttribute('open') }
})

describe('the ⋯ menu (A25 w-x-listingmore)', () => {
  it('has the app\'s choices: Ver en el mapa, Reportar, Bloquear usuario', () => {
    renderMenu()
    openMenu()
    expect(screen.getAllByRole('menuitem').map((m) => m.textContent)).toEqual(['Ver en el mapa', 'Reportar', 'Bloquear usuario'])
  })

  it('«Es mi propiedad» is not a row while its switch is off: never a row that leads nowhere', () => {
    renderMenu()
    openMenu()
    expect(screen.queryByText('Es mi propiedad')).toBeNull()
  })

  it('Ver en el mapa opens the map on the house', () => {
    renderMenu()
    openMenu()
    fireEvent.click(screen.getByRole('menuitem', { name: 'Ver en el mapa' }))
    expect(where().textContent).toBe('/explorar')
    expect(JSON.parse(where().dataset.state!)).toEqual({ focusLat: -5.19, focusLng: -80.63, focusOperation: 'venta' })
  })

  it('a visitor has no Bloquear usuario (a block lives on an account)', () => {
    h.auth = { firebaseUser: null }
    h.blocked = { uid: null, owners: [], ids: new Set(), ready: false, failed: false }
    renderMenu()
    openMenu()
    expect(screen.queryByRole('menuitem', { name: 'Bloquear usuario' })).toBeNull()
    expect(screen.getByRole('menuitem', { name: 'Reportar' })).toBeTruthy()
  })

  it('with account blocks off, no Bloquear usuario', () => {
    h.blocksOn = false
    renderMenu()
    openMenu()
    expect(screen.queryByRole('menuitem', { name: 'Bloquear usuario' })).toBeNull()
  })

  it('while her list is still loading (or failed), no Bloquear usuario', () => {
    h.blocked = { uid: 'buyer', owners: [], ids: new Set(), ready: false, failed: true }
    renderMenu()
    openMenu()
    expect(screen.queryByRole('menuitem', { name: 'Bloquear usuario' })).toBeNull()
  })

  it('a publisher already blocked is not offered again', () => {
    h.blocked = { uid: 'buyer', owners: [], ids: new Set(['lucia']), ready: true, failed: false }
    renderMenu()
    openMenu()
    expect(screen.queryByRole('menuitem', { name: 'Bloquear usuario' })).toBeNull()
  })

  it('once reported from this browser, Reportar is not offered again', async () => {
    const { unmount } = renderMenu()
    await reportOtro()
    unmount()
    renderMenu()
    openMenu()
    expect(screen.queryByRole('menuitem', { name: 'Reportar' })).toBeNull()
  })
})

describe('Reportar → Reporte enviado (A22 w-x-reportsent)', () => {
  it('sends the app\'s reason, then thanks, says she will hear back, and offers to block', async () => {
    renderMenu()
    openMenu()
    fireEvent.click(screen.getByRole('menuitem', { name: 'Reportar' }))
    expect(screen.getAllByRole('button', { name: /^(Información incorrecta|Fotos inapropiadas|Spam o publicidad|Propiedad no existe|Precio engañoso|Otro)$/ })).toHaveLength(6)
    fireEvent.click(screen.getByRole('button', { name: 'Precio engañoso' }))
    await waitFor(() => expect(screen.getByText('Gracias, lo revisamos')).toBeTruthy())
    expect(h.report).toHaveBeenCalledWith({ listingId: 'L1', ownerUserId: 'lucia', reason: 'Precio engañoso' })
    expect(screen.getByText('Te avisamos qué decidimos.')).toBeTruthy()
    expect(screen.getByText('¿Bloquear a Lucía?')).toBeTruthy()
  })

  it('LISTO goes back to the listing, nothing blocked', async () => {
    renderMenu()
    await reportOtro()
    fireEvent.click(screen.getByRole('button', { name: 'Listo' }))
    await waitFor(() => expect(screen.queryByText('Gracias, lo revisamos')).toBeNull())
    expect(where().textContent).toBe('/property/L1')
    expect(h.block).not.toHaveBeenCalled()
  })

  it('Bloquear blocks the publisher on the account with one tap, says so and goes to the map', async () => {
    renderMenu()
    await reportOtro()
    fireEvent.click(screen.getByRole('button', { name: 'Bloquear' }))
    await waitFor(() => expect(h.block).toHaveBeenCalledWith('buyer', { ownerId: 'lucia', name: 'Lucía Paredes', photoKey: 'user-photos/lucia/1.webp' }))
    await waitFor(() => expect(h.toast.success).toHaveBeenCalledWith('Usuario bloqueado'))
    expect(where().textContent).toBe('/explorar')
  })

  it('a failed block says so and stays', async () => {
    h.block.mockRejectedValueOnce(new Error('offline'))
    renderMenu()
    await reportOtro()
    fireEvent.click(screen.getByRole('button', { name: 'Bloquear' }))
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('No pudimos bloquear a este usuario. Vuelve a intentarlo.'))
    expect(where().textContent).toBe('/property/L1')
    expect(h.toast.success).not.toHaveBeenCalled()
  })

  it('a private owner is never named', async () => {
    renderMenu([{ listing: L1, offerer: owner }])
    await reportOtro()
    expect(screen.getByText('¿Bloquear a quien la publicó?')).toBeTruthy()
  })

  it('a visitor is thanked, without a promise to write back nor a block', async () => {
    h.auth = { firebaseUser: null }
    h.blocked = { uid: null, owners: [], ids: new Set(), ready: false, failed: false }
    renderMenu()
    await reportOtro()
    expect(screen.queryByText('Te avisamos qué decidimos.')).toBeNull()
    expect(screen.queryByText(/¿Bloquear a/)).toBeNull()
    expect(screen.getByRole('button', { name: 'Listo' })).toBeTruthy()
  })

  it('a failed report says so, never thanks', async () => {
    h.report.mockRejectedValueOnce(new Error('denied'))
    renderMenu()
    openMenu()
    fireEvent.click(screen.getByRole('menuitem', { name: 'Reportar' }))
    fireEvent.click(screen.getByRole('button', { name: 'Otro' }))
    await waitFor(() => expect(screen.getByText('No pudimos enviar tu reporte. Revisa tu conexión e inténtalo de nuevo.')).toBeTruthy())
    expect(screen.queryByText('Gracias, lo revisamos')).toBeNull()
  })
})

describe('Bloquear usuario → ¿A quién quieres bloquear? (A23 w-x-block)', () => {
  it('one publisher: chosen already; BLOQUEAR blocks, says so and goes to the map', async () => {
    renderMenu()
    openMenu()
    fireEvent.click(screen.getByRole('menuitem', { name: 'Bloquear usuario' }))
    const dialog = screen.getByRole('dialog', { name: '¿A quién quieres bloquear?' })
    expect(dialog.textContent).toContain('No verás sus propiedades en oqupa.com ni en la app.')
    expect((within(dialog).getByRole('radio', { name: 'Lucía Paredes' }) as HTMLInputElement).checked).toBe(true)
    fireEvent.click(within(dialog).getByRole('button', { name: 'Bloquear' }))
    await waitFor(() => expect(h.block).toHaveBeenCalledWith('buyer', { ownerId: 'lucia', name: 'Lucía Paredes', photoKey: 'user-photos/lucia/1.webp' }))
    await waitFor(() => expect(where().textContent).toBe('/explorar'))
    expect(h.toast.success).toHaveBeenCalledWith('Usuario bloqueado')
  })

  it('a shared house lists everyone who offers it; the one chosen is blocked', async () => {
    renderMenu([{ listing: L1, offerer: lucia }, { listing: L2, offerer: ana }, { listing: L3, offerer: owner }])
    openMenu()
    fireEvent.click(screen.getByRole('menuitem', { name: 'Bloquear usuario' }))
    const dialog = screen.getByRole('dialog', { name: '¿A quién quieres bloquear?' })
    expect(within(dialog).getAllByRole('radio').map((r) => r.getAttribute('aria-label'))).toEqual(['Lucía Paredes', 'Ana Lucía Ruiz', 'Dueño directo'])
    fireEvent.click(within(dialog).getByRole('radio', { name: 'Ana Lucía Ruiz' }))
    fireEvent.click(within(dialog).getByRole('button', { name: 'Bloquear' }))
    await waitFor(() => expect(h.block).toHaveBeenCalledWith('buyer', { ownerId: 'ana', name: 'Ana Lucía Ruiz' }))
  })

  it('a private owner is blocked under the name the app keeps, while the window says «Dueño directo»', async () => {
    renderMenu([{ listing: L3, offerer: owner }])
    openMenu()
    fireEvent.click(screen.getByRole('menuitem', { name: 'Bloquear usuario' }))
    const dialog = screen.getByRole('dialog', { name: '¿A quién quieres bloquear?' })
    expect(within(dialog).getByRole('radio', { name: 'Dueño directo' })).toBeTruthy()
    expect(dialog.textContent).not.toContain('Rosa Prueba')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Bloquear' }))
    await waitFor(() => expect(h.block).toHaveBeenCalledWith('buyer', { ownerId: 'rosa', name: 'Rosa Prueba' }))
  })

  it('Cancelar closes without blocking', async () => {
    renderMenu()
    openMenu()
    fireEvent.click(screen.getByRole('menuitem', { name: 'Bloquear usuario' }))
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: '¿A quién quieres bloquear?' })).toBeNull())
    expect(h.block).not.toHaveBeenCalled()
  })

  it('a failed block says so in the window and stays on the listing', async () => {
    h.block.mockRejectedValueOnce(new Error('offline'))
    renderMenu()
    openMenu()
    fireEvent.click(screen.getByRole('menuitem', { name: 'Bloquear usuario' }))
    fireEvent.click(within(screen.getByRole('dialog', { name: '¿A quién quieres bloquear?' })).getByRole('button', { name: 'Bloquear' }))
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('No pudimos bloquear a este usuario. Vuelve a intentarlo.'))
    expect(where().textContent).toBe('/property/L1')
  })
})
