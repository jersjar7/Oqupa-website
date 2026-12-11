// @vitest-environment jsdom
// PUB-03/PUB-04 (website half). Editing a listing: with the server's
// `commandGateway` switch on, the description goes through the command
// gateway (so Actividad records it "desde la web" and it can be undone); the
// rest keeps the direct write. Switch off (production) — exactly today's save.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

vi.mock('@/lib/firebase', () => ({ db: {}, functions: {}, storage: {}, auth: { currentUser: { uid: 'owner-1' } } }))
vi.mock('@/lib/analytics', () => ({ AnalyticsLogger: new Proxy({}, { get: () => () => {} }) }))
vi.mock('@/components/ShareFormatModal', () => ({ default: () => null }))

const m = vi.hoisted(() => ({
  updateProperty: vi.fn(async () => {}),
  updateListing: vi.fn(async () => {}),
  getListingWithProperty: vi.fn(async () => null as unknown),
  switches: { current: {} as Record<string, boolean> },
  gateway: vi.fn(),
  toastError: vi.fn(),
  order: [] as string[],
}))
vi.mock('@/services/firestoreService', () => ({
  firestoreService: {
    updateProperty: (...a: unknown[]) => { m.order.push('property'); return (m.updateProperty as (...x: unknown[]) => Promise<void>)(...a) },
    updateListing: (...a: unknown[]) => { m.order.push('listing'); return (m.updateListing as (...x: unknown[]) => Promise<void>)(...a) },
    getListingWithProperty: (...a: unknown[]) => (m.getListingWithProperty as (...x: unknown[]) => Promise<unknown>)(...a),
  },
}))
vi.mock('@/services/storageService', () => ({ storageService: { uploadMultiplePropertyPhotos: vi.fn(), deleteR2Photos: vi.fn() } }))
vi.mock('@/lib/capabilitySwitches', async (orig) => ({
  ...(await orig<typeof import('@/lib/capabilitySwitches')>()),
  readCapabilitySwitches: async () => m.switches.current,
}))
vi.mock('../../services/listingUpdateService', () => ({
  updateListingDescription: (...a: unknown[]) => { m.order.push('gateway'); return m.gateway(...a) },
}))
vi.mock('sonner', () => ({ toast: Object.assign(vi.fn(), { error: m.toastError, success: vi.fn() }) }))

import WizardStep5 from '../WizardStep5'
import { useListingFormStore } from '@/stores/listingFormStore'
import { useAuthStore } from '@/stores/authStore'
import { editFingerprint } from '../../editListingSave'

// The listing and property as loaded; the fresh read returns the same content at a later version.
const LOADED_LISTING = { id: 'L1', description: 'Casa amplia con jardín, cerca del centro de Piura.', price: { amount: 250000, currency: 'PEN' } }
const LOADED_PROPERTY = { id: 'P1', specs: { totalAreaInSquareMeters: 120 } }
const FP = editFingerprint(LOADED_LISTING, LOADED_PROPERTY)

const OLD = 'Casa amplia con jardín, cerca del centro de Piura.'
const NEW = 'Casa amplia con jardín y cochera, cerca del centro de Piura.'
const STALE = 'Alguien cambió esto mientras lo editabas. Vuelve a abrirlo.'

const user = {
  id: 'owner-1', email: 'o@x.pe', name: 'Ana', createdAt: new Date('2025-01-01'),
  updatedAt: new Date(), isActive: true, isPhoneVerified: true, isIdentityVerified: false,
  isVerifiedRealtor: false, claimsThisMonth: 0, claimMonth: '2026-12',
  contactInfo: { whatsappPhoneNumber: '+51999999999', countryCode: 'peru', preferredContactTimeSlot: 'anytime', additionalContactNotes: '' },
}

function openEdit(description: string) {
  const s = useListingFormStore.getState()
  s.startEdit('L1', 'P1')
  s.updateData({
    propertyType: 'casa', operationType: 'venta', role: 'owner', description: OLD,
    totalAreaInSquareMeters: 120, bedroomCount: 3, bathroomCount: 2, availableParkingSpaces: 1, propertyAmenities: [],
    latitude: -5.19, longitude: -80.63, calle: 'Av. Grau 123', urbanizacion: '', showExactLocation: true, hiddenAddress: null,
    distrito: 'Piura', provincia: 'Piura', departamento: 'Piura',
    existingPhotoUrls: ['k1', 'k2', 'k3'], existingPhotoBlurHashes: ['', '', ''], originalExistingPhotoUrls: ['k1', 'k2', 'k3'],
    originalCoverMicroThumb: '', photos: [], amount: 250000, currency: 'PEN', wantsRealtorHelp: false, maxRealtors: 3,
  })
  s.markEditBaseline()
  s.setEditExpected({ version: 4, description: OLD, contactNotes: null, fingerprint: FP })
  s.updateData({ description })
  s.setStep(5)
}

