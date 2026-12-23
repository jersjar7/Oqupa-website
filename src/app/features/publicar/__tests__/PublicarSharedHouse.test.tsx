// @vitest-environment jsdom
// PUB-21 — publishing a house that is already on Oqupa, from the website
// (concept D4 w-pubdup / m-w-pubdup; LST-02, ADR-094). With the
// `sharedHouses` switch off, publishing is exactly as today.
import { describe, it, expect, vi, beforeEach, beforeAll } from 'vitest'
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
  chooseOutcome: vi.fn(),
  remember: vi.fn(),
  yours: vi.fn(),
}))

vi.mock('@/lib/capabilitySwitches', () => ({
  useCapabilitySwitch: (name: string) => h.switches[name] === true,
  useCapabilitySwitchState: (name: string) => h.switches[name] === true,
}))
vi.mock('../sharedHouse/houseService', () => ({
  findHouseMatches: h.find,
  sendHouseChoice: h.choose,
  sendHouseChoiceOutcome: h.chooseOutcome,
  rememberJoin: h.remember,
  readYourOffer: h.yours,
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
          <Route path="/property/:id" element={<div>la publicación</div>} />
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
    for (const f of [h.find, h.choose, h.view, h.hashes, h.publishListing, h.chooseOutcome, h.remember, h.yours]) f.mockReset()
    h.chooseOutcome.mockResolvedValue({ kind: 'applied' })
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
    // «Soy el dueño» waits on the owner check (PUB-34). PUB-21b: the help page opens in a new tab.
    expect(screen.queryByText('Soy el dueño')).toBeNull()
    const help = screen.getByRole('link', { name: 'Cómo funciona una casa compartida' })
    expect(help.getAttribute('href')).toBe('/ayuda/casas-compartidas')
    expect(help.getAttribute('target')).toBe('_blank')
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
    // PUB-21b: a join's answer is kept for Publicada (D15).
    await waitFor(() => expect(h.remember).toHaveBeenCalledWith('listing_p', expect.any(Function)))
    h.remember.mock.calls[0]![1]()
    await waitFor(() => expect(h.chooseOutcome).toHaveBeenCalled())
    expect(h.chooseOutcome.mock.calls[0]![0]).toMatchObject({ accountKey: 'u1', listingId: 'listing_p', choice: { houseId: 'h1', choice: 'join' } })
    expect(h.choose).not.toHaveBeenCalled()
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
    expect(h.chooseOutcome).not.toHaveBeenCalled()
  })
})

