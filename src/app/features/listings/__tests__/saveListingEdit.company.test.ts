// FIX-COMPANY-EDIT — Editar on a listing published under an inmobiliaria.
// The rules refuse every direct write to a company listing and its property
// (platform spec 02 §6.3), so the save goes through the gateway's
// `listing.editDetails` as ONE request and writes nothing directly. A personal
// listing is saved exactly as before.
import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('@/lib/firebase', () => ({ db: {}, functions: {}, storage: {}, auth: { currentUser: { uid: 'u1' } } }))
const m = vi.hoisted(() => ({
  updateProperty: vi.fn(async () => {}),
  updateListing: vi.fn(async () => {}),
  getListingWithProperty: vi.fn(async () => null as unknown),
  upload: vi.fn((..._a: unknown[]) => undefined as unknown),
  deleteR2: vi.fn(async (..._a: unknown[]) => {}),
  company: vi.fn(),
  masters: vi.fn(),
  description: vi.fn(),
  switches: { current: {} as Record<string, boolean> },
}))
vi.mock('@/services/firestoreService', () => ({
  firestoreService: {
    updateProperty: (...a: unknown[]) => (m.updateProperty as (...x: unknown[]) => Promise<void>)(...a),
    updateListing: (...a: unknown[]) => (m.updateListing as (...x: unknown[]) => Promise<void>)(...a),
    getListingWithProperty: (...a: unknown[]) => (m.getListingWithProperty as (...x: unknown[]) => Promise<unknown>)(...a),
  },
}))
vi.mock('@/services/storageService', () => ({ storageService: { uploadMultiplePropertyPhotos: (...a: unknown[]) => m.upload(...a), deleteR2Photos: (...a: unknown[]) => m.deleteR2(...a) } }))
vi.mock('@/services/photoMasterService', () => ({ sendPhotoMasters: (...a: unknown[]) => m.masters(...a) }))
vi.mock('@/lib/capabilitySwitches', async (orig) => ({
  ...(await orig<typeof import('@/lib/capabilitySwitches')>()),
  readCapabilitySwitches: async () => m.switches.current,
}))
vi.mock('../services/listingUpdateService', () => ({ updateListingDescription: (...a: unknown[]) => m.description(...a) }))
vi.mock('../services/companyEditService', () => ({ editCompanyListing: (...a: unknown[]) => m.company(...a) }))

import { QueryClient } from '@tanstack/react-query'
import { saveListingEdit } from '../saveListingEdit'
import { useListingFormStore } from '@/stores/listingFormStore'

const user = { id: 'u1', email: 'a@b.pe', contactInfo: { additionalContactNotes: '' } } as never
const PH = 'property-photos/P1/'

function open(inmId?: string) {
  const s = useListingFormStore.getState()
  s.startEdit('L1', 'P1')
  s.updateData({
    propertyType: 'casa', operationType: 'venta', role: 'realtor',
    description: 'Casa amplia con jardín y cochera, cerca del centro de Piura.',
    totalAreaInSquareMeters: 120, bedroomCount: 3, bathroomCount: 2, availableParkingSpaces: 1, propertyAmenities: [],
    latitude: -5.19, longitude: -80.63, calle: 'Av. Grau 123', urbanizacion: '', showExactLocation: true, hiddenAddress: null,
    distrito: 'Piura', provincia: 'Piura', departamento: 'Piura',
    existingPhotoUrls: [`${PH}a.webp`, `${PH}b.webp`], existingPhotoBlurHashes: ['h1', 'h2'],
    originalExistingPhotoUrls: [`${PH}a.webp`, `${PH}b.webp`], originalCoverMicroThumb: '',
    photos: [], photoOrder: [], amount: 130000, currency: 'USD',
  })
  s.markEditBaseline()
  s.setEditExpected({ version: 4, description: 'Casa amplia con jardín, cerca del centro de Piura.', contactNotes: null, ...(inmId ? { inmId } : {}) })
}

const run = () => saveListingEdit({
  user, data: useListingFormStore.getState().data, price: { amount: 130000, currency: 'USD' },
  listingId: 'L1', propertyId: 'P1', descriptionKey: { current: null }, onProgress: () => {}, queryClient: new QueryClient(),
})

