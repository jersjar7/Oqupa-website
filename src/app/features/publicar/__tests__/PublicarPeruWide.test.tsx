// @vitest-environment jsdom
// PE-01 (ADR-096, concept D20/D21/D3): Paso 3 with the `peruWide` switch on —
// the search says «Busca una dirección en Perú», the address reads back as
// distrito, provincia, departamento, and SIGUIENTE is off while the pin is
// across the border.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, act, waitFor } from '@testing-library/react'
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
const geo = vi.hoisted(() => ({ answer: null as unknown, fail: false }))
vi.mock('firebase/functions', () => ({
  httpsCallable: () => async () => {
    if (geo.fail) throw new Error('timeout')
    return { data: geo.answer }
  },
}))
// PE-04: the national resolver answers from the official outlines (Lima's
// Miraflores here); `nat.offline` = the departamento file could not be fetched.
const nat = vi.hoisted(() => ({ offline: false }))
vi.mock('@/lib/map/districtResolver', () => ({
  DistrictResolver: { load: async () => ({ districtForPin: (lat: number) => (lat > -6.5 && lat < -4 ? { distrito: 'Castilla', provincia: 'Piura', departamento: 'Piura' } : null) }) },
  NationalDistrictResolver: {
    shared: () => ({
      districtAt: async (lat: number) => {
        if (lat === -9.5) return new Promise(() => {}) // never answers
        if (lat === -12.5) return { code: null, district: null, unavailable: false } // outside every district, files read
        if (lat === -4.148) return { code: null, district: null, unavailable: false }
        if (lat > -6.5 && lat < -4) return { code: 'PE200104', district: { distrito: 'Castilla', provincia: 'Piura', departamento: 'Piura' }, unavailable: false }
        if (nat.offline) return { code: null, district: null, unavailable: true }
        return { code: 'PE150122', district: { distrito: 'Miraflores', provincia: 'Lima', departamento: 'Lima' }, unavailable: false }
      },
    }),
  },
}))
// The names index: the Piura coast pin is in Piura's area only.
vi.mock('@/lib/map/peruPlaces', () => ({
  PeruPlaces: { load: async () => ({ departmentsAround: (lat: number) => (lat === -4.148 ? ['PE20'] : ['PE15']) }) },
}))
vi.mock('../CenterPinMap', () => ({
  default: ({ onOutside, onChange }: { onOutside?: (v: boolean) => void; onChange: (lat: number, lng: number) => void }) => (
    <div>
      mapa
      <button type="button" onClick={() => onChange(-12.1255, -77.0294)}>pin en Lima</button>
      <button type="button" onClick={() => onChange(-4.148, -81.062)}>pin en la costa de Piura</button>
      <button type="button" onClick={() => onChange(-9.5, -77.5)}>pin sin respuesta</button>
      <button type="button" onClick={() => onChange(-12.5, -77.2)}>pin en el mar de Lima</button>
      <button type="button" onClick={() => onOutside?.(true)}>pin en Ecuador</button>
      <button type="button" onClick={() => onOutside?.(false)}>pin en Perú</button>
    </div>
  ),
}))