describe('PUB-21b: the other answers after Ubicación (D9, D10, D11)', () => {
  const TEAM = { kind: 'company', inmId: 'norte', inmName: 'Sol del Norte', role: 'asesor', seated: true }
  const PLACE = { ...MATCH, reasons: ['lugar', 'metros'] }
  const YOURS = {
    listingId: 'mine', photoKey: 'property-photos/m/1.webp', price: 'US$ 185,000', facts: 'Casa · Los Ejidos · 4\u00a0hab. · 240\u00a0m²',
    status: { word: 'Disponible', tone: 'success' }, line: 'Tu publicación · desde el 14 dic', open: true,
  }
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
    useListingFormStore.getState().reset()
    h.switches = { publishWizard: true, sharedHouses: true }
    h.publishAs = TEAM
    for (const f of [h.find, h.choose, h.view, h.hashes, h.publishListing, h.chooseOutcome, h.remember, h.yours]) f.mockReset()
    h.chooseOutcome.mockResolvedValue({ kind: 'applied' })
    h.hashes.mockResolvedValue(['p', 'q', 'r', 's'])
    h.view.mockResolvedValue({ ...VIEW, leadPhotoHashes: [] })
    h.choose.mockResolvedValue(true)
  })
  async function toUbicacionAnswer() {
    draftAtUbicacion()
    open()
    await screen.findByRole('button', { name: 'Siguiente' })
    siguiente()
  }

  it('D9: the place and the metres only — «Esta casa ya está en Oqupa», no photo in common, «Así se verá»', async () => {
    h.find.mockResolvedValue([PLACE])
    await toUbicacionAnswer()
    expect(await screen.findByRole('heading', { name: 'Esta casa ya está en Oqupa' })).toBeTruthy()
    expect(screen.getByText('La publicaron otros. Si es la misma, la ofreces junto a ellos, con tus fotos y tu precio.')).toBeTruthy()
    expect(screen.getByText('Coinciden el lugar y los metros. Ninguna foto en común.')).toBeTruthy()
    expect(screen.getByText('Lo ofrecen 3')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Cómo funciona una casa compartida' })).toBeTruthy()
    expect(screen.queryByText('Tus fotos que coinciden')).toBeNull()
  })

  it('D9 SÍ, OFRECERLA TAMBIÉN: on to Paso 4 with «join»; published, the join is sent and kept for Publicada', async () => {
    h.find.mockResolvedValue([PLACE])
    await toUbicacionAnswer()
    await screen.findByRole('heading', { name: 'Esta casa ya está en Oqupa' })
    fireEvent.click(screen.getAllByRole('button', { name: 'Sí, ofrecerla también' })[0]!)
    await onStep(4)
    expect(useListingFormStore.getState().data.sharedHouse).toEqual({ houseId: 'h1', choice: 'join' })
    // SIGUIENTE from Ubicación again does not ask again.
    useListingFormStore.getState().setStep(3)
    await screen.findByRole('button', { name: 'Siguiente' })
    siguiente()
    await onStep(4)
    expect(screen.queryByRole('heading', { name: 'Esta casa ya está en Oqupa' })).toBeNull()
  })

  it('D9 «No, es otra casa»: Paso 4 with «notSame», never asked again', async () => {
    h.find.mockResolvedValue([PLACE])
    await toUbicacionAnswer()
    await screen.findByRole('heading', { name: 'Esta casa ya está en Oqupa' })
    fireEvent.click(screen.getAllByRole('button', { name: 'No, es otra casa' })[0]!)
    await onStep(4)
    expect(useListingFormStore.getState().data.sharedHouse).toEqual({ houseId: 'h1', choice: 'notSame' })
  })

  it('a Dueño directo with a place-only match: Paso 4 as today (her screen is «¿Eres el dueño?», PUB-34)', async () => {
    h.publishAs = { kind: 'person' }
    h.find.mockResolvedValue([PLACE])
    await toUbicacionAnswer()
    await onStep(4)
    expect(screen.queryByRole('heading', { name: 'Esta casa ya está en Oqupa' })).toBeNull()
  })

  it('D11: her inmobiliaria already offers it — «Sol del Norte ya la ofrece», who attends, VER LA PUBLICACIÓN', async () => {
    h.find.mockResolvedValue([{ ...MATCH, yours: true }])
    h.yours.mockResolvedValue({ ...YOURS, line: 'La atiende Lucía Paredes' })
    await toUbicacionAnswer()
    expect(await screen.findByRole('heading', { name: 'Sol del Norte ya la ofrece' })).toBeTruthy()
    expect(h.yours).toHaveBeenCalledWith('h1', 'inm_norte', { company: true })
    expect(screen.getByText('Alguien de tu inmobiliaria ya la publicó. No hace falta publicarla otra vez.')).toBeTruthy()
    expect(screen.getByText('La atiende Lucía Paredes')).toBeTruthy()
    expect(screen.getByText('Disponible')).toBeTruthy()
    fireEvent.click(screen.getAllByRole('button', { name: 'Ver la publicación' })[0]!)
    expect(await screen.findByText('la publicación')).toBeTruthy()
  })

  it('D10: her own listing — «Ya la ofreces»; «Es otra casa · lo revisamos» goes on to Paso 4', async () => {
    h.publishAs = { kind: 'person' }
    h.find.mockResolvedValue([{ ...MATCH, yours: true }])
    h.yours.mockResolvedValue(YOURS)
    await toUbicacionAnswer()
    expect(await screen.findByRole('heading', { name: 'Ya la ofreces' })).toBeTruthy()
    expect(h.yours).toHaveBeenCalledWith('h1', 'u1', { company: false })
    expect(screen.getByText('Esta casa ya está en Mis propiedades. No hace falta publicarla otra vez.')).toBeTruthy()
    expect(screen.getByText('Tu publicación · desde el 14 dic')).toBeTruthy()
    fireEvent.click(screen.getAllByRole('button', { name: /Es otra casa/ })[0]!)
    await onStep(4)
    expect(useListingFormStore.getState().data.sharedHouse).toEqual({ houseId: 'h1', choice: 'notSame' })
  })

  it('D10 on a paused listing: no VER LA PUBLICACIÓN', async () => {
    h.publishAs = { kind: 'person' }
    h.find.mockResolvedValue([{ ...MATCH, yours: true }])
    h.yours.mockResolvedValue({ ...YOURS, open: false })
    await toUbicacionAnswer()
    await screen.findByRole('heading', { name: 'Ya la ofreces' })
    expect(screen.queryByRole('button', { name: 'Ver la publicación' })).toBeNull()
  })

  it('her own offer cannot be read: on to Paso 4, as before', async () => {
    h.find.mockResolvedValue([{ ...MATCH, yours: true }])
    h.yours.mockResolvedValue(null)
    await toUbicacionAnswer()
    await onStep(4)
  })
})

