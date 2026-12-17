// @vitest-environment jsdom
// PUB-19 (ADR-082, ADR-086 #6): a member of an inmobiliaria publishes from
// the website with no name to choose. Paso 4 says "Se publica a nombre de
// {inmobiliaria}" and "A cargo: {asesor}"; an administradora who does not
// attend chooses "Quién atiende", starting on the team's default asesor.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { PublishAs } from '../publishAs'

const h = vi.hoisted(() => ({
  publishAs: { kind: 'person' } as unknown,
  readTeam: vi.fn(),
  call: vi.fn(),
  publishListing: vi.fn(),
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

const seated: PublishAs = { kind: 'company', inmId: 'norte', inmName: 'Norte Inmobiliaria', role: 'asesor', seated: true }
const pureAdmin: PublishAs = { ...seated, role: 'admin', seated: false }

const member = (uid: string, name: string, extra: Record<string, unknown> = {}) => ({
  uid, name, photoKey: null, role: 'asesor', attends: true, titular: false, defaultAssignee: false, ...extra,
})
const team = (members: unknown[]) => ({ ok: true, team: { members } })

function open() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={['/publicar']}>
        <Routes>
          <Route path="/publicar" element={<PublicarPage />} />
          <Route path="/app/listings" element={<div>mis propiedades</div>} />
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

/** The save step the page handed publishListing, run as the engine would. */
async function runSave() {
  await waitFor(() => expect(h.publishListing).toHaveBeenCalled())
  const req = h.publishListing.mock.calls[0]![0]
  expect(typeof req.save).toBe('function')
  h.call.mockResolvedValue({ ok: true })
  await req.save({ propertyId: 'property_x', listingId: 'listing_x', property: { specs: {}, currentPrice: {}, location: {}, media: {} }, listing: { price: {}, media: {} }, hash: 'h', onRead: () => {} })
  return h.call.mock.calls[0]![0]
}

describe('Publicar as a member of an inmobiliaria (PUB-19)', () => {
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
    useListingFormStore.getState().reset()
    h.readTeam.mockReset()
    h.call.mockReset()
    h.publishListing.mockReset()
    h.publishListing.mockImplementation(() => new Promise(() => {}))
  })

  it('a seated member sees whose name and who is in charge, and chooses nothing', async () => {
    h.publishAs = seated
    fullDraft()
    open()
    expect(await screen.findByText('Se publica a nombre de Norte Inmobiliaria')).toBeTruthy()
    expect(screen.getByText('A cargo: Carmen Silva')).toBeTruthy()
    expect(screen.queryByRole('radiogroup', { name: 'Quién atiende' })).toBeNull()
    expect(screen.queryByText(/Publicas como/)).toBeNull()
    expect(h.readTeam).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: /^Publicar$/ }))
    const sent = await runSave()
    expect(sent.accountKey).toBe('inm_norte')
    expect(sent.args.asesorUid).toBeUndefined()
    expect(sent.args.withoutAsesor).toBeUndefined()
  })

  it('an administradora who does not attend: "Quién atiende" starts on the default, and her pick is sent', async () => {
    h.publishAs = pureAdmin
    h.readTeam.mockResolvedValue(team([
      member('elena', 'Elena Ruiz', { role: 'admin', attends: false }),
      member('beto', 'Beto Paz'),
      member('ana', 'Ana Torres', { defaultAssignee: true }),
    ]))
    fullDraft()
    open()
    const group = await screen.findByRole('radiogroup', { name: 'Quién atiende' })
    expect(h.readTeam).toHaveBeenCalledWith('norte')
    const ana = within(group).getByRole('radio', { name: /Ana Torres/ })
    expect(ana.getAttribute('aria-checked')).toBe('true')
    expect(within(group).queryByRole('radio', { name: /Elena Ruiz/ })).toBeNull()
    expect(screen.getByText('Se publica a nombre de Norte Inmobiliaria')).toBeTruthy()
    expect(screen.getByText('A cargo: Ana Torres. Le avisamos al publicar.')).toBeTruthy()

    fireEvent.click(within(group).getByRole('radio', { name: /Beto Paz/ }))
    expect(screen.getByText('A cargo: Beto Paz. Le avisamos al publicar.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /^Publicar$/ }))
    const sent = await runSave()
    expect(sent.args.asesorUid).toBe('beto')
    expect(sent.args.withoutAsesor).toBeUndefined()
  })

  it('… "Sin asesor" is always a choice, and is sent as such', async () => {
    h.publishAs = pureAdmin
    h.readTeam.mockResolvedValue(team([member('ana', 'Ana Torres', { defaultAssignee: true })]))
    fullDraft()
    open()
    const group = await screen.findByRole('radiogroup', { name: 'Quién atiende' })
    fireEvent.click(within(group).getByRole('radio', { name: /Sin asesor/ }))
    fireEvent.click(screen.getByRole('button', { name: /^Publicar$/ }))
    const sent = await runSave()
    expect(sent.args.withoutAsesor).toBe(true)
    expect(sent.args.asesorUid).toBeUndefined()
  })

  it('… with no default asesor nothing is chosen for her, and PUBLICAR asks her to choose', async () => {
    h.publishAs = pureAdmin
    h.readTeam.mockResolvedValue(team([member('beto', 'Beto Paz')]))
    fullDraft()
    open()
    const group = await screen.findByRole('radiogroup', { name: 'Quién atiende' })
    expect(within(group).getAllByRole('radio').every((r) => r.getAttribute('aria-checked') === 'false')).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: /^Publicar$/ }))
    expect((await screen.findAllByText('Elige quién atiende a los compradores.')).length).toBeGreaterThan(0)
    expect(h.publishListing).not.toHaveBeenCalled()
  })

  it('… a team that cannot be read says so, offers to try again, and publishes nothing', async () => {
    h.publishAs = pureAdmin
    h.readTeam
      .mockResolvedValueOnce({ ok: false, thrown: true, code: 'x', message: 'x' })
      .mockResolvedValueOnce(team([member('ana', 'Ana Torres', { defaultAssignee: true })]))
    fullDraft()
    open()
    expect(await screen.findByText('No pudimos cargar tu equipo.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /^Publicar$/ }))
    expect(h.publishListing).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    const group = await screen.findByRole('radiogroup', { name: 'Quién atiende' })
    expect(within(group).getByRole('radio', { name: /Ana Torres/ }).getAttribute('aria-checked')).toBe('true')
  })
})
