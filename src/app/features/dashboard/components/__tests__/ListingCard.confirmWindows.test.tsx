// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, within } from '@testing-library/react'

/**
 * IA-29 (2026-12-14): the card's confirmations open as a window, not as a box
 * inside the card. At 768 and 1280 px the card is narrower than «SÍ, VOLVER A
 * PUBLICAR» on one line, and a choice never breaks its label (DialogActions,
 * Jerson 2026-11-02), so the button poked out of the card. The window
 * (ConfirmDialog) has room for every label; the words are unchanged.
 */

const m = vi.hoisted(() => ({ toggle: vi.fn(), close: vi.fn(), help: vi.fn() }))

vi.mock('@/hooks/useListings', () => ({
  useToggleListingStatus: () => ({ mutate: m.toggle, isPending: false }),
  useDeleteListing: () => ({ mutate: vi.fn(), isPending: false }),
  useMarkListingClosed: () => ({ mutate: m.close, isPending: false }),
  useSetRealtorHelp: () => ({ mutate: m.help, isPending: false }),
}))
vi.mock('@tanstack/react-query', () => ({ useQueryClient: () => ({ setQueryData: vi.fn() }) }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: () => ({ user: { id: 'owner-1' } }) }))
vi.mock('@/components/ShareFormatModal', () => ({ default: () => null }))
vi.mock('@/app/features/boost/components/BoostStatusBadge', () => ({ default: () => null }))
vi.mock('@/app/features/boost/components/BoostPurchaseFlow', () => ({ default: () => null }))
vi.mock('../CloseSurveyModal', () => ({ default: () => null }))
vi.mock('react-router-dom', () => ({ Link: ({ children }: { children: React.ReactNode }) => <>{children}</> }))

import ListingCard from '../ListingCard'
import type { Listing } from '@/types/listing'
import type { Property } from '@/types/property'

function setup(listing: Partial<Listing>) {
  const l = {
    id: 'L1', propertyId: 'P1', status: 'active', viewCount: 0, isBoosted: false,
    price: { amount: 100, currency: 'PEN' }, description: '', wantsRealtorHelp: false, currentClaimsCount: 0,
    ...listing,
  } as unknown as Listing
  const property = {
    operationType: 'venta', propertyType: 'casa', location: { distrito: 'Castilla' },
    specs: { totalAreaInSquareMeters: 0 }, media: { photoKeys: [] },
  } as unknown as Property
  return render(<ListingCard listing={l} property={property} />).container
}

/** The open window: outside the card, titled as before. */
function windowTitled(card: HTMLElement, title: string) {
  const d = screen.getByRole('alertdialog')
  expect(card.contains(d)).toBe(false)
  expect(within(d).getByRole('heading', { name: title })).toBeTruthy()
  return d
}

beforeEach(() => {
  m.toggle.mockReset()
  m.close.mockReset()
  m.help.mockReset()
})

describe('ListingCard — confirmations open as a window', () => {
  it('Volver a publicar', () => {
    const card = setup({ status: 'deactivated' })
    fireEvent.click(screen.getByRole('button', { name: /Volver a publicar/ }))
    const d = windowTitled(card, 'Volver a publicar')
    expect(d.textContent).toContain('¿Quieres volver a publicar esta propiedad? Se mantendrá activa hasta que la desactives.')
    expect(m.toggle).not.toHaveBeenCalled()
    fireEvent.click(within(d).getByRole('button', { name: 'Sí, volver a publicar' }))
    expect(m.toggle).toHaveBeenCalledWith({ listingId: 'L1', currentStatus: 'deactivated' }, expect.anything())
  })

  it('Cancelar closes it and sends nothing', () => {
    const card = setup({ status: 'deactivated' })
    fireEvent.click(screen.getByRole('button', { name: /Volver a publicar/ }))
    fireEvent.click(within(windowTitled(card, 'Volver a publicar')).getByRole('button', { name: 'Cancelar' }))
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(m.toggle).not.toHaveBeenCalled()
  })

  it('Desactivar a boosted listing', () => {
    const card = setup({ isBoosted: true, boostedUntil: new Date(Date.now() + 3 * 86400000) } as Partial<Listing>)
    fireEvent.click(screen.getByRole('button', { name: 'Más opciones' }))
    fireEvent.click(screen.getByRole('button', { name: /^Desactivar$/ }))
    const d = windowTitled(card, '¿Desactivar esta publicación?')
    fireEvent.click(within(d).getByRole('button', { name: 'Sí, desactivar' }))
    expect(m.toggle).toHaveBeenCalled()
  })

  it('Marcar como vendido', () => {
    const card = setup({})
    fireEvent.click(screen.getByRole('button', { name: 'Más opciones' }))
    fireEvent.click(screen.getByRole('button', { name: /Marcar como vendido/ }))
    const d = windowTitled(card, 'Marcar como Vendido')
    fireEvent.click(within(d).getByRole('button', { name: 'Sí, vendido' }))
    expect(m.close).toHaveBeenCalled()
  })

  it('Desactivar ayuda de asesores', () => {
    const card = setup({ wantsRealtorHelp: true })
    fireEvent.click(screen.getByRole('button', { name: 'Desactivar ayuda de asesores' }))
    const d = windowTitled(card, '¿Desactivar la ayuda de asesores?')
    fireEvent.click(within(d).getByRole('button', { name: 'Sí, desactivar' }))
    expect(m.help).toHaveBeenCalledWith({ listingId: 'L1', on: false }, expect.anything())
  })
})
