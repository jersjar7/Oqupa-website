// @vitest-environment jsdom
// PUB-21 — publishing a house that is already on Oqupa, from the website
// (concept D4 w-pubdup / m-w-pubdup; LST-02, ADR-094). With the
// `sharedHouses` switch off, publishing is exactly as today.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

const h = vi.hoisted(() => ({
  switches: {} as Record<string, boolean>,
  publishAs: { kind: 'person' } as unknown,
  find: vi.fn(),
  choose: vi.fn(),
  view: vi.fn(),
  hashes: vi.fn(),
  publishListing: vi.fn(),
}))

vi.mock('@/lib/capabilitySwitches', () => ({
  useCapabilitySwitch: (name: string) => h.switches[name] === true,
  useCapabilitySwitchState: (name: string) => h.switches[name] === true,
}))
vi.mock('../sharedHouse/houseService', () => ({
  findHouseMatches: h.find,
  sendHouseChoice: h.choose,
  readHouseView: h.view,
  draftPhotoHashes: h.hashes,
}))
// GAP-03: these test the wizard itself, once «Tienes un borrador» was answered.
vi.mock('../publishDoor', async (orig) => ({
  ...(await orig<typeof import('../publishDoor')>()),
  draftAnswered: () => true,
}))
vi.mock('../publishAs', async (orig) => ({
  ...(await orig<typeof import('../publishAs')>()),
  readPublishAs: vi.fn(async () => h.publishAs),
}))
vi.mock('@/app/features/inmobiliaria/services/membershipService', () => ({ call: vi.fn(), readTeam: vi.fn() }))
vi.mock('@/services/publishService', async (orig) => ({
  ...(await orig<typeof import('@/services/publishService')>()),
  publishListing: h.publishListing,
}))
vi.mock('@/stores/authStore', () => ({
  useAuthStore: (sel: (s: unknown) => unknown) => sel({ user: { id: 'u1', name: 'Carmen Silva' } }),
}))
vi.mock('@/lib/firebase', () => ({ db: {}, functions: {}, storage: {}, auth: { currentUser: { uid: 'u1' } }, app: {} }))
vi.mock('@/lib/analytics', () => ({ AnalyticsLogger: new Proxy({}, { get: () => () => {} }) }))
vi.mock('../CenterPinMap', () => ({ default: () => <div>mapa</div> }))

import PublicarPage from '../PublicarPage'
import { useListingFormStore } from '@/stores/listingFormStore'

const photo = (n: string) => new File([n], `${n}.jpg`, { type: 'image/jpeg' })
const PHOTOS = [photo('a'), photo('b'), photo('c'), photo('d')]

function draftAtUbicacion(over: Record<string, unknown> = {}) {
  const s = useListingFormStore.getState()
  s.updateData({
    photos: PHOTOS,
    operationType: 'venta',
    propertyType: 'casa',
    description: 'Casa amplia con jardín, cerca del parque y de colegios.',
    totalAreaInSquareMeters: 240,
    bedroomCount: 4,
    bathroomCount: 3,
    latitude: -5.19,
    longitude: -80.63,
    calle: 'Av. Grau 425',
    distrito: 'Piura',
    provincia: 'Piura',
    departamento: 'Piura',
    showExactLocation: true,
    ...over,
  })
  s.setStep(3)
}

const MATCH = {
  houseId: 'h1',
  leadPhoto: 'property-photos/x/1.webp',
  distrito: 'Los Ejidos',
  reasons: ['fotos', 'lugar', 'metros'],
  offers: { venta: { onPinCount: 2, minPrice: { amount: 182000, currency: 'USD' } }, alquiler: null },
  yours: false,
}
const VIEW = {
  // Matches her photos 2 and 3 (positions 1 and 2) with the reference hash.
  leadPhotoHashes: ['LEHV6nWB2yk8pyo0adR*.7kCMdnj'],
  bedrooms: 4,
  areaM2: 240,
  rows: [
    { listingId: 'l2', name: 'Grupo Tallán', company: true, photoKey: null, price: 'US$ 182,000' },
    { listingId: 'l1', name: 'Mariana Díaz', company: false, photoKey: null, price: 'US$ 186,000' },
  ],
}

function open() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={['/publicar']}>
        <Routes>
          <Route path="/publicar" element={<PublicarPage />} />
          <Route path="/publicar/listo/:id" element={<div>publicada</div>} />
          <Route path="/app/listings" element={<div>mis propiedades</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

const siguiente = () => fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }))
const onStep = (n: number) => waitFor(() => expect(useListingFormStore.getState().step).toBe(n))

/** The publish engine succeeds at once, as for a person's own transaction. */
function publishSucceeds() {
  h.publishListing.mockImplementation(async () => ({
    listingId: 'listing_p', propertyId: 'property_p', alreadyPublished: false, contentChanged: false,
    media: { photoKeys: ['k1'] },
  }))
}

