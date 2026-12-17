// @vitest-environment jsdom
// GAP-03 — Publicar on the website: «Tienes un borrador» before a half-made
// draft is reopened (w-pubresume), and publishing that failed at Paso 4 says
// so by the button, keeps the draft, and REINTENTAR publishes once
// (w-pub-failed).
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

const h = vi.hoisted(() => ({ publishListing: vi.fn() }))

vi.mock('../publishAs', async (orig) => ({
  ...(await orig<typeof import('../publishAs')>()),
  readPublishAs: vi.fn().mockResolvedValue({ kind: 'person' }),
}))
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
import { PublishError } from '@/services/publishService'
import { markDraftAnswered } from '../publishDoor'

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
    distrito: 'Castilla',
    provincia: 'Piura',
    departamento: 'Piura',
    amount: 185000,
    currency: 'USD',
  })
  s.setStep(4)
}

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  useListingFormStore.getState().reset()
  h.publishListing.mockReset()
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) { this.setAttribute('open', '') }
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) { this.removeAttribute('open') }
})

describe('«Tienes un borrador» (D17)', () => {
  it('a half-made draft asks first, naming it and its step', async () => {
    useListingFormStore.getState().updateData({ photos: [photo()], propertyType: 'casa', distrito: 'Castilla' })
    useListingFormStore.getState().setStep(2)
    open()
    const dialog = await screen.findByRole('dialog', { name: 'Tienes un borrador' })
    expect(within(dialog).getByText('Casa en Castilla')).toBeTruthy()
    expect(within(dialog).getByText('Vas en el paso 2 de 4')).toBeTruthy()
    expect(within(dialog).getByRole('button', { name: 'Seguir donde quedé' })).toBeTruthy()
    expect(within(dialog).getByRole('button', { name: 'Empezar otra' })).toBeTruthy()
  })

  it('SEGUIR DONDE QUEDÉ keeps the draft on its step', async () => {
    useListingFormStore.getState().updateData({ photos: [photo()], propertyType: 'casa' })
    useListingFormStore.getState().setStep(2)
    open()
    fireEvent.click(await screen.findByRole('button', { name: 'Seguir donde quedé' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Tienes un borrador' })).toBeNull())
    expect(useListingFormStore.getState().step).toBe(2)
    expect(useListingFormStore.getState().data.propertyType).toBe('casa')
  })

  it('Empezar otra starts on Paso 1 with an empty draft', async () => {
    useListingFormStore.getState().updateData({ photos: [photo()], propertyType: 'casa' })
    useListingFormStore.getState().setStep(2)
    open()
    fireEvent.click(await screen.findByRole('button', { name: 'Empezar otra' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Tienes un borrador' })).toBeNull())
    const s = useListingFormStore.getState()
    expect(s.step).toBe(1)
    expect(s.data.photos.length).toBe(0)
    expect(s.data.propertyType).toBe('')
    // A new draft starts with help on, as drawn (ADR-071 #7).
    expect(s.data.wantsRealtorHelp).toBe(true)
  })

  it('asked once: a draft already answered for opens straight on its step', async () => {
    useListingFormStore.getState().updateData({ photos: [photo()], propertyType: 'casa' })
    useListingFormStore.getState().setStep(2)
    markDraftAnswered(useListingFormStore.getState().publishId)
    open()
    expect(await screen.findByRole('radiogroup', { name: '¿Vendes o alquilas?' })).toBeTruthy()
    expect(screen.queryByRole('dialog', { name: 'Tienes un borrador' })).toBeNull()
  })

  it('while asked, the browser\'s back cannot move the step underneath', async () => {
    useListingFormStore.getState().updateData({ photos: [photo()], propertyType: 'casa' })
    useListingFormStore.getState().setStep(3)
    open()
    await screen.findByRole('dialog', { name: 'Tienes un borrador' })
    expect(useListingFormStore.getState().navigationLocked).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Seguir donde quedé' }))
    await waitFor(() => expect(useListingFormStore.getState().navigationLocked).toBe(false))
  })

  it('no draft: nothing asked', async () => {
    open()
    expect(await screen.findByRole('heading', { name: 'Agrega fotos' })).toBeTruthy()
    expect(screen.queryByRole('dialog', { name: 'Tienes un borrador' })).toBeNull()
  })
})

describe('publishing failed at Paso 4 (D19)', () => {
  it('the red line by the button, REINTENTAR, the draft kept; one retry publishes once', async () => {
    fullDraft()
    markDraftAnswered(useListingFormStore.getState().publishId)
    const offline = new PublishError(Object.assign(new Error('net'), { code: 'unavailable' }), { online: false, signedIn: true })
    h.publishListing.mockRejectedValueOnce(offline)
    h.publishListing.mockImplementation(() => new Promise(() => {}))
    open()
    fireEvent.click(await screen.findByRole('button', { name: 'Publicar' }))
    const line = await screen.findByTestId('publish-failed')
    expect(line.textContent).toBe('No se pudo publicar. Revisa tu internet. Tu borrador está guardado.')
    // Said once: by the button, not again inside the page.
    expect(screen.queryAllByText(/No tienes conexión a internet/).length).toBe(0)
    const retry = screen.getByRole('button', { name: /Reintentar/i })
    expect(useListingFormStore.getState().data.amount).toBe(185000)
    expect(useListingFormStore.getState().data.photos.length).toBe(3)
    fireEvent.click(retry)
    fireEvent.click(retry)
    await waitFor(() => expect(h.publishListing).toHaveBeenCalledTimes(2))
    expect(screen.queryByTestId('publish-failed')).toBeNull()
  })

  it('another cause keeps its own words, and says the draft is kept', async () => {
    fullDraft()
    markDraftAnswered(useListingFormStore.getState().publishId)
    h.publishListing.mockRejectedValueOnce(new PublishError(Object.assign(new Error('x'), { code: 'internal' }), { online: true, signedIn: true }))
    open()
    fireEvent.click(await screen.findByRole('button', { name: 'Publicar' }))
    const line = await screen.findByTestId('publish-failed')
    expect(line.textContent).toMatch(/Tu borrador está guardado\.$/)
    expect(line.textContent).not.toMatch(/Revisa tu internet/)
    // A change to the draft clears it: it was about that attempt.
    useListingFormStore.getState().updateData({ amount: 190000 })
    await waitFor(() => expect(screen.queryByTestId('publish-failed')).toBeNull())
  })
})
