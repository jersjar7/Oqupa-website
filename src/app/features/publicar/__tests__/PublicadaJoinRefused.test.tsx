// @vitest-environment jsdom
// PUB-21b (concept D15 w-pubjoin-refused) — published, but the server refused
// to add her listing to the house: Publicada says it is live, alone, and why
// (only the reasons we know), and offers REVISAR MI PUBLICACIÓN.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

const h = vi.hoisted(() => ({ answer: null as Promise<unknown> | null }))
vi.mock('@/lib/capabilitySwitches', () => ({ useCapabilitySwitch: () => false }))
vi.mock('@/services/firestoreService', () => ({ firestoreService: { getListingWithProperty: () => new Promise(() => {}) } }))
vi.mock('../sharedHouse/houseService', () => ({ joinAnswerFor: () => h.answer, ownerWaitFor: () => null }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: () => ({ user: null }) }))
vi.mock('@/components/ShareFormatModal', () => ({ default: () => null }))

import PublicadaPage from '../PublicadaPage'

const STATE = {
  listingId: 'L1',
  card: { operation: 'venta', price: 'US$ 185,000', typeLabel: 'Casa', address: 'Av. Grau 425, Piura' },
  photoKey: null, point: { lat: -5.19, lng: -80.63 }, propertyType: 'casa', wantsHelp: false, byLine: 'Dueño directo', byCompany: false,
}

function open() {
  return render(
    <MemoryRouter initialEntries={[{ pathname: '/publicar/listo/L1', state: STATE }]}>
      <Routes><Route path="/publicar/listo/:id" element={<PublicadaPage />} /></Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => { h.answer = null })

describe('Publicada after a join (D15)', () => {
  it('refused: «Publicada pero sola», the reason, and REVISAR MI PUBLICACIÓN', async () => {
    h.answer = Promise.resolve({ kind: 'refused', message: 'Tu publicación no coincide con esa casa. Revisa la ubicación, los metros o las fotos.' })
    open()
    const box = await screen.findByRole('status')
    expect(box.textContent).toContain('No pudimos sumarla a esa casa')
    expect(box.textContent).toContain('Tu publicación está activa, sola.')
    expect(screen.getByRole('button', { name: 'Revisar mi publicación' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Ver en el mapa' })).toBeNull()
  })
  it('an unknown server message is never shown', async () => {
    h.answer = Promise.resolve({ kind: 'refused', message: 'INTERNAL: stack trace' })
    open()
    const box = await screen.findByRole('status')
    expect(box.textContent).not.toContain('INTERNAL')
  })
  it('applied, lost, or no join: Publicada as before', async () => {
    h.answer = Promise.resolve({ kind: 'applied' })
    open()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Ver en el mapa' })).toBeTruthy())
    expect(screen.queryByText('No pudimos sumarla a esa casa')).toBeNull()
  })
})
