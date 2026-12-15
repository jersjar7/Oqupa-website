// @vitest-environment jsdom
// DISC-02: /explorar is the redesign only while `newExplorar` is on; off, the
// classic map, exactly as before; nothing at all until the switch is read, so
// the map is never built twice.
import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

let state: boolean | 'loading' = 'loading'
vi.mock('@/lib/capabilitySwitches', () => ({
  useCapabilitySwitchState: (name: string) => (name === 'newExplorar' ? state : false),
  useCapabilitySwitch: () => false,
}))
vi.mock('@/lib/firebase', () => ({ db: {}, functions: {}, auth: { currentUser: null } }))
vi.mock('@/services/firestoreService', () => ({ firestoreService: { recordMapSearch: async () => {} } }))
vi.mock('@/pages/ExplorarPage', () => ({ default: () => <p>redesign</p> }))
vi.mock('@/hooks/useExploreListings', () => ({
  useExploreListings: () => ({ data: [], isLoading: true, error: null, fetchNextPage: () => {}, hasNextPage: false, isFetchingNextPage: false, hitPageCeiling: false, refetch: () => {} }),
}))
vi.mock('@/hooks/useFilterAnalytics', () => ({ useFilterAnalytics: () => {} }))
vi.mock('@/hooks/useMapSearchReport', () => ({ useMapSearchReport: () => {} }))
vi.mock('@/components/explore/ExploreMap', () => ({ default: () => <div data-testid="classic-map" /> }))
vi.mock('@/hooks/useMediaQuery', () => ({ useIsDesktop: () => true, useMediaQuery: () => true }))
vi.mock('@/lib/map/exchangeRates', () => ({ penPerUsdForThisVisit: async () => 3.7, penPerUsdRightNow: () => 3.7, DEFAULT_PEN_PER_USD: 3.7 }))

vi.mock('@/hooks/useInfiniteScroll', () => ({ useInfiniteScroll: () => () => {} }))

const { default: ExplorePage } = await import('../ExplorePage')
const show = () => render(<MemoryRouter><ExplorePage /></MemoryRouter>)

describe('ExplorePage and the newExplorar switch', () => {
  it('still reading: nothing but the cream background', () => {
    state = 'loading'
    const { container } = show()
    expect(screen.queryByText('redesign')).toBeNull()
    expect(container.textContent).toBe('')
  })
  it('on: the redesign', () => {
    state = true
    show()
    expect(screen.getByText('redesign')).toBeTruthy()
  })
  it('off: the classic map', async () => {
    state = false
    show()
    expect(screen.queryByText('redesign')).toBeNull()
    expect(await screen.findByTestId('classic-map')).toBeTruthy()
  })
})
