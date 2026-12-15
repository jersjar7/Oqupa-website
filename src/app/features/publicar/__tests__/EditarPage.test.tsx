// @vitest-environment jsdom
// PUB-04b — Editar in the concept's look: every section of publishing on one
// page, GUARDAR CAMBIOS saving through the same engine as the older edit
// (the description through the command gateway when its switch is on), an
// out-of-date edit refused in Spanish, and Eliminar suggesting to close it.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

vi.mock('@/lib/firebase', () => ({ db: {}, functions: {}, storage: {}, auth: { currentUser: { uid: 'owner-1' } } }))
vi.mock('@/lib/analytics', () => ({ AnalyticsLogger: new Proxy({}, { get: () => () => {} }) }))

const m = vi.hoisted(() => ({
  details: { current: null as unknown },
  refetch: vi.fn(async () => ({})),
  updateProperty: vi.fn(async () => {}),
  updateListing: vi.fn(async () => {}),
  getListingWithProperty: vi.fn(async () => null as unknown),
  switches: { current: {} as Record<string, boolean> },
  gateway: vi.fn(),
  markClosed: vi.fn(),
  setHelp: vi.fn(async () => {}),
  removeListing: vi.fn(),
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }),
}))

vi.mock('@/hooks/useListings', () => ({
  useListingDetails: () => ({ data: m.details.current, isLoading: false, error: null, refetch: m.refetch }),
  useMarkListingClosed: () => ({ mutate: m.markClosed, isPending: false }),
  useSetRealtorHelp: () => ({ mutate: vi.fn(), mutateAsync: m.setHelp, isPending: false }),
}))
vi.mock('@/services/firestoreService', () => ({
  firestoreService: {
    getPrivatePropertyLocation: vi.fn(async () => null),
    updateProperty: (...a: unknown[]) => (m.updateProperty as (...x: unknown[]) => Promise<void>)(...a),
    updateListing: (...a: unknown[]) => (m.updateListing as (...x: unknown[]) => Promise<void>)(...a),
    getListingWithProperty: (...a: unknown[]) => (m.getListingWithProperty as (...x: unknown[]) => Promise<unknown>)(...a),
  },
}))
vi.mock('@/services/storageService', () => ({ storageService: { uploadMultiplePropertyPhotos: vi.fn(), deleteR2Photos: vi.fn() } }))
vi.mock('@/lib/capabilitySwitches', async (orig) => ({
  ...(await orig<typeof import('@/lib/capabilitySwitches')>()),
  readCapabilitySwitches: async () => m.switches.current,
  useCapabilitySwitch: (name: string) => !!m.switches.current[name],
}))
vi.mock('@/app/features/listings/services/listingUpdateService', () => ({
  updateListingDescription: (...a: unknown[]) => m.gateway(...a),
}))
vi.mock('@/app/features/papelera/services/papeleraService', () => ({
  newIdempotencyKey: () => 'k',
  removeListing: (...a: unknown[]) => m.removeListing(...a),
  restoreTrashEntry: vi.fn(),
}))
vi.mock('@/app/features/dashboard/components/CloseSurveyModal', () => ({ default: () => null }))
vi.mock('sonner', () => ({ toast: m.toast }))

import EditarPage from '../EditarPage'
import { useListingFormStore } from '@/stores/listingFormStore'
import { useAuthStore } from '@/stores/authStore'

const OLD = 'Casa de un piso con patio, cerca del parque y del colegio.'
const NEW = 'Casa de un piso con patio y cochera, cerca del parque y del colegio.'
const STALE = 'Alguien cambió esto mientras lo editabas. Vuelve a abrirlo.'

const user = {
  id: 'owner-1', email: 'o@x.pe', name: 'Ana', createdAt: new Date('2025-01-01'),
  updatedAt: new Date(), isActive: true, isPhoneVerified: true, isIdentityVerified: false,
  isVerifiedRealtor: false, claimsThisMonth: 0, claimMonth: '2026-12',
  contactInfo: { whatsappPhoneNumber: '+51999999999', countryCode: 'peru', preferredContactTimeSlot: 'anytime', additionalContactNotes: '' },
}

