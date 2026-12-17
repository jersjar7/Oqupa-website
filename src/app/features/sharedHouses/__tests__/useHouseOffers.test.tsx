// @vitest-environment jsdom
// DISC-37 — the listing page reads the house only with the switch on; a
// refused read (rules flag off) or a house that is not shared leaves the page
// as before.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { mapListing } from '@/lib/map/__tests__/mapListingFixture'

const { switchOn, readHouse, getListingById } = vi.hoisted(() => ({ switchOn: { value: true }, readHouse: vi.fn(), getListingById: vi.fn() }))
vi.mock('@/lib/capabilitySwitches', () => ({ useCapabilitySwitch: (n: string) => n === 'webSharedHouses' && switchOn.value }))
vi.mock('../houseService', () => ({ houseService: { readHouse, readHouses: vi.fn() } }))
vi.mock('@/services/firestoreService', () => ({ firestoreService: { getListingById } }))

import { useHouseOffers, useHouseRead } from '../useSharedHouses'

const page = { ...mapListing({ id: 'a' }).listing, houseId: 'h1' }
const other = { ...mapListing({ id: 'b' }).listing, houseId: 'h1' }
const HOUSE = {
  id: 'h1', status: 'open', leadListingId: 'a',
  offers: {
    a: { operationType: 'venta', price: null, publishedAt: 1, onPin: true },
    b: { operationType: 'venta', price: null, publishedAt: 2, onPin: true },
  },
  summary: { venta: { onPinCount: 2, minPrice: null, anyBoosted: false, newestPublishedAt: 2 }, alquiler: null },
}

beforeEach(() => {
  vi.clearAllMocks()
  switchOn.value = true
  readHouse.mockResolvedValue(HOUSE)
  getListingById.mockResolvedValue(other)
})

describe('useHouseOffers', () => {
  it('a shared house: its offers, newest first', async () => {
    const { result } = renderHook(() => useHouseOffers(page))
    await waitFor(() => expect(result.current).not.toBeNull())
    expect(result.current!.offers.map((l) => l.id)).toEqual(['b', 'a'])
    expect(getListingById).toHaveBeenCalledWith('b')
  })

  it('switch off: reads nothing', async () => {
    switchOn.value = false
    const { result } = renderHook(() => useHouseOffers(page))
    await new Promise((r) => setTimeout(r, 10))
    expect(result.current).toBeNull()
    expect(readHouse).not.toHaveBeenCalled()
  })

  it('a refused read (rules flag off): the page as before', async () => {
    readHouse.mockRejectedValue(Object.assign(new Error('denied'), { code: 'permission-denied' }))
    const { result } = renderHook(() => useHouseOffers(page))
    await waitFor(() => expect(readHouse).toHaveBeenCalled())
    await new Promise((r) => setTimeout(r, 10))
    expect(result.current).toBeNull()
  })

  it('the other offer is gone or paused: not shared any more', async () => {
    getListingById.mockResolvedValue({ ...other, status: 'paused' })
    const { result } = renderHook(() => useHouseOffers(page))
    await waitFor(() => expect(getListingById).toHaveBeenCalled())
    await new Promise((r) => setTimeout(r, 10))
    expect(result.current).toBeNull()
  })

  it('a listing with no house: reads nothing', async () => {
    const { result } = renderHook(() => useHouseOffers(mapListing({ id: 'z' }).listing))
    await new Promise((r) => setTimeout(r, 10))
    expect(result.current).toBeNull()
    expect(readHouse).not.toHaveBeenCalled()
  })

  it('an offer that is not on this house (or the other side) is left out', async () => {
    getListingById.mockResolvedValue({ ...other, houseId: 'h9' })
    const { result } = renderHook(() => useHouseOffers(page))
    await waitFor(() => expect(getListingById).toHaveBeenCalled())
    await new Promise((r) => setTimeout(r, 10))
    expect(result.current).toBeNull()
  })

  it('never reads more than 10 offers, whatever the house says', async () => {
    const offers: Record<string, unknown> = {}
    for (let i = 0; i < 40; i++) offers[`x${i}`] = { operationType: 'venta', price: null, publishedAt: 100 + i, onPin: true }
    readHouse.mockResolvedValue({ ...HOUSE, offers: { ...HOUSE.offers, ...offers } })
    const { result } = renderHook(() => useHouseOffers(page))
    await waitFor(() => expect(result.current).not.toBeNull())
    expect(getListingById.mock.calls.length).toBeLessThanOrEqual(10)
  })
})

describe('PUB-21b: useHouseRead — a «se vendió» claim running', () => {
  const claimed = { ...HOUSE, soldClaim: { deadline: Date.now() + 3_600_000, side: 'venta' } }
  it('the line on an active offer of the claim\'s side, even when the house shows as one offer', async () => {
    readHouse.mockResolvedValue({ ...claimed, offers: { a: HOUSE.offers.a }, summary: { venta: { onPinCount: 1, minPrice: null, anyBoosted: false, newestPublishedAt: 1 }, alquiler: null } })
    const { result } = renderHook(() => useHouseRead(page))
    await waitFor(() => expect(result.current.soldClaim).toBe('Un anunciante indica que ya se vendió'))
    expect(result.current.offers).toBeNull()
  })
  it('never on the claimant\'s own closed offer', async () => {
    readHouse.mockResolvedValue(claimed)
    const { result } = renderHook(() => useHouseRead({ ...page, status: 'sold' }))
    await waitFor(() => expect(readHouse).toHaveBeenCalled())
    await new Promise((r) => setTimeout(r, 10))
    expect(result.current.soldClaim).toBeNull()
  })
})