const renderStep = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <WizardStep5 />
      </MemoryRouter>
    </QueryClientProvider>,
  )
const save = () => fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }))

describe('WizardStep5 — editing the description (PUB-03/PUB-04)', () => {
  beforeEach(() => {
    window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false })) as unknown as typeof window.matchMedia
    Element.prototype.scrollIntoView = vi.fn()
    localStorage.clear()
    sessionStorage.clear()
    m.updateProperty.mockClear()
    m.updateListing.mockClear()
    m.getListingWithProperty.mockReset()
    m.getListingWithProperty.mockResolvedValue(null)
    m.gateway.mockReset()
    m.toastError.mockClear()
    m.order.length = 0
    m.switches.current = {}
    useListingFormStore.getState().reset()
    useAuthStore.setState({ user } as never)
  })

  it('switch off: today\'s save — no gateway, description and contact written directly', async () => {
    openEdit(NEW)
    renderStep()
    save()
    await waitFor(() => expect(m.updateListing).toHaveBeenCalledTimes(1))
    expect(m.gateway).not.toHaveBeenCalled()
    const [, fields] = m.updateListing.mock.calls[0] as unknown as [string, Record<string, unknown>]
    expect(fields.description).toBe(NEW)
    expect(fields.contactInfo).toEqual(user.contactInfo)
    expect(m.updateProperty).toHaveBeenCalledTimes(1)
  })

  it('switch on: the description goes through the gateway first, once, and never in the direct write', async () => {
    m.switches.current = { commandGateway: true }
    m.gateway.mockResolvedValue({ ok: true, version: 5 })
    openEdit(NEW)
    renderStep()
    save()
    await waitFor(() => expect(m.updateListing).toHaveBeenCalledTimes(1))
    expect(m.gateway).toHaveBeenCalledTimes(1)
    expect(m.gateway.mock.calls[0]![0]).toMatchObject({
      listingId: 'L1', uid: 'owner-1', description: NEW, expectedVersion: 4, expectedDescription: OLD,
    })
    expect(m.order).toEqual(['gateway', 'property', 'listing'])
    const [, fields] = m.updateListing.mock.calls[0] as unknown as [string, Record<string, unknown>]
    expect(fields).not.toHaveProperty('description')
    expect(fields).not.toHaveProperty('contactInfo')
    expect(fields).toMatchObject({ operationType: 'venta', price: { amount: 250000, currency: 'PEN' } })
    // The next save compares against what the server now holds.
    expect(useListingFormStore.getState().editExpected).toBeNull() // left the edit
  })

  it('switch on, description untouched: no gateway call, and no description in the direct write', async () => {
    m.switches.current = { commandGateway: true }
    openEdit(OLD)
    renderStep()
    save()
    await waitFor(() => expect(m.updateListing).toHaveBeenCalledTimes(1))
    expect(m.gateway).not.toHaveBeenCalled()
    const [, fields] = m.updateListing.mock.calls[0] as unknown as [string, Record<string, unknown>]
    expect(fields).not.toHaveProperty('description')
  })

  it('stale: shows the server\'s sentence, writes nothing else, and reloads the listing', async () => {
    m.switches.current = { commandGateway: true }
    m.gateway.mockResolvedValue({ ok: false, code: 'stale', message: STALE })
    openEdit(NEW)
    const before = useListingFormStore.getState().editReloadToken
    renderStep()
    save()
    await waitFor(() => expect(m.toastError).toHaveBeenCalledWith(STALE))
    expect(m.updateProperty).not.toHaveBeenCalled()
    expect(m.updateListing).not.toHaveBeenCalled()
    expect(useListingFormStore.getState().editReloadToken).toBe(before + 1)
  })

  it('stale but only the version moved: sent again with the fresh version, and the save goes on', async () => {
    m.switches.current = { commandGateway: true }
    m.gateway.mockResolvedValueOnce({ ok: false, code: 'stale', message: STALE }).mockResolvedValueOnce({ ok: true, version: 7 })
    m.getListingWithProperty.mockResolvedValue({ listing: { ...LOADED_LISTING, version: 6 }, property: LOADED_PROPERTY })
    openEdit(NEW)
    renderStep()
    save()
    await waitFor(() => expect(m.updateListing).toHaveBeenCalledTimes(1))
    expect(m.gateway).toHaveBeenCalledTimes(2)
    expect(m.gateway.mock.calls[1]![0]).toMatchObject({ expectedVersion: 6, expectedDescription: OLD })
    expect(m.toastError).not.toHaveBeenCalled()
  })

  it('the resend\'s answer is lost: GUARDAR again repeats the resend itself (its key, the fresh version)', async () => {
    m.switches.current = { commandGateway: true }
    m.gateway
      .mockResolvedValueOnce({ ok: false, code: 'stale', message: STALE })
      .mockResolvedValueOnce({ ok: false, code: 'error', message: 'Error al guardar. Intenta de nuevo.' })
      .mockResolvedValueOnce({ ok: true, version: 7 })
    m.getListingWithProperty.mockResolvedValue({ listing: { ...LOADED_LISTING, version: 6 }, property: LOADED_PROPERTY })
    openEdit(NEW)
    renderStep()
    save()
    expect(await screen.findByText('Error al guardar. Intenta de nuevo.')).toBeTruthy()
    save()
    await waitFor(() => expect(m.updateListing).toHaveBeenCalledTimes(1))
    expect(m.gateway).toHaveBeenCalledTimes(3)
    const second = m.gateway.mock.calls[1]![0] as { idempotencyKey: string; expectedVersion: number }
    const third = m.gateway.mock.calls[2]![0] as { idempotencyKey: string; expectedVersion: number }
    expect(third.idempotencyKey).toBe(second.idempotencyKey)
    expect(third.expectedVersion).toBe(6)
  })

  it('another refusal: its sentence under the button, nothing else written, no reload', async () => {
    m.switches.current = { commandGateway: true }
    m.gateway.mockResolvedValue({ ok: false, code: 'rate_limited', message: 'Demasiados pedidos seguidos. Intenta en un momento.' })
    openEdit(NEW)
    const before = useListingFormStore.getState().editReloadToken
    renderStep()
    save()
    expect(await screen.findByText('Demasiados pedidos seguidos. Intenta en un momento.')).toBeTruthy()
    expect(m.updateProperty).not.toHaveBeenCalled()
    expect(m.updateListing).not.toHaveBeenCalled()
    expect(useListingFormStore.getState().editReloadToken).toBe(before)
  })

  it('switched off between the read and the call (not_available): today\'s direct write, description included', async () => {
    m.switches.current = { commandGateway: true }
    m.gateway.mockResolvedValue({ ok: false, code: 'not_available', message: 'Esto todavía no está disponible.' })
    openEdit(NEW)
    renderStep()
    save()
    await waitFor(() => expect(m.updateListing).toHaveBeenCalledTimes(1))
    const [, fields] = m.updateListing.mock.calls[0] as unknown as [string, Record<string, unknown>]
    expect(fields.description).toBe(NEW)
    expect(fields.contactInfo).toEqual(user.contactInfo)
  })

  it('a lost answer, then GUARDAR again: the same request key (the server never applies it twice)', async () => {
    m.switches.current = { commandGateway: true }
    m.gateway.mockResolvedValueOnce({ ok: false, code: 'error', message: 'Error al guardar. Intenta de nuevo.' })
    m.gateway.mockResolvedValueOnce({ ok: true, version: 5 })
    openEdit(NEW)
    renderStep()
    save()
    expect(await screen.findByText('Error al guardar. Intenta de nuevo.')).toBeTruthy()
    expect(m.updateListing).not.toHaveBeenCalled()
    save()
    await waitFor(() => expect(m.updateListing).toHaveBeenCalledTimes(1))
    const k1 = (m.gateway.mock.calls[0]![0] as { idempotencyKey: string }).idempotencyKey
    const k2 = (m.gateway.mock.calls[1]![0] as { idempotencyKey: string }).idempotencyKey
    expect(k1).toMatch(/^[A-Za-z0-9-]{16,100}$/)
    expect(k2).toBe(k1)
  })

  it('description saved, then the direct write fails: GUARDAR again does not resend the description', async () => {
    m.switches.current = { commandGateway: true }
    m.gateway.mockResolvedValue({ ok: true, version: 5 })
    m.updateProperty.mockRejectedValueOnce(new Error('unavailable'))
    openEdit(NEW)
    renderStep()
    save()
    expect(await screen.findByText('La descripción se guardó, pero el resto no. Error al guardar. Intenta de nuevo.')).toBeTruthy()
    expect(useListingFormStore.getState().editExpected).toEqual({ version: 5, description: NEW, contactNotes: null, fingerprint: FP })
    save()
    await waitFor(() => expect(m.updateListing).toHaveBeenCalledTimes(1))
    expect(m.gateway).toHaveBeenCalledTimes(1)
  })
})
