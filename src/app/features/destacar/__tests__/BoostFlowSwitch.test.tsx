// @vitest-environment jsdom
// PUB-25 — Destacar opens our review only with the server switch `destacarCheckout` on. Off, the existing website boost
// path (the tier window) is exactly what it was.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'

const h = vi.hoisted(() => ({ on: false }))
vi.mock('@/lib/capabilitySwitches', () => ({ useCapabilitySwitch: (n: string) => n === 'destacarCheckout' && h.on }))
vi.mock('@/lib/analytics', () => ({ AnalyticsLogger: { boostOfferViewed: vi.fn(), boostTierSelected: vi.fn(), boostCheckoutAbandoned: vi.fn() } }))
vi.mock('@/hooks/useBoost', () => ({
  useCreateBoostPayment: () => ({ mutateAsync: vi.fn(), isPending: false }),
  usePollPaymentCompletion: () => ({ mutateAsync: vi.fn() }),
  useBoostTiers: () => ({ data: [] }),
}))
vi.mock('@tanstack/react-query', () => ({ useQueryClient: () => ({ invalidateQueries: vi.fn() }) }))
vi.mock('sonner', () => ({ toast: { error: vi.fn() } }))
vi.mock('../../boost/components/BoostTierSelectionModal', () => ({ default: ({ isOpen }: { isOpen: boolean }) => (isOpen ? <p>TIER-WINDOW</p> : null) }))
vi.mock('../../boost/components/StripePaymentModal', () => ({ default: () => null }))
vi.mock('../DestacarReview', () => ({ default: ({ listingId }: { listingId: string }) => <p>REVIEW {listingId}</p> }))

import BoostPurchaseFlow from '../../boost/components/BoostPurchaseFlow'

const open = () => {
  render(<BoostPurchaseFlow listingId="L1" placement="my_listings">{(o) => <button onClick={o}>destacar</button>}</BoostPurchaseFlow>)
  fireEvent.click(screen.getByRole('button', { name: 'destacar' }))
}

describe('Destacar behind destacarCheckout', () => {
  beforeEach(() => cleanup())
  it('on: opens our review of this listing, not the tier window', async () => {
    h.on = true; open()
    expect(await screen.findByText('REVIEW L1')).toBeTruthy()
    expect(screen.queryByText('TIER-WINDOW')).toBeNull()
  })
  it('off: the tier window, as today', () => {
    h.on = false; open()
    expect(screen.getByText('TIER-WINDOW')).toBeTruthy()
    expect(screen.queryByText(/REVIEW/)).toBeNull()
  })
})
