// @vitest-environment jsdom
// VAR-06 — Publicar at phone width (concept m-w-pub1…m-w-pubdone), behind the
// phonePublicar switch: off, or on a computer, nothing changes.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, renderHook } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

const h = vi.hoisted(() => ({ on: false, phone: true }))
vi.mock('@/lib/capabilitySwitches', () => ({
  useCapabilitySwitch: (name: string) => (name === 'phonePublicar' ? h.on : false),
  useCapabilitySwitchState: () => false,
}))
vi.mock('@/app/components/shell/phoneShell', () => ({ usePhoneWidth: () => h.phone }))
vi.mock('../publishDoor', async (orig) => ({ ...(await orig<typeof import('../publishDoor')>()), draftAnswered: () => true }))
vi.mock('../publishAs', async (orig) => ({ ...(await orig<typeof import('../publishAs')>()), readPublishAs: vi.fn().mockResolvedValue({ kind: 'person' }) }))
vi.mock('@/stores/authStore', () => ({
  useAuthStore: (sel?: (s: unknown) => unknown) => {
    const s = { user: { id: 'u1', name: 'Carmen Silva' }, firebaseUser: null, isInitialized: true }
    return sel ? sel(s) : s
  },
}))
vi.mock('@/lib/firebase', () => ({ db: {}, functions: {}, storage: {}, auth: { currentUser: { uid: 'u1' } }, app: {} }))
vi.mock('@/lib/analytics', () => ({ AnalyticsLogger: new Proxy({}, { get: () => () => {} }) }))
vi.mock('../CenterPinMap', () => ({ default: () => <div>mapa</div> }))
vi.mock('@/services/firestoreService', () => ({ firestoreService: { getListingWithProperty: () => new Promise(() => {}) } }))
vi.mock('@/components/ShareFormatModal', () => ({ default: () => null }))

import PublicarPage from '../PublicarPage'
import PublicadaPage from '../PublicadaPage'
import { usePhonePublicar } from '../phonePublicar'
import { useListingFormStore } from '@/stores/listingFormStore'

const photo = () => new File(['x'], 'a.jpg', { type: 'image/jpeg' })
function openWizard() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={['/publicar']}>
        <Routes><Route path="/publicar" element={<PublicarPage />} /></Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}
const STATE = {
  listingId: 'L1',
  card: { operation: 'venta', price: 'US$ 185,000', typeLabel: 'Casa', address: 'Av. Grau 425, Piura' },
  photoKey: null, point: { lat: -5.19, lng: -80.63 }, propertyType: 'casa', wantsHelp: false, byLine: 'Dueño directo', byCompany: false,
}
const openDone = () => render(
  <MemoryRouter initialEntries={[{ pathname: '/publicar/listo/L1', state: STATE }]}>
    <Routes><Route path="/publicar/listo/:id" element={<PublicadaPage />} /></Routes>
  </MemoryRouter>,
)

beforeEach(() => {
  h.on = false; h.phone = true
  localStorage.clear(); sessionStorage.clear()
  useListingFormStore.getState().reset()
})

describe('usePhonePublicar', () => {
  it('is on only with the switch on and a phone-width screen', () => {
    for (const [on, phone, want] of [[true, true, true], [true, false, false], [false, true, false], [false, false, false]] as const) {
      h.on = on; h.phone = phone
      expect(renderHook(() => usePhonePublicar()).result.current).toBe(want)
    }
  })
})

describe('Paso 1 · Fotos', () => {
  it('AGREGAR is the phone-camera cell with a solid edge, and still opens the phone\'s own picker (no capture lock)', async () => {
    h.on = true
    useListingFormStore.getState().updateData({ photos: [photo(), photo(), photo()] })
    const { container } = openWizard()
    const zone = await screen.findByTestId('photo-drop-zone')
    expect(zone.getAttribute('data-look')).toBe('solid')
    expect(zone.querySelector('.lucide-camera')).toBeTruthy()
    const input = container.querySelector('input[type=file]') as HTMLInputElement
    expect(input.accept).toBe('image/*')
    expect(input.hasAttribute('capture')).toBe(false)
  })
  it('m-w-pub1-empty: no photos yet on a phone — the big dashed box with camera and «Mínimo 3 fotos», the tip says «la casa», SIGUIENTE off', async () => {
    h.on = true
    openWizard()
    const zone = await screen.findByTestId('photo-drop-zone')
    expect(zone.querySelector('.lucide-camera')).toBeTruthy()
    expect(zone.textContent).toContain('Arrastra fotos o elígelas')
    expect(zone.textContent).toContain('Mínimo 3 fotos')
    expect(screen.getByText('Fotos con luz de día y de cada ambiente ayudan a que la gente entienda la casa.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Siguiente' }).getAttribute('aria-disabled')).toBe('true')
    expect(screen.queryByText('Agrega al menos 3 fotos.')).toBeNull()
  })
  it('on a phone with 3 photos SIGUIENTE is on', async () => {
    h.on = true
    useListingFormStore.getState().updateData({ photos: [photo(), photo(), photo()] })
    openWizard()
    await screen.findByTestId('photo-drop-zone')
    expect(screen.getByRole('button', { name: 'Siguiente' }).getAttribute('aria-disabled')).toBeNull()
  })
  it('on a computer with no photos: unchanged — no hint, tip says «el lugar»', async () => {
    h.on = true; h.phone = false
    openWizard()
    const zone = await screen.findByTestId('photo-drop-zone')
    expect(zone.textContent).not.toContain('Mínimo 3 fotos')
    expect(screen.getByText(/entienda el lugar\./)).toBeTruthy()
  })
  it('off: the dashed image cell as before', async () => {
    useListingFormStore.getState().updateData({ photos: [photo(), photo(), photo()] })
    openWizard()
    const zone = await screen.findByTestId('photo-drop-zone')
    expect(zone.getAttribute('data-look')).toBeNull()
    expect(zone.querySelector('.lucide-camera')).toBeNull()
  })
})

