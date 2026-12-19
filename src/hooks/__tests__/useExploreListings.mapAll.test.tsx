// @vitest-environment jsdom
// MAP-ALL-w: with both kinds in one query, each kind keeps the room it had on
// its own — the ceiling doubles to 20 pages (600) when Explorar asks for it,
// and is still surfaced, never silent.
import { describe, it, expect, vi } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'

const mockGet = vi.fn()
vi.mock('@/services/firestoreService', () => ({
  firestoreService: { getActiveListingsWithPropertiesPaginated: (...a: unknown[]) => mockGet(...a) },
}))
vi.mock('@/app/features/blocking/blockedOwnersStore', async (orig) => ({
  ...(await orig<typeof import('@/app/features/blocking/blockedOwnersStore')>()),
  useBlockedOwnerIds: () => new Set<string>(),
}))
import { useExploreListings } from '../useExploreListings'

let n = 0
const fullPage = () => {
  n += 1
  return { items: Array.from({ length: 30 }, (_, i) => ({ listing: { id: `l-${n}-${i}` }, property: {} })), lastDoc: { id: `c-${n}` } as never, hasMore: true }
}
function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })}>{children}</QueryClientProvider>
}

describe('useExploreListings — maxPages', () => {
  it('loads up to the pages asked for, then says the ceiling was hit', async () => {
    mockGet.mockImplementation(async () => fullPage())
    const { result } = renderHook(() => useExploreListings(null, { maxPages: 20 }), { wrapper })
    await waitFor(() => expect(result.current.hitPageCeiling).toBe(true), { timeout: 4000 })
    expect(mockGet.mock.calls.length).toBe(20)
    expect(result.current.data).toHaveLength(600)
    expect(mockGet.mock.calls[0]![2]).toBeUndefined()
  })
})
