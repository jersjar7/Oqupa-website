// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, within } from '@testing-library/react'

/**
 * IA-02: Mis propiedades ⋯ → Compartir opens the new COMPARTIR window when the
 * server switch `shareKit` is on, and today's ShareFormatModal when it is off
 * (or not read yet) — so production keeps the old window until Jerson's yes.
 */

let switchOn = false
const asked: string[] = []
vi.mock('@/lib/capabilitySwitches', () => ({
  useCapabilitySwitch: (name: string) => { asked.push(name); return switchOn },
}))
vi.mock('@/hooks/useListings', () => ({
  useToggleListingStatus: () => ({ mutate: vi.fn(), isPending: false }),
  useDeleteListing: () => ({ mutate: vi.fn(), isPending: false }),
  useMarkListingClosed: () => ({ mutate: vi.fn(), isPending: false }),
  useSetRealtorHelp: () => ({ mutate: vi.fn(), isPending: false }),
}))
vi.mock('@tanstack/react-query', () => ({ useQueryClient: () => ({ setQueryData: vi.fn() }) }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: () => ({ user: { id: 'owner-1' } }) }))
vi.mock('@/components/ShareFormatModal', () => ({
  default: ({ isOpen }: { isOpen: boolean }) => (isOpen ? <div data-testid="old-share" /> : null),
}))
vi.mock('@/app/features/share/ShareWindow', () => ({
  default: ({ isOpen, listing }: { isOpen: boolean; listing: { id: string } }) =>
    isOpen ? <div data-testid="share-window" data-listing={listing.id} /> : null,
}))
vi.mock('@/app/features/boost/components/BoostStatusBadge', () => ({ default: () => null }))
vi.mock('@/app/features/boost/components/BoostPurchaseFlow', () => ({
  default: ({ children }: { children: (open: () => void) => React.ReactNode }) => <>{children(() => {})}</>,
}))
vi.mock('../CloseSurveyModal', () => ({ default: () => null }))
vi.mock('@/app/components/ui', () => ({
  Button: ({ children, onClick }: React.ButtonHTMLAttributes<HTMLButtonElement>) => <button onClick={onClick}>{children}</button>,
  PhotoCarousel: () => null,
  PhotoOverlayBadge: ({ children }: { children: React.ReactNode }) => <span>{children}</span>,
}))
vi.mock('react-router-dom', () => ({
  Link: ({ children, to, className, onClick }: { children: React.ReactNode; to: string; className?: string; onClick?: () => void }) => (
    <a href={to} className={className} onClick={onClick}>{children}</a>
  ),
}))

import ListingCard from '../ListingCard'
import type { Listing } from '@/types/listing'
import type { Property } from '@/types/property'

function openShare(): ReturnType<typeof render> {
  const listing = {
    id: 'L1', propertyId: 'P1', status: 'active', viewCount: 0, isBoosted: false,
    price: { amount: 100, currency: 'PEN' }, description: '', wantsRealtorHelp: false, currentClaimsCount: 0,
  } as unknown as Listing
  const property = {
    operationType: 'venta', propertyType: 'casa', location: { distrito: 'Castilla' },
    specs: { totalAreaInSquareMeters: 0 }, media: { photoKeys: [] },
  } as unknown as Property
  const r = render(<ListingCard listing={listing} property={property} />)
  fireEvent.click(screen.getByRole('button', { name: 'Más opciones' }))
  fireEvent.click(within(screen.getByTestId('listing-actions-menu')).getByRole('button', { name: 'Compartir' }))
  return r
}

beforeEach(() => { asked.length = 0 })

describe('ListingCard — Compartir follows the shareKit switch', () => {
  it('switch on: the new COMPARTIR window, for this listing', async () => {
    switchOn = true
    openShare()
    expect(asked).toContain('shareKit')
    expect((await screen.findByTestId('share-window')).getAttribute('data-listing')).toBe('L1')
    expect(screen.queryByTestId('old-share')).toBeNull()
  })

  it('the switch flipping while the window is open does not swap windows under the person', async () => {
    switchOn = true
    const { rerender } = openShare()
    await screen.findByTestId('share-window')
    switchOn = false
    rerender(<ListingCard listing={{ id: 'L1', propertyId: 'P1', status: 'active', viewCount: 0, isBoosted: false, price: { amount: 100, currency: 'PEN' }, description: '', wantsRealtorHelp: false, currentClaimsCount: 0 } as unknown as Listing} property={{ operationType: 'venta', propertyType: 'casa', location: { distrito: 'Castilla' }, specs: { totalAreaInSquareMeters: 0 }, media: { photoKeys: [] } } as unknown as Property} />)
    expect(screen.getByTestId('share-window')).toBeTruthy()
    expect(screen.queryByTestId('old-share')).toBeNull()
  })

  it('switch off: today’s ShareFormatModal, unchanged', () => {
    switchOn = false
    openShare()
    expect(screen.getByTestId('old-share')).toBeTruthy()
    expect(screen.queryByTestId('share-window')).toBeNull()
  })
})
