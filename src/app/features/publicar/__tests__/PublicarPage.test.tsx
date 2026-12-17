// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

// GAP-03: these test the wizard itself, once «Tienes un borrador» was answered.
vi.mock('../publishDoor', async (orig) => ({
  ...(await orig<typeof import('../publishDoor')>()),
  draftAnswered: () => true,
}))
vi.mock('../publishAs', async (orig) => ({
  ...(await orig<typeof import('../publishAs')>()),
  readPublishAs: vi.fn().mockResolvedValue({ kind: 'person' }),
}))
vi.mock('@/stores/authStore', () => ({
  useAuthStore: (sel: (s: unknown) => unknown) => sel({ user: { id: 'u1', name: 'Carmen Silva' } }),
}))
vi.mock('@/lib/firebase', () => ({ db: {}, functions: {}, storage: {}, auth: { currentUser: { uid: 'u1' } }, app: {} }))
vi.mock('@/lib/analytics', () => ({ AnalyticsLogger: new Proxy({}, { get: () => () => {} }) }))
vi.mock('../CenterPinMap', () => ({ default: () => <div>mapa</div> }))

import PublicarPage from '../PublicarPage'
import { useListingFormStore } from '@/stores/listingFormStore'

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

describe('Publicar (PUB-08)', () => {
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
    useListingFormStore.getState().reset()
  })

  it('opens on Paso 1 de 4 · Fotos with the concept words', async () => {
    open()
    expect(await screen.findByRole('heading', { name: 'Agrega fotos' })).toBeTruthy()
    expect(screen.getAllByText(/Paso 1 de 4/).length).toBeGreaterThan(0)
    expect(screen.getByText('Fotos con luz de día y de cada ambiente ayudan a que la gente entienda el lugar.')).toBeTruthy()
    expect(screen.getAllByText('Así la verán').length).toBeGreaterThan(0)
  })

  it('SIGUIENTE without 3 photos stays and says why', async () => {
    open()
    fireEvent.click(await screen.findByRole('button', { name: 'Siguiente' }))
    expect(await screen.findByText('Agrega al menos 3 fotos.')).toBeTruthy()
    expect(useListingFormStore.getState().step).toBe(1)
  })

  it('with 3 photos it moves to Detalles', async () => {
    useListingFormStore.getState().updateData({ photos: [photo(), photo(), photo()] })
    open()
    fireEvent.click(await screen.findByRole('button', { name: 'Siguiente' }))
    await waitFor(() => expect(useListingFormStore.getState().step).toBe(2))
    expect(screen.getByRole('radiogroup', { name: '¿Vendes o alquilas?' })).toBeTruthy()
  })

  it('a draft left on the older wizard\'s fifth page opens on Precio y ayuda', async () => {
    useListingFormStore.getState().updateData({ photos: [photo(), photo(), photo()], operationType: 'alquiler', rentalDurationType: 'longTerm', propertyType: 'casa' })
    useListingFormStore.getState().setStep(5)
    open()
    expect(await screen.findByRole('heading', { name: 'Precio y ayuda' })).toBeTruthy()
    expect(useListingFormStore.getState().step).toBe(4)
  })

  it('"¿Quieres ayuda de asesores?" starts on for a new draft, and a choice made is kept', async () => {
    open()
    await screen.findByRole('heading', { name: 'Agrega fotos' })
    expect(useListingFormStore.getState().data.wantsRealtorHelp).toBe(true)
  })

  it('keeps an earlier "no" to help', async () => {
    useListingFormStore.getState().updateData({ amount: 500, wantsRealtorHelp: false })
    open()
    await screen.findByRole('heading', { name: 'Agrega fotos' })
    expect(useListingFormStore.getState().data.wantsRealtorHelp).toBe(false)
  })

  it('the X asks before leaving a draft, and the draft stays', async () => {
    useListingFormStore.getState().updateData({ photos: [photo()] })
    open()
    fireEvent.click((await screen.findAllByRole('button', { name: 'Salir de Publicar' }))[0]!)
    expect(await screen.findByText('¿Salir de Publicar?')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Salir' }))
    expect(await screen.findByText('mis propiedades')).toBeTruthy()
    expect(useListingFormStore.getState().data.photos.length).toBe(1)
  })
})