describe('«La casa ya está en Oqupa» on the website (PUB-21)', () => {
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
    useListingFormStore.getState().reset()
    h.switches = { publishWizard: true, sharedHouses: true }
    h.publishAs = { kind: 'person' }
    for (const f of [h.find, h.choose, h.view, h.hashes, h.publishListing]) f.mockReset()
    h.hashes.mockResolvedValue(['x', 'LEHV6nWB2yk8pyo0adR*.7kCMdnj', 'LEHV6nWB2yk8pyo0adR*.7kCMdnk', 'y'])
    h.view.mockResolvedValue(VIEW)
    h.choose.mockResolvedValue(true)
    h.publishListing.mockImplementation(() => new Promise(() => {}))
  })

  it('switch off: Ubicación goes on to Paso 4 and nothing is asked of the server', async () => {
    h.switches = { publishWizard: true }
    draftAtUbicacion()
    open()
    siguiente()
    await onStep(4)
    expect(h.find).not.toHaveBeenCalled()
  })

  it('no match: Paso 4, as today', async () => {
    h.find.mockResolvedValue([])
    draftAtUbicacion()
    open()
    siguiente()
    await onStep(4)
    expect(h.find).toHaveBeenCalledTimes(1)
    const req = h.find.mock.calls[0]![0]
    expect(req.accountKey).toBe('u1')
    expect(req.draft).toEqual({
      lat: -5.19, lng: -80.63, propertyType: 'casa', totalArea: 240,
      photoHashes: ['x', 'LEHV6nWB2yk8pyo0adR*.7kCMdnj', 'LEHV6nWB2yk8pyo0adR*.7kCMdnk', 'y'], hidesAddress: false,
    })
  })

  it('a hidden address is never matched (ADR-094): Paso 4 without asking', async () => {
    draftAtUbicacion({ showExactLocation: false })
    open()
    siguiente()
    await onStep(4)
    expect(h.find).not.toHaveBeenCalled()
  })

  it('her photos are already in the house: D4, as drawn', async () => {
    h.find.mockResolvedValue([MATCH])
    draftAtUbicacion()
    open()
    siguiente()
    expect(await screen.findByRole('heading', { name: 'Usa tus propias fotos' })).toBeTruthy()
    expect(screen.getByText('Desde US$ 182,000')).toBeTruthy()
    expect(screen.getByText((_, el) => el?.tagName === 'P' && el.textContent === 'Casa · Los Ejidos · 4\u00a0hab. · 240\u00a0m²')).toBeTruthy()
    expect(screen.getByText('Coinciden 2 de tus fotos, el lugar y los metros')).toBeTruthy()
    // Her photos show once the browser has made their previews.
    expect(await screen.findByText('Tus fotos que coinciden')).toBeTruthy()
    expect(screen.getAllByRole('img', { name: /Tu foto que coincide/ }).length).toBe(2)
    expect(screen.getByText('Lo ofrecen 3')).toBeTruthy()
    expect(screen.getByText('Grupo Tallán')).toBeTruthy()
    expect(screen.getByText('Tú')).toBeTruthy()
    // Still step 3: Ubicación's progress, the draft saving itself.
    expect(useListingFormStore.getState().step).toBe(3)
    expect(screen.queryByRole('button', { name: 'Siguiente' })).toBeNull()
    // Not drawn on the web yet: never shown.
    expect(screen.queryByText('Soy el dueño')).toBeNull()
    expect(screen.queryByText('Cómo funciona una casa compartida')).toBeNull()
  })

  it('ATRÁS: back on Ubicación, nothing chosen', async () => {
    h.find.mockResolvedValue([MATCH])
    draftAtUbicacion()
    open()
    siguiente()
    await screen.findByRole('heading', { name: 'Usa tus propias fotos' })
    fireEvent.click(screen.getAllByRole('button', { name: 'Atrás' }).find((b) => b.closest('footer'))!)
    expect(screen.queryByRole('heading', { name: 'Usa tus propias fotos' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Siguiente' })).toBeTruthy()
    expect(useListingFormStore.getState().data.sharedHouse).toBeNull()
  })

  it('SIGUIENTE again with nothing changed reuses the answer (the server counts every ask)', async () => {
    h.find.mockResolvedValue([MATCH])
    draftAtUbicacion()
    open()
    siguiente()
    await screen.findByRole('heading', { name: 'Usa tus propias fotos' })
    fireEvent.click(screen.getAllByRole('button', { name: 'Atrás' }).find((b) => b.closest('footer'))!)
    siguiente()
    await screen.findByRole('heading', { name: 'Usa tus propias fotos' })
    expect(h.find).toHaveBeenCalledTimes(1)
  })

  it('ES LA MISMA: back to Fotos; with her own photos, on to Paso 4; published, the listing joins the house', async () => {
    h.find.mockResolvedValueOnce([MATCH]).mockResolvedValueOnce([{ ...MATCH, reasons: ['lugar', 'metros'] }])
    draftAtUbicacion()
    open()
    siguiente()
    await screen.findByRole('heading', { name: 'Usa tus propias fotos' })
    fireEvent.click(screen.getAllByRole('button', { name: 'Es la misma: cambiar fotos' })[0]!)
    await onStep(1)
    expect(useListingFormStore.getState().data.sharedHouse).toEqual({ houseId: 'h1', choice: 'join' })

    // Her own photos now; through Detalles and Ubicación again.
    h.hashes.mockResolvedValueOnce(['p', 'q', 'r', 's'])
    useListingFormStore.getState().setStep(3)
    await screen.findByRole('button', { name: 'Siguiente' })
    siguiente()
    await onStep(4)
    expect(useListingFormStore.getState().data.sharedHouse).toEqual({ houseId: 'h1', choice: 'join' })

    publishSucceeds()
    useListingFormStore.getState().updateData({ amount: 185000, currency: 'USD' })
    fireEvent.click(await screen.findByRole('button', { name: /^Publicar$/ }))
    await waitFor(() => expect(h.choose).toHaveBeenCalled())
    expect(h.choose.mock.calls[0]![0]).toMatchObject({ accountKey: 'u1', listingId: 'listing_p', choice: { houseId: 'h1', choice: 'join' } })
  })

  it('ES OTRA CASA: on to Paso 4; published, the server is told it is another house', async () => {
    h.find.mockResolvedValue([MATCH])
    draftAtUbicacion()
    open()
    siguiente()
    await screen.findByRole('heading', { name: 'Usa tus propias fotos' })
    fireEvent.click(screen.getAllByRole('button', { name: /Es otra casa/ })[0]!)
    await onStep(4)
    expect(useListingFormStore.getState().data.sharedHouse).toEqual({ houseId: 'h1', choice: 'notSame' })
    publishSucceeds()
    useListingFormStore.getState().updateData({ amount: 185000, currency: 'USD' })
    fireEvent.click(await screen.findByRole('button', { name: /^Publicar$/ }))
    await waitFor(() => expect(h.choose).toHaveBeenCalled())
    expect(h.choose.mock.calls[0]![0].choice).toEqual({ houseId: 'h1', choice: 'notSame' })
  })

  it('the choice failing never stops Publicada (the listing is live)', async () => {
    h.find.mockResolvedValue([MATCH])
    h.choose.mockResolvedValue(false)
    draftAtUbicacion({ sharedHouse: { houseId: 'h1', choice: 'notSame' } })
    useListingFormStore.getState().updateData({ amount: 185000, currency: 'USD' })
    useListingFormStore.getState().setStep(4)
    publishSucceeds()
    open()
    fireEvent.click(await screen.findByRole('button', { name: /^Publicar$/ }))
    await waitFor(() => expect(h.choose).toHaveBeenCalled())
    await waitFor(() => expect(useListingFormStore.getState().publishedListingId).toBe('listing_p'))
  })

  it('a member asks, and answers, as her inmobiliaria', async () => {
    h.publishAs = { kind: 'company', inmId: 'norte', inmName: 'Norte Inmobiliaria', role: 'asesor', seated: true }
    h.find.mockResolvedValue([])
    draftAtUbicacion()
    open()
    await screen.findByRole('button', { name: 'Siguiente' })
    await waitFor(() => expect(screen.queryByText('Cargando')).toBeNull())
    siguiente()
    await onStep(4)
    expect(h.find.mock.calls[0]![0].accountKey).toBe('inm_norte')
  })

  it('without a choice nothing is sent after publishing', async () => {
    draftAtUbicacion()
    useListingFormStore.getState().updateData({ amount: 185000, currency: 'USD' })
    useListingFormStore.getState().setStep(4)
    publishSucceeds()
    open()
    fireEvent.click(await screen.findByRole('button', { name: /^Publicar$/ }))
    await waitFor(() => expect(useListingFormStore.getState().publishedListingId).toBe('listing_p'))
    expect(h.choose).not.toHaveBeenCalled()
  })

  it('switch off: a choice left in the draft is never sent', async () => {
    h.switches = { publishWizard: true }
    draftAtUbicacion({ sharedHouse: { houseId: 'h1', choice: 'join' } })
    useListingFormStore.getState().updateData({ amount: 185000, currency: 'USD' })
    useListingFormStore.getState().setStep(4)
    publishSucceeds()
    open()
    fireEvent.click(await screen.findByRole('button', { name: /^Publicar$/ }))
    await waitFor(() => expect(useListingFormStore.getState().publishedListingId).toBe('listing_p'))
    expect(h.choose).not.toHaveBeenCalled()
  })
})
