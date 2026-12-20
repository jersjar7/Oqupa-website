// @vitest-environment jsdom
// PUB-21 — Paso 4 for a member of an inmobiliaria who publishes a house
// (concept D6 w-pub4-agent): «¿De quién es la casa?», the line about who
// keeps it, and the owner's written authorisation (LST-04's lawyer-approved
// words). PUBLICAR stays grey until the box is ticked. Behind the
// `listingAuthorisation` switch: off, Paso 4 is PUB-19's, exactly.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

const h = vi.hoisted(() => ({
  switches: {} as Record<string, boolean>,
  publishAs: null as unknown,
  call: vi.fn(),
  upload: vi.fn(),
  publishListing: vi.fn(),
  readTeam: vi.fn(),
}))

vi.mock('@/lib/capabilitySwitches', () => ({
  useCapabilitySwitch: (name: string) => h.switches[name] === true,
  useCapabilitySwitchState: (name: string) => h.switches[name] === true,
}))
vi.mock('@/app/features/listings/authorisation/authorisationService', () => ({ uploadAuthorisation: h.upload }))
// GAP-03: these test the wizard itself, once «Tienes un borrador» was answered.
vi.mock('../publishDoor', async (orig) => ({
  ...(await orig<typeof import('../publishDoor')>()),
  draftAnswered: () => true,
}))
vi.mock('../publishAs', async (orig) => ({
  ...(await orig<typeof import('../publishAs')>()),
  readPublishAs: vi.fn(async () => h.publishAs),
}))
vi.mock('@/app/features/inmobiliaria/services/membershipService', () => ({ call: h.call, readTeam: h.readTeam }))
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

const seated = { kind: 'company', inmId: 'norte', inmName: 'Norte Inmobiliaria', role: 'asesor', seated: true }
const TICK = 'Declaro que tengo la autorización escrita del dueño para publicar esta propiedad'

function open() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={['/publicar']}>
        <Routes>
          <Route path="/publicar" element={<PublicarPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}
const photo = () => new File(['x'], 'a.jpg', { type: 'image/jpeg' })
function fullDraft() {
  const s = useListingFormStore.getState()
  s.updateData({
    photos: [photo(), photo(), photo()],
    operationType: 'venta',
    propertyType: 'casa',
    description: 'Casa amplia con jardín, cerca del parque y de colegios.',
    totalAreaInSquareMeters: 120,
    bedroomCount: 3,
    bathroomCount: 2,
    latitude: -5.19,
    longitude: -80.63,
    calle: 'Av. Grau 425',
    distrito: 'Piura',
    provincia: 'Piura',
    departamento: 'Piura',
    amount: 185000,
    currency: 'USD',
  })
  s.setStep(4)
}

async function runSave() {
  await waitFor(() => expect(h.publishListing).toHaveBeenCalled())
  const req = h.publishListing.mock.calls[0]![0]
  h.call.mockResolvedValue({ ok: true })
  await req.save({ propertyId: 'property_x', listingId: 'listing_x', property: { specs: {}, currentPrice: {}, location: {}, media: {} }, listing: { price: {}, media: {} }, hash: 'h', onRead: () => {} })
  return h.call.mock.calls[0]![0]
}
const publicar = () => screen.getByRole('button', { name: /^Publicar$/ })

