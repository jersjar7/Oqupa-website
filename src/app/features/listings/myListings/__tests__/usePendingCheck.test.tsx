// @vitest-environment jsdom
// PUB-21b — the «¿Sigue disponible?» question is read from her own
// notifications only with sharedHouses on and a listing on a house.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'

const fs = vi.hoisted(() => ({ getDocs: vi.fn(), where: vi.fn(), on: true }))
vi.mock('@/lib/firebase', () => ({ db: {} }))
vi.mock('@/lib/capabilitySwitches', () => ({ useCapabilitySwitch: () => fs.on }))
vi.mock('firebase/firestore', () => ({
  collection: (_db: unknown, ...p: string[]) => p.join('/'),
  query: (...a: unknown[]) => a,
  where: (...a: unknown[]) => { fs.where(...a); return a },
  limit: (n: number) => n,
  getDocs: (...a: unknown[]) => fs.getDocs(...a),
  orderBy: () => null, onSnapshot: () => () => {}, doc: () => null, updateDoc: async () => {}, writeBatch: () => ({}),
}))

import { usePendingCheck } from '../usePendingCheck'

const wrap = ({ children }: { children: ReactNode }) => <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
const listing = { id: 'A', status: 'active', operationType: 'venta', houseId: 'H1' } as never

beforeEach(() => {
  fs.on = true
  fs.getDocs.mockReset().mockResolvedValue({
    docs: [{ id: 'n1', data: () => ({ type: 'sharedHouseCheck', createdAt: { toDate: () => new Date(Date.now() - 3600_000) }, data: { listingId: 'A' } }) }],
  })
  fs.where.mockReset()
})

describe('usePendingCheck', () => {
  it('reads only her sharedHouseCheck notices and returns the offer waiting', async () => {
    const { result } = renderHook(() => usePendingCheck('me', [listing]), { wrapper: wrap })
    await waitFor(() => expect(result.current).toBe('A'))
    expect(fs.where).toHaveBeenCalledWith('type', '==', 'sharedHouseCheck')
  })
  it('switch off, no house or signed out: reads nothing', async () => {
    fs.on = false
    renderHook(() => usePendingCheck('me', [listing]), { wrapper: wrap })
    fs.on = true
    renderHook(() => usePendingCheck('me', [{ ...(listing as object), houseId: undefined } as never]), { wrapper: wrap })
    renderHook(() => usePendingCheck(undefined, [listing]), { wrapper: wrap })
    await new Promise((r) => setTimeout(r, 20))
    expect(fs.getDocs).not.toHaveBeenCalled()
  })
})