function fixture(over: Record<string, unknown> = {}) {
  return {
    listing: {
      id: 'L1', propertyId: 'P1', role: 'owner', description: OLD, status: 'active', version: 4,
      price: { amount: 96000, currency: 'USD' }, wantsRealtorHelp: true, maxRealtors: 3, showExactLocation: false,
      currentClaimsCount: 0, ...over,
    },
    property: {
      id: 'P1', propertyType: 'casa', operationType: 'venta',
      specs: { totalAreaInSquareMeters: 160, bedroomCount: 3, bathroomCount: 2, availableParkingSpaces: 1, propertyAmenities: [] },
      location: { latitude: -5.19, longitude: -80.63, calle: 'Jr. Moquegua 418', urbanizacion: 'Urb. Miraflores', distrito: 'Castilla', provincia: 'Piura', departamento: 'Piura' },
      media: { photoKeys: ['k1', 'k2', 'k3'], photoBlurHashes: ['', '', ''] },
    },
  }
}

function open() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={['/app/listings/L1/edit']}>
        <Routes>
          <Route path="/app/listings/:id/edit" element={<EditarPage />} />
          <Route path="/app/listings" element={<div>mis propiedades</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

const save = () => fireEvent.click(screen.getAllByRole('button', { name: 'Guardar cambios' })[0]!)

describe('Editar (PUB-04b)', () => {
  beforeEach(() => {
    window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false })) as unknown as typeof window.matchMedia
    Element.prototype.scrollIntoView = vi.fn()
    globalThis.requestAnimationFrame = ((cb: FrameRequestCallback) => { cb(0); return 0 }) as typeof requestAnimationFrame
    localStorage.clear()
    m.details.current = fixture()
    m.updateProperty.mockClear()
    m.updateListing.mockClear()
    m.getListingWithProperty.mockReset()
    m.getListingWithProperty.mockResolvedValue(null)
    m.gateway.mockReset()
    m.markClosed.mockReset()
    m.removeListing.mockReset()
    m.toast.mockClear(); m.toast.error.mockClear(); m.toast.success.mockClear()
    m.switches.current = {}
    useListingFormStore.getState().reset()
    useAuthStore.setState({ user, firebaseUser: { uid: 'owner-1' } } as never)
  })

  it('every section is on the page, open, with the listing loaded into it', async () => {
    open()
    expect(await screen.findByRole('heading', { level: 1, name: 'Editar tu casa en Castilla' })).toBeTruthy()
    for (const name of ['Fotos', 'Detalles', 'Precio', 'Ubicación']) {
      expect(screen.getByRole('region', { name })).toBeTruthy()
    }
    // Paso 2's pieces, filled in.
    expect(screen.getByRole('radio', { name: 'Vendo' }).getAttribute('aria-checked')).toBe('true')
    expect(screen.getByTestId('contador-habitaciones').textContent).toBe('3')
    expect((screen.getByRole('textbox', { name: 'Descripción' }) as HTMLTextAreaElement).value).toBe(OLD)
    // Paso 4's price, and the place read back.
    expect((screen.getByLabelText(/Precio de venta en US\$/) as HTMLInputElement).value).toBe('96,000')
    expect(screen.getByText('Urb. Miraflores, Castilla · solo la zona')).toBeTruthy()
    // Three kept photos, and agent help as it is.
    // Three kept photos, then the tile that adds more.
    expect(within(screen.getByRole('list', { name: 'Fotos' })).getAllByRole('listitem')).toHaveLength(4)
    expect(screen.getByRole('switch', { name: 'Ayuda de asesores' }).getAttribute('aria-checked')).toBe('true')
  })

  it('GUARDAR CAMBIOS saves (switch off: today\'s direct write) and goes back to Mis propiedades', async () => {
    open()
    await screen.findByRole('heading', { level: 1 })
    fireEvent.change(screen.getByRole('textbox', { name: 'Descripción' }), { target: { value: NEW } })
    save()
    await waitFor(() => expect(m.updateListing).toHaveBeenCalledTimes(1))
    expect(m.gateway).not.toHaveBeenCalled()
    const [id, fields] = m.updateListing.mock.calls[0] as unknown as [string, Record<string, unknown>]
    expect(id).toBe('L1')
    expect(fields.description).toBe(NEW)
    expect(fields.price).toEqual({ amount: 96000, currency: 'USD' })
    expect(m.updateProperty).toHaveBeenCalledTimes(1)
    expect(await screen.findByText('mis propiedades')).toBeTruthy()
    expect(m.toast.success).toHaveBeenCalledWith('Guardamos los cambios.')
  })

  it('gateway on: the description goes through the gateway (Actividad, Deshacer), never in the direct write', async () => {
    m.switches.current = { commandGateway: true }
    m.gateway.mockResolvedValue({ ok: true, version: 5 })
    open()
    await screen.findByRole('heading', { level: 1 })
    fireEvent.change(screen.getByRole('textbox', { name: 'Descripción' }), { target: { value: NEW } })
    save()
    await waitFor(() => expect(m.updateListing).toHaveBeenCalledTimes(1))
    expect(m.gateway).toHaveBeenCalledTimes(1)
    expect(m.gateway.mock.calls[0]![0]).toMatchObject({ listingId: 'L1', description: NEW, expectedVersion: 4, expectedDescription: OLD })
    const [, fields] = m.updateListing.mock.calls[0] as unknown as [string, Record<string, unknown>]
    expect('description' in fields).toBe(false)
  })

  it('an out-of-date edit is refused in Spanish, nothing is written, and the listing is read again', async () => {
    m.switches.current = { commandGateway: true }
    m.gateway.mockResolvedValue({ ok: false, code: 'stale', message: STALE })
    open()
    await screen.findByRole('heading', { level: 1 })
    fireEvent.change(screen.getByRole('textbox', { name: 'Descripción' }), { target: { value: NEW } })
    save()
    await waitFor(() => expect(m.toast.error).toHaveBeenCalledWith(STALE))
    expect(m.updateListing).not.toHaveBeenCalled()
    expect(m.updateProperty).not.toHaveBeenCalled()
    await waitFor(() => expect(m.refetch).toHaveBeenCalled())
  })

  it('a missing area is shown in Detalles and nothing is saved', async () => {
    open()
    await screen.findByRole('heading', { level: 1 })
    fireEvent.change(screen.getByRole('textbox', { name: 'Área' }), { target: { value: '' } })
    save()
    await waitFor(() => expect(screen.getByRole('textbox', { name: 'Área' }).getAttribute('aria-invalid')).toBe('true'))
    expect(m.updateListing).not.toHaveBeenCalled()
  })

  it('Eliminar (papelera on) suggests Marcar como vendida, which closes the listing instead', async () => {
    m.switches.current = { papelera: true }
    open()
    await screen.findByRole('heading', { level: 1 })
    fireEvent.click(screen.getByRole('button', { name: 'Eliminar la publicación' }))
    const dialog = await screen.findByRole('alertdialog')
    expect(within(dialog).getByText('¿Quitar tu publicación?')).toBeTruthy()
    expect(dialog.textContent).toContain('Si ya se vendió, mejor márcala como vendida.')
    expect(within(dialog).getByRole('button', { name: 'Eliminar' })).toBeTruthy()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Marcar como vendida' }))
    expect(m.markClosed).toHaveBeenCalledWith({ listingId: 'L1', status: 'sold' }, expect.anything())
    expect(m.removeListing).not.toHaveBeenCalled()
  })

  it('Eliminar removes through the gateway and says «Se quitó» with Deshacer on the way back', async () => {
    m.switches.current = { papelera: true }
    m.removeListing.mockResolvedValue({ ok: true, trashId: 'P1_1' })
    open()
    await screen.findByRole('heading', { level: 1 })
    fireEvent.click(screen.getByRole('button', { name: 'Eliminar la publicación' }))
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Eliminar' }))
    await waitFor(() => expect(m.removeListing).toHaveBeenCalledWith(expect.objectContaining({ listingId: 'L1', expectedVersion: 4 })))
    expect(await screen.findByText('mis propiedades')).toBeTruthy()
    expect(m.toast).toHaveBeenCalledWith('Se quitó', expect.objectContaining({ action: expect.objectContaining({ label: 'Deshacer' }) }))
  })

  it('papelera off (production): no Eliminar here', async () => {
    open()
    await screen.findByRole('heading', { level: 1 })
    expect(screen.queryByRole('button', { name: 'Eliminar la publicación' })).toBeNull()
  })

  it('a company listing never shows agent help', async () => {
    m.details.current = fixture({ inmId: 'INM1' })
    open()
    await screen.findByRole('heading', { level: 1 })
    expect(screen.queryByRole('switch', { name: 'Ayuda de asesores' })).toBeNull()
  })
})