import PublicarPage from '../PublicarPage'
import { fireEvent } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { NationalDistrictChoice, _setNationalDistrictsForTests } from '@/lib/map/nationalDistricts'
import { DISTRICT_LOOKUP_TIMEOUT_MS } from '../PasoUbicacion'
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
    nat.offline = false
  })

  it('switch on: «Busca una dirección en Perú»', async () => {
    openOnStep3()
    expect(await screen.findByPlaceholderText('Busca una dirección en Perú')).toBeTruthy()
  })

  it('the address search box stops at 1000 characters, what the server accepts', async () => {
    openOnStep3()
    const box = (await screen.findByPlaceholderText('Busca una dirección en Perú')) as HTMLInputElement
    expect(box.maxLength).toBe(1000)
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

  it('PE-04: a pin in Lima takes the official outline\'s three names, not Google\'s (D3)', async () => {
    geo.fail = false
    geo.answer = { distrito: 'Lima', provincia: 'Lima', departamento: 'Provincia de Lima' }
    openOnStep3()
    act(() => { (screen.getByText('pin en Lima') as HTMLButtonElement).click() })
    expect(await screen.findByText('Miraflores, Lima, Lima')).toBeTruthy()
    expect(useListingFormStore.getState().data.departamento).toBe('Lima')
  })

  it('PE-04: no signal for Lima\'s outlines: no district, never Piura\'s list (hostile review r1 #2)', async () => {
    nat.offline = true
    geo.fail = false
    geo.answer = { distrito: 'Miraflores', provincia: 'Lima', departamento: 'Lima' }
    openOnStep3()
    await screen.findByText('pin en Lima')
    act(() => { (screen.getByText('pin en Lima') as HTMLButtonElement).click() })
    expect(await screen.findByRole('button', { name: 'Buscar de nuevo' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Elegir el distrito' })).toBeNull()
    expect(useListingFormStore.getState().data.distrito).toBe('')
  })

  it('PE-04: a Piura coast pin between the outlines gets Piura\'s list, as before (hostile review r1 #4, #6)', async () => {
    geo.fail = false
    openOnStep3()
    await screen.findByText('pin en la costa de Piura')
    act(() => { (screen.getByText('pin en la costa de Piura') as HTMLButtonElement).click() })
    expect(await screen.findByRole('button', { name: 'Elegir el distrito' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Buscar de nuevo' })).toBeNull()
  })

  it('FIX-Q-w-pub: a point outside every district (files read) offers the district list, not «Buscar de nuevo», and SIGUIENTE waits (D22)', async () => {
    geo.fail = false
    useListingFormStore.getState().updateData({ calle: 'Jr. Moquegua 412' })
    openOnStep3()
    await screen.findByText('pin en el mar de Lima')
    act(() => { (screen.getByText('pin en el mar de Lima') as HTMLButtonElement).click() })
    expect(await screen.findByRole('button', { name: 'Elegir el distrito' })).toBeTruthy()
    expect(screen.getByText('Falta el distrito')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Buscar de nuevo' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Siguiente' }).getAttribute('aria-disabled')).toBe('true')
  })

  it('PE-04: a lookup that never answers gives up after the deadline (hostile review r2 #2)', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      openOnStep3()
      await screen.findByText('pin sin respuesta')
      act(() => { (screen.getByText('pin sin respuesta') as HTMLButtonElement).click() })
      await act(async () => { await vi.advanceTimersByTimeAsync(DISTRICT_LOOKUP_TIMEOUT_MS + 100) })
      expect(await screen.findByRole('button', { name: 'Buscar de nuevo' })).toBeTruthy()
      expect(useListingFormStore.getState().data.distrito).toBe('')
    } finally {
      vi.useRealTimers()
    }
  })

  it('a restored draft with a pin in Lima and no district is looked up again (hostile review r2 #3)', async () => {
    geo.fail = false
    geo.answer = { distrito: 'Miraflores', provincia: 'Lima', departamento: 'Lima' }
    useListingFormStore.getState().updateData({ latitude: -12.1255, longitude: -77.0294, distrito: '' })
    openOnStep3()
    await waitFor(() => expect(useListingFormStore.getState().data.distrito).toBe('Miraflores'))
    expect(screen.queryByRole('button', { name: 'Elegir el distrito' })).toBeNull()
  })

  // PE-06 (concept D22/D23): the point gives no district — the address says
  // «Falta el distrito», a card asks with ELEGIR EL DISTRITO, SIGUIENTE waits;
  // the window lists the districts near the point first and searches all of
  // Peru; a click chooses and closes.
  it('PE-06: no district — Falta el distrito, the card, SIGUIENTE off; the window chooses (D22/D23)', async () => {
    const { PeruPlaces: Real } = await vi.importActual<typeof import('@/lib/map/peruPlaces')>('@/lib/map/peruPlaces')
    _setNationalDistrictsForTests(new NationalDistrictChoice(Real.fromJson(JSON.parse(
      readFileSync(resolve(__dirname, '../../../../../public/boundaries/lugares.json'), 'utf8')))))
    HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true }
    HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false }
    try {
      geo.fail = false
      useListingFormStore.getState().updateData({ calle: 'Jr. Moquegua 412' })
      openOnStep3()
      await screen.findByText('pin en la costa de Piura')
      act(() => { (screen.getByText('pin en la costa de Piura') as HTMLButtonElement).click() })
      expect(await screen.findByText('¿En qué distrito está?')).toBeTruthy()
      expect(screen.getByText('Falta el distrito')).toBeTruthy()
      await waitFor(() => expect(screen.getByRole('button', { name: 'Siguiente' }).getAttribute('aria-disabled')).toBe('true'))
      act(() => screen.getByRole('button', { name: 'Elegir el distrito' }).click())
      expect(await screen.findByText('Cerca del punto')).toBeTruthy()
      fireEvent.change(screen.getByPlaceholderText('Busca un distrito'), { target: { value: 'castilla' } })
      act(() => screen.getByRole('button', { name: /^Castilla.*Piura, Piura/ }).click())
      await waitFor(() => expect(useListingFormStore.getState().data.distrito).toBe('Castilla'))
      expect(useListingFormStore.getState().data.departamento).toBe('Piura')
      expect(screen.queryByText('Falta el distrito')).toBeNull()
      expect(screen.getByRole('button', { name: 'Siguiente' }).getAttribute('aria-disabled')).toBeNull()
    } finally {
      _setNationalDistrictsForTests(null)
    }
  })
})
