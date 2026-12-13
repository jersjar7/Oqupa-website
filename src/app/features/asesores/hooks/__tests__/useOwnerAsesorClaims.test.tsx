// @vitest-environment jsdom
// PUB-16 — Mis propiedades reads the owner's offers once (the rules allow
// realtorClaims by listingOwnerId) and only when a listing needs them: an
// asesor chosen or invited, or help on with offers.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import type { Listing } from '@/types/listing'

const getClaimsForOwner = vi.hoisted(() => vi.fn())
vi.mock('@/services/firestoreService', () => ({ firestoreService: { getClaimsForOwner } }))

import { listingsNeedingOffers, useOwnerAsesorClaims } from '../useOwnerAsesorClaims'

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{children}</QueryClientProvider>
)
const L = (id: string, extra: Record<string, unknown>) => ({ id, ownerId: 'me', status: 'active', ...extra })

beforeEach(() => getClaimsForOwner.mockReset())

describe('listingsNeedingOffers', () => {
  it('active listings with an asesor, or help on with offers', () => {
    expect(listingsNeedingOffers([
      L('a', { assignedRealtorId: 'm', assignmentStatus: 'accepted' }),
      L('b', { wantsRealtorHelp: true, currentClaimsCount: 2 }),
      L('c', { wantsRealtorHelp: true, currentClaimsCount: 0 }),
      L('d', { wantsRealtorHelp: false }),
      L('e', { status: 'sold', assignedRealtorId: 'm', assignmentStatus: 'accepted' }),
    ] as unknown as Listing[]).map((l) => l.id)).toEqual(['a', 'b'])
  })
})

describe('useOwnerAsesorClaims', () => {
  it('reads once and groups the offers by listing', async () => {
    getClaimsForOwner.mockResolvedValue([
      { id: 'a_m', listingId: 'a', realtorId: 'm' }, { id: 'b_r', listingId: 'b', realtorId: 'r' }, { id: 'b_j', listingId: 'b', realtorId: 'j' },
    ])
    const { result } = renderHook(() => useOwnerAsesorClaims('me', [L('a', { assignedRealtorId: 'm', assignmentStatus: 'accepted' })] as never), { wrapper })
    await waitFor(() => expect(result.current).toBeDefined())
    expect(result.current!['a']!.map((c) => c.realtorId)).toEqual(['m'])
    expect(result.current!['b']).toHaveLength(2)
    expect(getClaimsForOwner).toHaveBeenCalledTimes(1)
    expect(getClaimsForOwner).toHaveBeenCalledWith('me')
  })

  it('reads nothing when no listing needs it', () => {
    const { result } = renderHook(() => useOwnerAsesorClaims('me', [L('d', {})] as never), { wrapper })
    expect(result.current).toBeUndefined()
    expect(getClaimsForOwner).not.toHaveBeenCalled()
  })
})