// PUB-41 (D12 w-pubdup-owner, D13 w-pubdup-owner-dni): a Dueño directo whose house others already offer.
import { ownerDniIntentFor } from '@/app/features/sharedHouseOwner/ownerIntent'

describe('PUB-41: «¿Eres el dueño de esta casa?» (D12) and «Confirma que eres tú» (D13)', () => {
  const PLACE = { ...MATCH, reasons: ['lugar', 'metros'] }
  beforeAll(() => {
    // jsdom has no <dialog> methods.
    HTMLDialogElement.prototype.showModal = function showModal() { this.setAttribute('open', '') }
    HTMLDialogElement.prototype.close = function close() { this.removeAttribute('open') }
  })
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
    useListingFormStore.getState().reset()
    h.switches = { publishWizard: true, sharedHouses: true, sharedHouseOwner: true }
    h.publishAs = { kind: 'person' }
    for (const f of [h.find, h.choose, h.view, h.hashes, h.publishListing, h.chooseOutcome, h.remember, h.yours]) f.mockReset()
    h.chooseOutcome.mockResolvedValue({ kind: 'applied' })
    h.hashes.mockResolvedValue(['p', 'q', 'r', 's'])
    h.view.mockResolvedValue({ ...VIEW, leadPhotoHashes: [] })
    h.find.mockResolvedValue([PLACE])
  })
  async function toD12() {
    draftAtUbicacion()
    open()
    await screen.findByRole('button', { name: 'Siguiente' })
    siguiente()
    await screen.findByRole('heading', { name: '¿Eres el dueño de esta casa?' })
  }

  it('shows D12 for a private owner on a place-only match, and nothing is sent yet', async () => {
    await toD12()
    expect(screen.getByText('Cuando confirmemos con tu DNI que eres el dueño, decides el estado de tu casa.')).toBeTruthy()
    expect(screen.getByText('No se publica hasta que confirmes tu DNI.')).toBeTruthy()
    expect(h.choose).not.toHaveBeenCalled()
  })

  it('SÍ, SOY EL DUEÑO opens D13; CONTINUAR goes to Paso 4 with «owner»; published, it is sent and the check opens after publishing', async () => {
    await toD12()
    fireEvent.click(screen.getAllByRole('button', { name: 'Sí, soy el dueño' })[0]!)
    expect(await screen.findByText('Así decides el estado de tu casa. Toma 2 minutos.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }))
    await onStep(4)
    expect(useListingFormStore.getState().data.sharedHouse).toEqual({ houseId: 'h1', choice: 'owner' })
    publishSucceeds()
    useListingFormStore.getState().updateData({ amount: 185000, currency: 'USD' })
    fireEvent.click(await screen.findByRole('button', { name: /^Publicar$/ }))
    await waitFor(() => expect(h.remember).toHaveBeenCalled())
    expect(ownerDniIntentFor('listing_p')).toBe(true)
  })

  it('AHORA NO: the offer waits for her DNI and the check is not opened after publishing', async () => {
    await toD12()
    fireEvent.click(screen.getAllByRole('button', { name: 'Sí, soy el dueño' })[0]!)
    fireEvent.click(await screen.findByRole('button', { name: 'Ahora no' }))
    await onStep(4)
    expect(useListingFormStore.getState().data.sharedHouse).toEqual({ houseId: 'h1', choice: 'owner' })
    publishSucceeds()
    useListingFormStore.getState().updateData({ amount: 185000, currency: 'USD' })
    fireEvent.click(await screen.findByRole('button', { name: /^Publicar$/ }))
    await waitFor(() => expect(h.remember).toHaveBeenCalled())
    expect(ownerDniIntentFor('listing_p')).toBe(false)
  })

  it('«No, es otra casa · lo revisamos»: Paso 4 with «notSame», nothing waits', async () => {
    await toD12()
    fireEvent.click(screen.getAllByRole('button', { name: /No, es otra casa/ })[0]!)
    await onStep(4)
    expect(useListingFormStore.getState().data.sharedHouse).toEqual({ houseId: 'h1', choice: 'notSame' })
  })

  it('switch off, or a member of an inmobiliaria: never asked «¿Eres el dueño?»', async () => {
    h.switches = { publishWizard: true, sharedHouses: true }
    draftAtUbicacion()
    open()
    await screen.findByRole('button', { name: 'Siguiente' })
    siguiente()
    await onStep(4)
    expect(screen.queryByRole('heading', { name: '¿Eres el dueño de esta casa?' })).toBeNull()
  })
})
