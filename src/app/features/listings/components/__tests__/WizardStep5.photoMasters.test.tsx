// @vitest-environment jsdom
// PHOTO-MASTER (ADR-115): saving an edit sends the larger private copies of the NEW photos, only once it is saved.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

const m = vi.hoisted(() => ({ masters: vi.fn(), updateProperty: vi.fn(async () => {}), updateListing: vi.fn(async () => {}) }))
vi.mock('@/lib/firebase', () => ({ db: {}, functions: {}, storage: {}, auth: { currentUser: { uid: 'owner-1' } } }))
vi.mock('@/services/photoMasterService', () => ({ sendPhotoMasters: (...a: unknown[]) => m.masters(...a) }))
vi.mock('@/services/firestoreService', () => ({ firestoreService: { updateProperty: m.updateProperty, updateListing: m.updateListing } }))
vi.mock('@/services/storageService', () => ({
  storageService: {
    uploadMultiplePropertyPhotos: async (_p: string, files: File[]) => files.map((f) => ({ objectKey: `k-${f.name}`, blurHash: 'h', microThumb: '' })),
    deleteR2Photos: async () => {},
  },
}))
vi.mock('@/components/ShareFormatModal', () => ({ default: () => null }))

import WizardStep5 from '../WizardStep5'
import { useListingFormStore } from '@/stores/listingFormStore'
import { useAuthStore } from '@/stores/authStore'

const added = [new File(['1'], 'a.jpg', { type: 'image/jpeg' }), new File(['2'], 'b.jpg', { type: 'image/jpeg' })]

beforeEach(() => {
  m.masters.mockReset()
  m.updateListing.mockReset().mockResolvedValue(undefined)
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
  vi.spyOn(console, 'error').mockImplementation(() => {})
  useAuthStore.setState({ user: { id: 'owner-1', isPhoneVerified: true, contactInfo: { phoneNumber: '+51999999999' } } } as never)
  const form = useListingFormStore.getState()
  form.reset()
  form.startEdit('L1', 'P1')
  form.updateData({
    propertyType: 'terreno', operationType: 'venta', role: 'owner',
    description: 'Terreno amplio con todos los servicios cerca de la avenida', totalAreaInSquareMeters: 200,
    latitude: -5.19, longitude: -80.63, calle: 'Av. Grau 123', distrito: 'Piura', provincia: 'Piura', departamento: 'Piura',
    amount: 50000, currency: 'USD',
    existingPhotoUrls: ['property-photos/P1/old.webp'], existingPhotoBlurHashes: ['h'], originalExistingPhotoUrls: ['property-photos/P1/old.webp'],
    photos: added,
    photoOrder: [{ type: 'new', index: 1 }, { type: 'existing', index: 0 }, { type: 'new', index: 0 }],
  } as never)
  form.setStep(5)
})

const save = () => {
  render(<QueryClientProvider client={new QueryClient()}><MemoryRouter><WizardStep5 /></MemoryRouter></QueryClientProvider>)
  fireEvent.click(screen.getByRole('button', { name: /guardar cambios/i }))
}

describe('editing a listing', () => {
  it('sends each new photo under its own key, whatever the order on screen', async () => {
    save()
    await waitFor(() => expect(m.masters).toHaveBeenCalledOnce())
    expect(m.masters.mock.calls[0]![0]).toEqual([{ file: added[0], objectKey: 'k-a.jpg' }, { file: added[1], objectKey: 'k-b.jpg' }])
    expect(m.masters.mock.invocationCallOrder[0]!).toBeGreaterThan(m.updateListing.mock.invocationCallOrder[0]!)
  })

  it('sends nothing when the edit was not saved', async () => {
    m.updateListing.mockRejectedValue(new Error('down'))
    save()
    await waitFor(() => expect(m.updateListing).toHaveBeenCalled())
    await waitFor(() => expect(screen.getByRole('button', { name: /guardar cambios/i })).toBeTruthy())
    expect(m.masters).not.toHaveBeenCalled()
  })
})
