// @vitest-environment jsdom
// F-06 on the website — Eliminar in Mis propiedades ⋯.
//
// `papelera` switch ON (config/capabilities): Eliminar opens "¿Quitar tu
// publicación?" (concept w-x-delete), sends ONE gateway command
// (listing.delete) with the version on screen, and the toast "Se quitó" offers
// Deshacer, which restores with the Papelera id the removal answered.
// The old two separate deletes are never used.
//
// Switch OFF (production): today's inline "¿Eliminar esta publicación?" and
// its two deletes, exactly as before.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { ToastProvider } from '@/app/components/ui/Toast'

const sw = vi.hoisted(() => ({ papelera: true }))
vi.mock('@/lib/capabilitySwitches', () => ({
  useCapabilitySwitch: (name: string) => (name === 'papelera' ? sw.papelera : false),
}))
const del = vi.hoisted(() => ({ mutate: vi.fn() }))
vi.mock('@/hooks/useListings', () => ({
  useToggleListingStatus: () => ({ mutate: vi.fn(), isPending: false }),
  useDeleteListing: () => ({ mutate: del.mutate, isPending: false }),
  useMarkListingClosed: () => ({ mutate: vi.fn(), isPending: false }),
  useSetRealtorHelp: () => ({ mutate: vi.fn(), isPending: false }),
}))
const qc = vi.hoisted(() => ({ invalidateQueries: vi.fn(() => Promise.resolve()) }))
vi.mock('@tanstack/react-query', () => ({ useQueryClient: () => qc }))
vi.mock('@/stores/authStore', () => ({
  useAuthStore: (sel?: (s: unknown) => unknown) => {
    const s = { user: { id: 'me' }, firebaseUser: { uid: 'me' } }
    return sel ? sel(s) : s
  },
}))
const svc = vi.hoisted(() => ({ remove: vi.fn(), restore: vi.fn(), keys: 0 }))
vi.mock('@/app/features/papelera/services/papeleraService', () => ({
  removeListing: (...a: unknown[]) => svc.remove(...a),
  restoreTrashEntry: (...a: unknown[]) => svc.restore(...a),
  newIdempotencyKey: () => `key-00000000000000${++svc.keys}`,
}))
vi.mock('@/components/ShareFormatModal', () => ({ default: () => null }))
vi.mock('@/app/features/boost/components/BoostStatusBadge', () => ({ default: () => null }))
vi.mock('@/app/features/boost/components/BoostPurchaseFlow', () => ({
  default: ({ children }: { children: (open: () => void) => React.ReactNode }) => <>{children(() => {})}</>,
}))
vi.mock('../CloseSurveyModal', () => ({ default: () => null }))
vi.mock('react-router-dom', () => ({
  Link: ({ children, to, className, onClick }: { children: React.ReactNode; to: string; className?: string; onClick?: () => void }) => (
    <a href={to} className={className} onClick={onClick}>{children}</a>
  ),
}))

import ListingCard from '../ListingCard'
import type { Listing } from '@/types/listing'
import type { Property } from '@/types/property'

function setup(listing: Partial<Listing> = {}, propertyType = 'casa') {
  const l = {
    id: 'L1', propertyId: 'P1', status: 'deactivated', viewCount: 0, isBoosted: false, version: 4,
    price: { amount: 96000, currency: 'USD' }, description: '', wantsRealtorHelp: false, currentClaimsCount: 0,
    ...listing,
  } as unknown as Listing
  const property = {
    operationType: 'venta', propertyType, location: { distrito: 'Castilla' },
    specs: { totalAreaInSquareMeters: 0 }, media: { photoKeys: [] },
  } as unknown as Property
  return render(<ToastProvider><ListingCard listing={l} property={property} /></ToastProvider>)
}

const openEliminar = () => {
  fireEvent.click(screen.getByRole('button', { name: 'Más opciones' }))
  fireEvent.click(within(screen.getByTestId('listing-actions-menu')).getByRole('button', { name: 'Eliminar' }))
}
const dialog = () => screen.getByRole('alertdialog')

beforeEach(() => {
  sw.papelera = true
  del.mutate.mockReset()
  svc.remove.mockReset()
  svc.restore.mockReset()
  qc.invalidateQueries.mockClear()
})

