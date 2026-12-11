// @vitest-environment jsdom
// F-03b: each row names its listing ("Casa en Castilla"); a deleted listing
// is named, not linked; while loading it says so.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import type { ActivityEvent } from '../../lib/activityDisplay'

const get = vi.hoisted(() => vi.fn())
vi.mock('@/services/firestoreService', () => ({ firestoreService: { getListingWithProperty: (id: string) => get(id) } }))
vi.mock('../../services/activityService', () => ({ fetchMyActivity: vi.fn() }))

import { useListingNames } from '../useMyActivity'

const ev = (id: string, targetId: string | null): ActivityEvent => ({
  id, at: null, actor: { kind: 'person', uid: 'me', client: null }, via: 'web', accountKey: 'me', command: 'listing.update',
  target: targetId ? { kind: 'listing', id: targetId } : null, before: null, after: null, result: 'applied', refusal: null, undo: null,
})

let client: QueryClient
const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>

beforeEach(() => {
  get.mockReset()
  client = new QueryClient()
})

describe('useListingNames', () => {
  it('"Tipo en distrito" for a listing, once per listing, nothing for rows without a target', async () => {
    get.mockResolvedValue({ listing: { id: 'L1' }, property: { propertyType: 'casa', location: { distrito: 'Castilla' } } })
    const { result } = renderHook(() => useListingNames([ev('a', 'L1'), ev('b', 'L1'), ev('c', null)]), { wrapper })
    expect(result.current.L1).toEqual({ label: 'Cargando…', found: false })
    await waitFor(() => expect(result.current.L1).toEqual({ label: 'Casa en Castilla', found: true }))
    expect(get).toHaveBeenCalledTimes(1)
  })
  it('a deleted listing says so and is not linked', async () => {
    get.mockResolvedValue(null)
    const { result } = renderHook(() => useListingNames([ev('a', 'L9')]), { wrapper })
    await waitFor(() => expect(result.current.L9).toEqual({ label: 'Publicación que ya no existe', found: false }))
  })
  it('a failed read falls back to "Publicación"', async () => {
    get.mockRejectedValue(new Error('offline'))
    const { result } = renderHook(() => useListingNames([ev('a', 'L2')]), { wrapper })
    // The hook retries once (about a second) before giving up.
    await waitFor(() => expect(result.current.L2).toEqual({ label: 'Publicación', found: false }), { timeout: 6000 })
  }, 10000)
})