describe('saveListingEdit — a company listing', () => {
  beforeEach(() => {
    for (const f of [m.updateProperty, m.updateListing, m.upload, m.deleteR2, m.company, m.description]) f.mockReset()
    m.company.mockResolvedValue({ ok: true, version: 5 })
    m.switches.current = { commandGateway: true }
    useListingFormStore.getState().reset()
  })

  it('sends the whole edit as one gateway request for the inmobiliaria and writes nothing directly', async () => {
    open('solNorte01')
    expect(await run()).toEqual({ kind: 'saved' })
    expect(m.updateProperty).not.toHaveBeenCalled()
    expect(m.updateListing).not.toHaveBeenCalled()
    expect(m.description).not.toHaveBeenCalled()
    expect(m.company).toHaveBeenCalledTimes(1)
    const req = m.company.mock.calls[0]![0] as Record<string, any>
    expect(req).toMatchObject({ listingId: 'L1', inmId: 'solNorte01', expectedVersion: 4 })
    expect(typeof req.idempotencyKey).toBe('string')
    expect(req.listing).toMatchObject({
      description: 'Casa amplia con jardín y cochera, cerca del centro de Piura.',
      price: { amount: 130000, currency: 'USD' }, showExactLocation: true,
      media: { photoKeys: [`${PH}a.webp`, `${PH}b.webp`], photoBlurHashes: ['h1', 'h2'] },
    })
    expect(req.property).toMatchObject({
      propertyType: 'casa', operationType: 'venta', currentPrice: { amount: 130000, currency: 'USD' },
      specs: { totalAreaInSquareMeters: 120, bedroomCount: 3 },
      location: { latitude: -5.19, longitude: -80.63, distrito: 'Piura', countryIsoCode: 'PE' },
    })
    // Never a field the server sets itself.
    for (const k of ['ownerId', 'inmId', 'representation', 'contactInfo', 'role']) {
      expect(req.listing).not.toHaveProperty(k)
      expect(req.property).not.toHaveProperty(k)
    }
  })

  it('a refused edit says why and leaves the form alone: stale reloads, the rest shows the server words', async () => {
    open('solNorte01')
    m.company.mockResolvedValue({ ok: false, code: 'stale', message: 'Alguien cambió esto mientras lo editabas. Vuelve a abrirlo.' })
    expect(await run()).toEqual({ kind: 'stale', message: 'Alguien cambió esto mientras lo editabas. Vuelve a abrirlo.' })
    m.company.mockResolvedValue({ ok: false, code: 'forbidden', message: 'No tienes permiso para esto.' })
    expect(await run()).toEqual({ kind: 'failed', message: 'No tienes permiso para esto.' })
    expect(m.updateProperty).not.toHaveBeenCalled()
  })

  it('a lost answer is retried as the same request (same key)', async () => {
    open('solNorte01')
    m.company.mockResolvedValue({ ok: false, code: 'error', message: 'Error al guardar. Intenta de nuevo.' })
    const ref = { current: null as { key: string; request: string } | null }
    const args = { user, data: useListingFormStore.getState().data, price: { amount: 130000, currency: 'USD' as const }, listingId: 'L1', propertyId: 'P1', descriptionKey: ref, onProgress: () => {}, queryClient: new QueryClient() }
    await saveListingEdit(args)
    await saveListingEdit(args)
    const [a, b] = m.company.mock.calls.map((c) => (c[0] as { idempotencyKey: string }).idempotencyKey)
    expect(a).toBe(b)
  })

  it('removed photos are cleaned from storage only after the edit was saved', async () => {
    open('solNorte01')
    useListingFormStore.getState().updateData({ existingPhotoUrls: [`${PH}a.webp`], existingPhotoBlurHashes: ['h1'] })
    await run()
    expect(m.deleteR2).toHaveBeenCalledWith([`${PH}b.webp`])
    m.deleteR2.mockClear()
    m.company.mockResolvedValue({ ok: false, code: 'forbidden', message: 'x' })
    await run()
    expect(m.deleteR2).not.toHaveBeenCalled()
  })

  it('a personal listing is saved exactly as before: direct writes, no company request', async () => {
    open()
    m.switches.current = {}
    await run()
    expect(m.company).not.toHaveBeenCalled()
    expect(m.updateProperty).toHaveBeenCalledTimes(1)
    expect(m.updateListing).toHaveBeenCalledTimes(1)
  })
})

describe('PHOTO-MASTER: the larger private copies of the new photos', () => {
  const added = [new File(['1'], 'a.jpg'), new File(['2'], 'b.jpg')]
  beforeEach(() => {
    for (const f of [m.updateProperty, m.updateListing, m.upload, m.company, m.masters]) f.mockReset()
    m.upload.mockImplementation(async (_p: unknown, files: unknown) => (files as File[]).map((f) => ({ objectKey: `k-${f.name}`, blurHash: 'h', microThumb: '' })))
    m.switches.current = { commandGateway: true }
    useListingFormStore.getState().reset()
  })
  const expected = [{ file: added[0], objectKey: 'k-a.jpg' }, { file: added[1], objectKey: 'k-b.jpg' }]

  it('a company edit: sent once saved, never when refused', async () => {
    open('solNorte01')
    useListingFormStore.getState().updateData({ photos: added })
    m.company.mockResolvedValue({ ok: false, code: 'forbidden', message: 'No tienes permiso para esto.' })
    await run()
    expect(m.masters).not.toHaveBeenCalled()
    m.company.mockResolvedValue({ ok: true, version: 5 })
    await run()
    expect(m.masters.mock.calls).toEqual([[expected]])
  })

  it('a personal edit: sent after both documents are saved', async () => {
    m.switches.current = {}
    open()
    useListingFormStore.getState().updateData({ photos: added })
    expect(await run()).toEqual({ kind: 'saved' })
    expect(m.masters.mock.calls).toEqual([[expected]])
    expect(m.masters.mock.invocationCallOrder[0]!).toBeGreaterThan(m.updateListing.mock.invocationCallOrder[0]!)
  })
})