describe('Paso 4 · Precio y ayuda', () => {
  const toStep4 = () => {
    useListingFormStore.getState().updateData({ photos: [photo(), photo(), photo()], operationType: 'venta', propertyType: 'casa', amount: 185000, currency: 'USD' })
    useListingFormStore.getState().setStep(4)
  }
  it('on a phone: no label or helper line above the price, the help card keeps its icon, PUBLICAR carries the plus', async () => {
    h.on = true
    toStep4()
    const { container } = openWizard()
    expect(await screen.findByRole('heading', { name: 'Precio y ayuda' })).toBeTruthy()
    expect(screen.queryByText('Escribe solo números; ponemos las comas.')).toBeNull()
    expect(container.querySelector('#precio-label')).toBeNull()
    expect(screen.getByTestId('help-icon').className).not.toContain('hidden')
    expect(screen.getByText('¿Quieres ayuda de asesores?')).toBeTruthy()
    expect(screen.getByTestId('direct-caption').textContent).toBe('Dirá Dueño directo porque nadie más ofrece esta casa.')
    const publish = screen.getByRole('button', { name: 'Publicar' })
    expect(publish.querySelector('.lucide-plus')).toBeTruthy()
    expect(publish.querySelector('.lucide-check')).toBeNull()
  })
  it('the switch starts on, with the same words, whatever the screen', async () => {
    h.on = true
    toStep4()
    useListingFormStore.getState().updateData({ wantsRealtorHelp: true })
    openWizard()
    const sw = await screen.findByRole('switch', { name: '¿Quieres ayuda de asesores?' })
    expect(sw.getAttribute('aria-checked')).toBe('true')
    expect(screen.getByText('Asesores de tu zona pueden ofrecerte ayuda. Tú decides.')).toBeTruthy()
  })
  it('off, or on a computer: label, helper, hidden-below-400 icon and the check, as before', async () => {
    h.on = true; h.phone = false
    toStep4()
    const { container } = openWizard()
    expect(await screen.findByText('Escribe solo números; ponemos las comas.')).toBeTruthy()
    expect(container.querySelector('#precio-label')).toBeTruthy()
    expect(screen.getByTestId('help-icon').className).toContain('hidden')
    expect(screen.queryByTestId('direct-caption')).toBeNull()
    expect(screen.getByRole('button', { name: 'Publicar' }).querySelector('.lucide-check')).toBeTruthy()
  })
})

describe('Publicada', () => {
  it('on a phone: the card sits before VER EN EL MAPA / COMPARTIR, and her avatar is in the header', async () => {
    h.on = true
    openDone()
    expect(await screen.findByRole('heading', { name: 'Publicada' })).toBeTruthy()
    expect(screen.getByTestId('publicada-avatar')).toBeTruthy()
    expect(screen.getByTestId('publicada-card').className).toContain('order-5')
    expect(screen.getByTestId('publicada-copy').className).toContain('contents')
    expect(screen.getByRole('button', { name: 'Ver en el mapa' })).toBeTruthy()
    expect(screen.getByRole('button', { name: /Compartir/ })).toBeTruthy()
  })
  it('off: as before', async () => {
    openDone()
    await screen.findByRole('heading', { name: 'Publicada' })
    expect(screen.queryByTestId('publicada-avatar')).toBeNull()
    expect(screen.getByTestId('publicada-card').className).not.toContain('order-5')
    expect(screen.getByTestId('publicada-copy').className).not.toContain('contents')
  })
})
