// @vitest-environment jsdom
// PE-01 (ADR-096, concept D20/D21/D3): Paso 3 with the `peruWide` switch on —
// the search says «Busca una dirección en Perú», the address reads back as
// distrito, provincia, departamento, and SIGUIENTE is off while the pin is
// across the border.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, act } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

const sw = vi.hoisted(() => ({ on: true }))
vi.mock('@/lib/capabilitySwitches', async (orig) => ({
  ...(await orig<typeof import('@/lib/capabilitySwitches')>()),
  useCapabilitySwitch: (name: string) => (name === 'peruWide' ? sw.on : false),
}))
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
vi.mock('../CenterPinMap', () => ({
  default: ({ onOutside }: { onOutside?: (v: boolean) => void }) => (
    <div>
      mapa
      <button type="button" onClick={() => onOutside?.(true)}>pin en Ecuador</button>
      <button type="button" onClick={() => onOutside?.(false)}>pin en Perú</button>
    </div>
  ),
}))

import PublicarPage from '../PublicarPage'
import { useListingFormStore } from '@/stores/listingFormStore'

function openOnStep3() {
  useListingFormStore.getState().setStep(3)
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

describe('Publicar Paso 3, PE-01', () => {
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
    useListingFormStore.getState().reset()
    sw.on = true
  })

  it('switch on: «Busca una dirección en Perú»', async () => {
    openOnStep3()
    expect(await screen.findByPlaceholderText('Busca una dirección en Perú')).toBeTruthy()
  })

  it('switch off: the old placeholder', async () => {
    sw.on = false
    openOnStep3()
    expect(await screen.findByPlaceholderText('Busca la calle y el número')).toBeTruthy()
  })

  it('a pin across the border turns SIGUIENTE off until it is moved back (D21)', async () => {
    openOnStep3()
    const siguiente = () => ({ disabled: screen.getByRole('button', { name: 'Siguiente' }).getAttribute('aria-disabled') === 'true' })
    await screen.findByText('pin en Ecuador')
    expect(siguiente().disabled).toBe(false)
    act(() => screen.getByText('pin en Ecuador').click())
    expect(siguiente().disabled).toBe(true)
    act(() => screen.getByText('pin en Perú').click())
    expect(siguiente().disabled).toBe(false)
  })

  it('the address reads back as «Castilla, Piura, Piura» (D3)', async () => {
    useListingFormStore.getState().updateData({
      latitude: -5.2, longitude: -80.62, calle: 'Jr. Moquegua 412', distrito: 'Castilla', provincia: 'Piura', departamento: 'Piura',
    })
    openOnStep3()
    expect(await screen.findByText('Castilla, Piura, Piura')).toBeTruthy()
  })
})