describe('Paso 4 · un asesor publica: la autorización (PUB-21, D6)', () => {
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
    useListingFormStore.getState().reset()
    h.switches = { publishWizard: true, listingAuthorisation: true }
    h.publishAs = seated
    h.call.mockReset()
    h.upload.mockReset()
    h.publishListing.mockReset()
    h.publishListing.mockImplementation(() => new Promise(() => {}))
  })

  it('as drawn: the title, the choice on «De un cliente», the line, the box; PUBLICAR grey with the hint', async () => {
    fullDraft()
    open()
    expect(await screen.findByRole('heading', { name: 'Precio y autorización' })).toBeTruthy()
    for (const bar of screen.getAllByRole('progressbar', { name: 'Publicar: paso 4 de 4' })) expect(bar.getAttribute('aria-valuetext')).toBe('Paso 4 de 4: Precio y autorización')
    const group = screen.getByRole('radiogroup', { name: '¿De quién es la casa?' })
    expect(within(group).getByRole('radio', { name: 'De un cliente' }).getAttribute('aria-checked')).toBe('true')
    expect(within(group).getByRole('radio', { name: 'Mía' }).getAttribute('aria-checked')).toBe('false')
    expect(screen.getByText('Se publica como Norte Inmobiliaria, contigo a cargo, y se queda con Norte Inmobiliaria si te vas.')).toBeTruthy()
    // D6 draws this line in place of PUB-19's card.
    expect(screen.queryByText('Se publica a nombre de Norte Inmobiliaria')).toBeNull()
    expect(screen.getByRole('checkbox', { name: TICK })).toBeTruthy()
    expect(screen.getByText('Oqupa no la revisa ni la publica. La muestras si el dueño u Oqupa la piden.')).toBeTruthy()
    expect(screen.getAllByText('Marca la casilla para publicar').length).toBeGreaterThan(0)
    expect((publicar() as HTMLButtonElement).disabled).toBe(true)
    // Not built: the request to the owner needs a server that does not exist yet.
    expect(screen.queryByText(/Pedir la autorización al dueño/i)).toBeNull()
  })

  it('ticked: PUBLICAR works, and listing.create carries the declaration', async () => {
    fullDraft()
    open()
    fireEvent.click(await screen.findByRole('checkbox', { name: TICK }))
    expect((publicar() as HTMLButtonElement).disabled).toBe(false)
    fireEvent.click(publicar())
    const sent = await runSave()
    expect(sent.command).toBe('listing.create')
    expect(sent.args.ownership).toBe('client')
    expect(sent.args.authorisation).toEqual({ declared: true })
    expect(h.upload).not.toHaveBeenCalled()
  })

  it('a copy attached goes to the inmobiliaria\'s private folder before publishing, and its key with the declaration', async () => {
    h.upload.mockResolvedValue('listingAuthorisations/norte/u1/5-carta.pdf')
    fullDraft()
    open()
    fireEvent.click(await screen.findByRole('checkbox', { name: TICK }))
    const input = screen.getByTestId('authorisation-file') as HTMLInputElement
    fireEvent.change(input, { target: { files: [new File(['%PDF'], 'carta.pdf', { type: 'application/pdf' })] } })
    expect(await screen.findByText('carta.pdf')).toBeTruthy()
    fireEvent.click(publicar())
    const sent = await runSave()
    expect(h.upload).toHaveBeenCalledWith(expect.objectContaining({ uid: 'u1', account: 'norte' }))
    expect(sent.args.authorisation).toEqual({ declared: true, fileKey: 'listingAuthorisations/norte/u1/5-carta.pdf' })
  })

  it('a copy that cannot be uploaded publishes nothing, and says so', async () => {
    h.upload.mockRejectedValue(new Error('storage/unauthorized'))
    fullDraft()
    open()
    fireEvent.click(await screen.findByRole('checkbox', { name: TICK }))
    fireEvent.change(screen.getByTestId('authorisation-file'), { target: { files: [new File(['%PDF'], 'carta.pdf', { type: 'application/pdf' })] } })
    fireEvent.click(publicar())
    expect(await screen.findByText('No pudimos adjuntar la autorización. Súbela otra vez.')).toBeTruthy()
    expect(h.publishListing).not.toHaveBeenCalled()
  })

  it('changing whose house it is asks for the tick again (a declaration is never carried over)', async () => {
    fullDraft()
    open()
    fireEvent.click(await screen.findByRole('checkbox', { name: TICK }))
    const group = screen.getByRole('radiogroup', { name: '¿De quién es la casa?' })
    fireEvent.click(within(group).getByRole('radio', { name: 'Mía' }))
    fireEvent.click(within(group).getByRole('radio', { name: 'De un cliente' }))
    expect(screen.getByRole('checkbox', { name: TICK }).getAttribute('aria-checked')).toBe('false')
    expect((publicar() as HTMLButtonElement).disabled).toBe(true)
  })

  it('«Mía»: no box, PUBLICAR works, and she declares it hers', async () => {
    fullDraft()
    open()
    const group = await screen.findByRole('radiogroup', { name: '¿De quién es la casa?' })
    fireEvent.click(within(group).getByRole('radio', { name: 'Mía' }))
    expect(screen.queryByRole('checkbox', { name: TICK })).toBeNull()
    expect((publicar() as HTMLButtonElement).disabled).toBe(false)
    fireEvent.click(publicar())
    const sent = await runSave()
    expect(sent.args.ownership).toBe('own')
    expect(sent.args.authorisation).toBeUndefined()
  })

  it('switch off: PUB-19\'s Paso 4, exactly — nothing asked, nothing sent', async () => {
    h.switches = { publishWizard: true }
    fullDraft()
    open()
    expect(await screen.findByText('Se publica a nombre de Norte Inmobiliaria')).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Precio y ayuda' })).toBeTruthy()
    expect(screen.queryByRole('radiogroup', { name: '¿De quién es la casa?' })).toBeNull()
    expect(screen.queryByRole('checkbox', { name: TICK })).toBeNull()
    fireEvent.click(publicar())
    const sent = await runSave()
    expect(sent.args.ownership).toBeUndefined()
    expect(sent.args.authorisation).toBeUndefined()
  })

  it('a person publishing her own house never sees it', async () => {
    h.publishAs = { kind: 'person' }
    fullDraft()
    open()
    expect(await screen.findByRole('heading', { name: 'Precio y ayuda' })).toBeTruthy()
    expect(screen.queryByRole('radiogroup', { name: '¿De quién es la casa?' })).toBeNull()
    expect((publicar() as HTMLButtonElement).disabled).toBe(false)
  })
})