describe('Eliminar with the papelera switch ON', () => {
  it('asks "¿Quitar tu publicación?" with the listing and what happens', () => {
    setup()
    openEliminar()
    const d = dialog()
    expect(within(d).getByRole('heading', { name: '¿Quitar tu publicación?' })).toBeTruthy()
    expect(d.textContent).toContain('Casa en Castilla · US$ 96,000')
    expect(d.textContent).toContain('Tu oferta deja de verse en Oqupa.')
    expect(d.textContent).not.toContain('destacado')
    expect(within(d).getByRole('button', { name: 'Eliminar' })).toBeTruthy()
    expect(within(d).getByRole('button', { name: 'Cancelar' })).toBeTruthy()
    // The website has no "Ya no la vendo" yet (concept w-x-delete; it is the app's, PUB-34).
    expect(d.textContent).not.toContain('Ya no la vendo')
    // Not the old inline question.
    expect(screen.queryByText(/Esta acción no se puede deshacer/)).toBeNull()
  })

  it('a running boost: says it ends and is not returned', () => {
    setup({ isBoosted: true, boostedUntil: new Date(Date.now() + 5 * 86400000) } as Partial<Listing>)
    openEliminar()
    expect(dialog().textContent).toContain('Tu destacado termina y no se devuelve.')
  })

  it('Eliminar sends ONE gateway removal with the version on screen — never the two deletes', async () => {
    svc.remove.mockResolvedValue({ ok: true, trashId: 'listing_1793645641209_rtg8c8i_1' })
    setup()
    openEliminar()
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Eliminar' }))
    await waitFor(() => expect(svc.remove).toHaveBeenCalledTimes(1))
    expect(svc.remove).toHaveBeenCalledWith({ listingId: 'L1', uid: 'me', expectedVersion: 4, idempotencyKey: expect.stringMatching(/^key-/) })
    expect(del.mutate).not.toHaveBeenCalled()
  })

  it('a listing with no version yet sends 0, as the server counts it', async () => {
    svc.remove.mockResolvedValue({ ok: true, trashId: 'P1_1' })
    setup({ version: undefined })
    openEliminar()
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Eliminar' }))
    await waitFor(() => expect(svc.remove).toHaveBeenCalled())
    expect(svc.remove.mock.calls[0]![0]).toMatchObject({ expectedVersion: 0 })
  })

  it('applied: the window closes, Mis propiedades is read again, and the toast says "Se quitó" with Deshacer', async () => {
    svc.remove.mockResolvedValue({ ok: true, trashId: 'listing_1793645641209_rtg8c8i_1' })
    setup()
    openEliminar()
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Eliminar' }))
    const toast = await screen.findByTestId('toast')
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(toast.textContent).toContain('Se quitó')
    expect(within(toast).getByRole('button', { name: 'Deshacer' })).toBeTruthy()
    expect(qc.invalidateQueries).toHaveBeenCalled()
  })

  it('Deshacer restores with the Papelera id the removal answered', async () => {
    svc.remove.mockResolvedValue({ ok: true, trashId: 'listing_1793645641209_rtg8c8i_1' })
    svc.restore.mockResolvedValue({ ok: true, listingId: 'L1' })
    setup()
    openEliminar()
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Eliminar' }))
    fireEvent.click(within(await screen.findByTestId('toast')).getByRole('button', { name: 'Deshacer' }))
    await waitFor(() => expect(svc.restore).toHaveBeenCalledTimes(1))
    expect(svc.restore).toHaveBeenCalledWith({ trashId: 'listing_1793645641209_rtg8c8i_1', uid: 'me', idempotencyKey: expect.stringMatching(/^key-/) })
    await waitFor(() => expect(screen.getByTestId('toast').textContent).toContain('Volvió a Mis propiedades, desactivada.'))
  })

  it('IA-29: Deshacer on a departamento says «desactivado», agreeing with the type', async () => {
    svc.remove.mockResolvedValue({ ok: true, trashId: 'listing_1793645641209_rtg8c8i_1' })
    svc.restore.mockResolvedValue({ ok: true, listingId: 'L1' })
    setup({}, 'departamento')
    openEliminar()
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Eliminar' }))
    fireEvent.click(within(await screen.findByTestId('toast')).getByRole('button', { name: 'Deshacer' }))
    await waitFor(() => expect(screen.getByTestId('toast').textContent).toContain('Volvió a Mis propiedades, desactivado.'))
  })

  it('Deshacer still works after the card has left the page (Mis propiedades read again)', async () => {
    svc.remove.mockResolvedValue({ ok: true, trashId: 'P1_1' })
    svc.restore.mockResolvedValue({ ok: true, listingId: 'L1' })
    const l = {
      id: 'L1', propertyId: 'P1', status: 'deactivated', viewCount: 0, isBoosted: false, version: 4,
      price: { amount: 96000, currency: 'USD' }, description: '', wantsRealtorHelp: false, currentClaimsCount: 0,
    } as unknown as Listing
    const property = {
      operationType: 'venta', propertyType: 'casa', location: { distrito: 'Castilla' },
      specs: { totalAreaInSquareMeters: 0 }, media: { photoKeys: [] },
    } as unknown as Property
    const { rerender } = render(<ToastProvider><ListingCard listing={l} property={property} /></ToastProvider>)
    openEliminar()
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Eliminar' }))
    await screen.findByTestId('toast')
    rerender(<ToastProvider>{null}</ToastProvider>)
    expect(screen.queryByTestId('owner-listing-card')).toBeNull()
    fireEvent.click(within(screen.getByTestId('toast')).getByRole('button', { name: 'Deshacer' }))
    await waitFor(() => expect(svc.restore).toHaveBeenCalledWith(expect.objectContaining({ trashId: 'P1_1' })))
    await waitFor(() => expect(screen.getByTestId('toast').textContent).toContain('Volvió a Mis propiedades, desactivada.'))
  })

  it('Deshacer refused: the server\'s sentence in a failed toast', async () => {
    svc.remove.mockResolvedValue({ ok: true, trashId: 'P1_1' })
    svc.restore.mockResolvedValue({ ok: false, code: 'invalid', message: 'Esta publicación ya volvió a Mis propiedades.' })
    setup()
    openEliminar()
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Eliminar' }))
    fireEvent.click(within(await screen.findByTestId('toast')).getByRole('button', { name: 'Deshacer' }))
    await waitFor(() => expect(screen.getByTestId('toast').textContent).toContain('Esta publicación ya volvió a Mis propiedades.'))
  })

  it('no Papelera id in the answer: "Se quitó" without Deshacer', async () => {
    svc.remove.mockResolvedValue({ ok: true, trashId: null })
    setup()
    openEliminar()
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Eliminar' }))
    const toast = await screen.findByTestId('toast')
    expect(within(toast).queryByRole('button', { name: 'Deshacer' })).toBeNull()
  })

  it('refused: the window stays open with the server\'s sentence; nothing else happens', async () => {
    svc.remove.mockResolvedValue({ ok: false, code: 'stale', message: 'Alguien cambió esto. Vuelve a abrirlo.' })
    setup()
    openEliminar()
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Eliminar' }))
    expect(await within(dialog()).findByRole('alert')).toBeTruthy()
    expect(dialog().textContent).toContain('Alguien cambió esto. Vuelve a abrirlo.')
    expect(screen.queryByTestId('toast')).toBeNull()
  })

  it('a lost answer keeps the same request key for the retry; a refusal gets a new one', async () => {
    svc.remove.mockResolvedValueOnce({ ok: false, code: 'error', message: 'No pudimos quitar la publicación. Vuelve a intentarlo.' })
    svc.remove.mockResolvedValueOnce({ ok: false, code: 'rate_limited', message: 'Espera un momento.' })
    svc.remove.mockResolvedValueOnce({ ok: true, trashId: 'P1_1' })
    setup()
    openEliminar()
    const press = async (n: number) => {
      fireEvent.click(within(dialog()).getByRole('button', { name: 'Eliminar' }))
      await waitFor(() => expect(svc.remove).toHaveBeenCalledTimes(n))
    }
    await press(1)
    await press(2)
    await press(3)
    const keys = svc.remove.mock.calls.map((c) => (c[0] as { idempotencyKey: string }).idempotencyKey)
    expect(keys[1]).toBe(keys[0])
    expect(keys[2]).not.toBe(keys[1])
  })

  it('Cancelar closes it and sends nothing', () => {
    setup()
    openEliminar()
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Cancelar' }))
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(svc.remove).not.toHaveBeenCalled()
  })
})

describe('Eliminar with the papelera switch OFF (production)', () => {
  it('keeps today\'s inline question and the old delete', () => {
    sw.papelera = false
    setup()
    openEliminar()
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(screen.getByText('¿Eliminar esta publicación? Esta acción no se puede deshacer.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Sí, eliminar' }))
    expect(del.mutate).toHaveBeenCalledWith({ listingId: 'L1', propertyId: 'P1' }, expect.anything())
    expect(svc.remove).not.toHaveBeenCalled()
  })
})
