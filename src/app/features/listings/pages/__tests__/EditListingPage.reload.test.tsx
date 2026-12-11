// @vitest-environment jsdom
// PUB-03/PUB-04 (website half): the edit remembers which version of the
// listing the person is looking at (the gateway's stale-edit check), and when
// the server says "Alguien cambió esto…", the form loads the listing again.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, waitFor, act } from '@testing-library/react'

const h = vi.hoisted(() => ({
  details: { current: null as unknown },
  refetch: vi.fn(),
}))

vi.mock('@/hooks/useListings', () => ({
  useListingDetails: () => ({ data: h.details.current, isLoading: false, error: null, refetch: h.refetch }),
}))
vi.mock('@/services/firestoreService', () => ({ firestoreService: { getPrivatePropertyLocation: vi.fn() } }))
vi.mock('react-router-dom', () => ({ useParams: () => ({ id: 'L1' }), useNavigate: () => vi.fn() }))
vi.mock('@/app/components/ui', () => ({ Spinner: () => null }))
vi.mock('../../components/WizardProgress', () => ({ default: () => null }))
vi.mock('../../components/WizardStep1', () => ({ default: () => null }))
vi.mock('../../components/WizardStep2', () => ({ default: () => null }))
vi.mock('../../components/WizardStep3', () => ({ default: () => null }))
vi.mock('../../components/WizardStep4', () => ({ default: () => null }))
vi.mock('../../components/WizardStep5', () => ({ default: () => null }))

import EditListingPage from '../EditListingPage'
import { useListingFormStore } from '@/stores/listingFormStore'

function fixture(version: number | undefined, description: string, contactNotes?: string) {
  return {
    listing: {
      id: 'L1', propertyId: 'P1', role: 'owner', description, status: 'active', version, contactNotes,
      price: { amount: 1000, currency: 'PEN' }, wantsRealtorHelp: false, maxRealtors: 3, showExactLocation: true,
    },
    property: {
      id: 'P1', propertyType: 'casa', operationType: 'venta',
      specs: { totalAreaInSquareMeters: 120, availableParkingSpaces: 0, propertyAmenities: [] },
      location: { latitude: -5.1, longitude: -80.6, calle: 'Av. Grau 123', urbanizacion: '', distrito: 'Piura', provincia: 'Piura', departamento: 'Piura' },
      media: { photoKeys: ['a', 'b', 'c'], photoBlurHashes: [] },
    },
  }
}

describe('EditListingPage — the version the person is editing', () => {
  beforeEach(() => {
    useListingFormStore.getState().reset()
    h.refetch.mockReset()
  })

  it('remembers the loaded version, description and contact note', async () => {
    h.details.current = fixture(7, 'Casa de prueba', 'Solo tardes')
    render(<EditListingPage />)
    await waitFor(() => expect(useListingFormStore.getState().editExpected).toMatchObject({ version: 7, description: 'Casa de prueba', contactNotes: 'Solo tardes', fingerprint: expect.any(String) }))
  })

  it('a listing with no version yet is version 0', async () => {
    h.details.current = fixture(undefined, 'Casa')
    render(<EditListingPage />)
    await waitFor(() => expect(useListingFormStore.getState().editExpected?.version).toBe(0))
  })

  it('a reload request reads the listing again and loads the fresh one into the form', async () => {
    h.details.current = fixture(7, 'Casa de prueba')
    h.refetch.mockImplementation(async () => {
      h.details.current = fixture(9, 'Texto que cambió otra persona')
      return {}
    })
    const view = render(<EditListingPage />)
    await waitFor(() => expect(useListingFormStore.getState().editExpected?.version).toBe(7))
    useListingFormStore.getState().updateData({ description: 'Lo que yo escribí' })
    act(() => useListingFormStore.getState().requestEditReload())
    view.rerender(<EditListingPage />)
    await waitFor(() => expect(h.refetch).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(useListingFormStore.getState().editExpected?.version).toBe(9))
    expect(useListingFormStore.getState().data.description).toBe('Texto que cambió otra persona')
  })

  it('a token left over from an earlier edit does not reload a newly opened one', async () => {
    useListingFormStore.getState().requestEditReload()
    h.details.current = fixture(7, 'Casa')
    render(<EditListingPage />)
    await waitFor(() => expect(useListingFormStore.getState().editExpected?.version).toBe(7))
    expect(h.refetch).not.toHaveBeenCalled()
  })
})
