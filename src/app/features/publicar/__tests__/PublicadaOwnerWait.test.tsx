// @vitest-environment jsdom
// PUB-41 — Publicada after «Sí, soy el dueño»: the offer is waiting for her DNI, not on the map, so the page says
// so (E24's words) and offers CONFIRMAR CON MI DNI instead of «Ver en el mapa». CONTINUAR on D13 opens the check.
import { describe, it, expect, vi, beforeEach, beforeAll } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

const h = vi.hoisted(() => ({ wait: null as Promise<unknown> | null, now: false }))
vi.mock('@/lib/capabilitySwitches', () => ({ useCapabilitySwitch: () => false }))
vi.mock('@/services/firestoreService', () => ({ firestoreService: { getListingWithProperty: () => new Promise(() => {}) } }))
vi.mock('../sharedHouse/houseService', () => ({ joinAnswerFor: () => null, ownerWaitFor: () => h.wait }))
vi.mock('@/app/features/sharedHouseOwner/ownerIntent', () => ({ ownerDniIntentFor: () => h.now }))
vi.mock('@/app/features/sharedHouseOwner/OwnerDniDialog', () => ({
  default: ({ open, houseId }: { open: boolean; houseId: string | null }) => (open ? <div data-testid="dni">{houseId}</div> : null),
}))
vi.mock('@/stores/authStore', () => ({ useAuthStore: () => ({ user: null }) }))
vi.mock('@/components/ShareFormatModal', () => ({ default: () => null }))

import PublicadaPage from '../PublicadaPage'

const STATE = {
  listingId: 'L1',
  card: { operation: 'venta', price: 'US$ 185,000', typeLabel: 'Casa', address: 'Av. Grau 425, Piura' },
  photoKey: null, point: { lat: -5.19, lng: -80.63 }, propertyType: 'casa', wantsHelp: false, byLine: 'Dueño directo', byCompany: false,
}
const open = () => render(
  <MemoryRouter initialEntries={[{ pathname: '/publicar/listo/L1', state: STATE }]}>
    <Routes><Route path="/publicar/listo/:id" element={<PublicadaPage />} /></Routes>
  </MemoryRouter>,
)

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function showModal() { this.setAttribute('open', '') }
  HTMLDialogElement.prototype.close = function close() { this.removeAttribute('open') }
})
beforeEach(() => { h.wait = null; h.now = false })

describe('Publicada while the offer waits for her DNI', () => {
  it('says «Esperando tu DNI», why, the day it turns off, and offers CONFIRMAR CON MI DNI, not «Ver en el mapa»', async () => {
    h.wait = Promise.resolve({ ok: true, state: 'waiting', deadline: new Date(Date.UTC(2026, 11, 30, 17)), houseId: 'H1' })
    open()
    expect(await screen.findByRole('heading', { name: 'Esperando tu DNI' })).toBeTruthy()
    expect(screen.getByText(/No se ve en el mapa hasta que confirmes que eres el dueño\. Si no confirmas antes del 30 de diciembre, se desactiva\./)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Confirmar con mi DNI' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Ver en el mapa' })).toBeNull()
    expect(screen.queryByTestId('dni')).toBeNull()
  })
  it('after CONTINUAR on D13 the check opens by itself, for the house', async () => {
    h.wait = Promise.resolve({ ok: true, state: 'waiting', deadline: null, houseId: 'H1' })
    h.now = true
    open()
    expect((await screen.findByTestId('dni')).textContent).toBe('H1')
  })
  it('the server did not make it wait (alone, review, refused): Publicada as before', async () => {
    for (const out of [{ ok: true, state: 'alone', deadline: null, houseId: null }, { ok: true, state: 'review', deadline: null, houseId: 'H1' }, { ok: false, message: '' }]) {
      h.wait = Promise.resolve(out)
      const { unmount } = open()
      await waitFor(() => expect(screen.getByRole('button', { name: 'Ver en el mapa' })).toBeTruthy())
      expect(screen.getByRole('heading', { name: 'Publicada' })).toBeTruthy()
      unmount()
    }
  })
})