describe('Paso 4 · la administradora que no atiende (PUB-21b, D14)', () => {
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
    useListingFormStore.getState().reset()
    h.switches = { publishWizard: true, listingAuthorisation: true }
    h.publishAs = { kind: 'company', inmId: 'norte', inmName: 'Norte Inmobiliaria', role: 'admin', seated: false }
    h.call.mockReset()
    h.readTeam.mockReset().mockResolvedValue({ ok: true, team: { members: [
      { uid: 'ana', name: 'Ana Torres', photoKey: null, role: 'asesor', attends: true, titular: false, defaultAssignee: true },
    ] } })
    h.upload.mockReset()
    h.publishListing.mockReset()
    h.publishListing.mockImplementation(() => new Promise(() => {}))
  })

  it('asks «¿De quién es la casa?» too, and listing.create carries her choice', async () => {
    fullDraft()
    open()
    const group = await screen.findByRole('radiogroup', { name: '¿De quién es la casa?' })
    expect(within(group).getByRole('radio', { name: 'De un cliente' }).getAttribute('aria-checked')).toBe('true')
    expect(screen.getByText('Se publica a nombre de Norte Inmobiliaria.')).toBeTruthy()
    await screen.findByRole('radiogroup', { name: 'Quién atiende' })
    fireEvent.click(screen.getByRole('checkbox', { name: TICK }))
    fireEvent.click(publicar())
    const sent = await runSave()
    expect(sent.command).toBe('listing.create')
    expect(sent.args.ownership).toBe('client')
    expect(sent.args.authorisation).toEqual({ declared: true })
    expect(sent.args.asesorUid).toBe('ana')
  })

  it('switch off: not asked, and the page is «Precio y quién atiende» (COV-05, w-pub4-admin)', async () => {
    h.switches = { publishWizard: true }
    fullDraft()
    open()
    await screen.findByRole('heading', { name: 'Precio y quién atiende' })
    for (const bar of screen.getAllByRole('progressbar', { name: 'Publicar: paso 4 de 4' })) expect(bar.getAttribute('aria-valuetext')).toBe('Paso 4 de 4: Precio y quién atiende')
    expect(screen.queryByRole('radiogroup', { name: '¿De quién es la casa?' })).toBeNull()
  })
})
