// @vitest-environment jsdom
// DISC-02 gate: no exact point leaves the browser. With `newExplorar` on, the
// place a guest's Vista carries and the districts of a map search are worked
// out here; the server gets district codes (or "outside Piura") only.
import { describe, it, expect, vi, beforeEach } from 'vitest'

const callableMock = vi.fn()
vi.mock('firebase/functions', async () => {
  const actual = await vi.importActual<object>('firebase/functions')
  return { ...actual, httpsCallable: () => callableMock }
})
vi.mock('@/lib/firebase', () => ({ db: { __fake: true }, functions: { __fakeFunctions: true }, auth: { currentUser: null, authStateReady: async () => {} } }))
vi.mock('@/lib/clientId', () => ({ getOrCreateClientId: () => 'client-1' }))
vi.mock('@/lib/browserPlace', () => ({ browserPlace: async () => ({ lat: -5.191, lng: -80.622 }) }))
const switches: Record<string, boolean> = {}
vi.mock('@/lib/capabilitySwitches', async () => {
  const actual = await vi.importActual<typeof import('@/lib/capabilitySwitches')>('@/lib/capabilitySwitches')
  return { ...actual, readCapabilitySwitches: async () => ({ ...switches }) }
})
const castilla = { distrito: 'Castilla', provincia: 'Piura', departamento: 'Piura' }
vi.mock('@/lib/map/districtResolver', () => ({
  DistrictResolver: { load: async () => ({ districtAt: (lat: number) => (lat > -5.3 && lat < -5.1 ? castilla : null) }) },
}))

const { firestoreService } = await import('@/services/firestoreService')

const sent = () => JSON.stringify(callableMock.mock.calls)
const points = [{ lat: -5.191, lng: -80.622 }, { lat: -5.195, lng: -80.618 }]

describe('with newExplorar on', () => {
  beforeEach(() => {
    callableMock.mockReset()
    callableMock.mockResolvedValue({ data: {} })
    switches.newExplorar = true
  })
  it('a guest\'s Vista carries the district, never the point', async () => {
    await firestoreService.recordListingCounts([{ listingId: 'L1', kind: 'seen' }])
    expect(callableMock.mock.calls[0]![0]).toMatchObject({ place: { district: 'PE200104' } })
    expect(sent()).not.toMatch(/-5\.19|-80\.62|"lat"|"lng"/)
  })
  it('a map search carries the districts under the screen, never its points', async () => {
    await firestoreService.recordMapSearch({ side: 'venta', priceMin: null, priceMax: 400000, points })
    expect(callableMock.mock.calls[0]![0]).toMatchObject({ search: { side: 'venta', priceMin: null, priceMax: 400000, districts: ['PE200104'] } })
    expect(sent()).not.toMatch(/"points"|"lat"|"lng"/)
  })
  it('a map search carries its other filters (PUB-38), and still no point', async () => {
    const f = { types: ['casa'], rental: null, bedroomsMin: 3, publishedBy: null }
    await firestoreService.recordMapSearch({ side: 'venta', priceMin: null, priceMax: 400000, points, filters: f })
    expect(callableMock.mock.calls[0]![0]).toMatchObject({ search: { districts: ['PE200104'], filters: f } })
    expect(sent()).not.toMatch(/"points"|"lat"|"lng"/)
  })
  it('a search over no district sends nothing', async () => {
    await firestoreService.recordMapSearch({ side: 'venta', priceMin: null, priceMax: null, points: [{ lat: -12, lng: -77 }] })
    expect(callableMock).not.toHaveBeenCalled()
  })
})

describe('with newExplorar off: as before (ADR-058)', () => {
  beforeEach(() => {
    callableMock.mockReset()
    callableMock.mockResolvedValue({ data: {} })
    switches.newExplorar = false
  })
  it('the rounded point, for the server to turn into a district', async () => {
    await firestoreService.recordListingCounts([{ listingId: 'L1', kind: 'seen' }])
    expect(callableMock.mock.calls[0]![0]).toMatchObject({ place: { lat: -5.191, lng: -80.622 } })
    await firestoreService.recordMapSearch({ side: 'venta', priceMin: null, priceMax: null, points })
    expect(callableMock.mock.calls[1]![0]).toMatchObject({ search: { points } })
  })
  it('the other filters ride along here too (PUB-38)', async () => {
    const f = { types: [], rental: null, bedroomsMin: null, publishedBy: 'dueno' as const }
    await firestoreService.recordMapSearch({ side: 'venta', priceMin: null, priceMax: null, points, filters: f })
    expect(callableMock.mock.calls[0]![0]).toMatchObject({ search: { points, filters: f } })
  })
})
