// @vitest-environment jsdom
// ONB-02b (ADR-099 #2, concept C61 · w-saveguest): with `webSaveGuest` on, a
// guest's heart no longer saves in the browser — it opens «Entra para
// guardar» over the page, and remembers which house and where she was. An
// account (finished or not) saves in Guardados, the one store of the app and
// the website. Switch off: exactly as before.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup, act } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

const h = vi.hoisted(() => ({
  switches: { webSaveGuest: true, webAccount: true } as Record<string, boolean>,
  loading: false,
  state: { firebaseUser: null as unknown, user: null as unknown, ids: [] as string[], loadedUid: null as string | null, loadFailed: false },
}))
vi.mock('@/lib/capabilitySwitches', () => ({
  useCapabilitySwitch: (n: string) => h.switches[n] === true,
  useCapabilitySwitchState: (n: string) => (h.loading ? 'loading' : h.switches[n] === true),
}))
vi.mock('@/services/favoritesService', () => ({ favoritesService: { add: vi.fn(async () => {}), remove: vi.fn(async () => {}) } }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: (sel: (s: typeof h.state) => unknown) => sel(h.state) }))
vi.mock('@/stores/favoritesStore', () => ({ useFavoritesStore: (sel: (s: typeof h.state) => unknown) => sel(h.state) }))

const { default: SaveButton } = await import('../SaveButton')
const { useEntrarStore } = await import('@/app/features/entrar/entrarStore')
const { useDeviceSavesStore } = await import('@/stores/deviceSavesStore')
const { readPendingSave } = await import('@/app/features/saveGuest/saveGuest')
const { favoritesService } = await import('@/services/favoritesService')

function renderAt(path: string, listingId = 'L1') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <SaveButton listingId={listingId} variant="plain" />
    </MemoryRouter>,
  )
}

beforeEach(() => {
  h.switches = { webSaveGuest: true, webAccount: true }
  h.loading = false
  h.state.firebaseUser = null
  h.state.user = null
  h.state.ids = []
  h.state.loadedUid = null
  sessionStorage.clear()
  localStorage.clear()
  useDeviceSavesStore.setState({ ids: [], nudgeOpen: false })
  vi.clearAllMocks()
})
afterEach(() => { cleanup(); act(() => useEntrarStore.getState().closeEntrar()) })

describe('a guest taps ♡ (switch on)', () => {
  it('opens «Entra para guardar» with the drawn line, and saves nothing yet', () => {
    renderAt('/explorar?op=venta')
    fireEvent.click(screen.getByRole('button', { name: /guardar propiedad/i }))
    const s = useEntrarStore.getState()
    expect(s.isOpen).toBe(true)
    expect(s.contact).toMatchObject({ title: 'Entra para guardar', body: 'Así tus guardados te esperan en la web y en la app.', purpose: 'save' })
    expect(useDeviceSavesStore.getState().ids).toEqual([])
    expect(favoritesService.add).not.toHaveBeenCalled()
    expect(useDeviceSavesStore.getState().nudgeOpen).toBe(false)
  })
  it('remembers the house and the exact page — map, list or listing — as the way back', () => {
    renderAt('/explorar?op=alquiler&tipo=casa#lista', 'L7')
    fireEvent.click(screen.getByRole('button', { name: /guardar propiedad/i }))
    expect(useEntrarStore.getState().contact?.returnTo).toBe('/explorar?op=alquiler&tipo=casa#lista')
    expect(readPendingSave()).toMatchObject({ listingId: 'L7', returnTo: '/explorar?op=alquiler&tipo=casa#lista', armed: null })
  })
  it('on a listing page too', () => {
    renderAt('/property/L1')
    fireEvent.click(screen.getByRole('button', { name: /guardar propiedad/i }))
    expect(readPendingSave()).toMatchObject({ listingId: 'L1', returnTo: '/property/L1' })
  })
  it('a house saved in this browser before the change shows saved, and its heart still un-saves it there', () => {
    useDeviceSavesStore.setState({ ids: ['L1'] })
    renderAt('/explorar')
    fireEvent.click(screen.getByRole('button', { name: /quitar de guardados/i }))
    expect(useDeviceSavesStore.getState().ids).toEqual([])
    expect(useEntrarStore.getState().isOpen).toBe(false)
  })
})

describe('signed in (switch on)', () => {
  it('an account not finished yet (no phone) saves in Guardados, not in the browser', async () => {
    h.state.firebaseUser = { uid: 'u1', emailVerified: true }
    h.state.user = { name: 'Ana' }
    h.state.loadedUid = 'u1'
    renderAt('/explorar')
    fireEvent.click(screen.getByRole('button', { name: /guardar propiedad/i }))
    await waitFor(() => expect(favoritesService.add).toHaveBeenCalledWith('u1', 'L1'))
    expect(useDeviceSavesStore.getState().ids).toEqual([])
    expect(useEntrarStore.getState().isOpen).toBe(false)
  })
  it('with the email not confirmed too (C62: mirar y guardar funcionan sin confirmar)', async () => {
    h.state.firebaseUser = { uid: 'u1', emailVerified: false }
    h.state.loadedUid = 'u1'
    h.state.ids = ['L1']
    renderAt('/explorar')
    expect(screen.getByRole('button', { name: /quitar de guardados/i })).toBeTruthy()
  })
})

// Hostile review r1 #4: before the switches have been read, a guest's tap does
// nothing rather than guess (no browser save that would sit beside the account).
describe('switches still loading', () => {
  it('a guest tap neither saves in the browser nor opens the window', () => {
    h.loading = true
    renderAt('/explorar')
    fireEvent.click(screen.getByRole('button', { name: /guardar propiedad/i }))
    expect(useDeviceSavesStore.getState().ids).toEqual([])
    expect(useEntrarStore.getState().isOpen).toBe(false)
  })
})

describe('switch off: exactly as before', () => {
  it('needs both webSaveGuest and the Entrar window (webAccount)', () => {
    h.switches = { webSaveGuest: true, webAccount: false }
    renderAt('/explorar')
    fireEvent.click(screen.getByRole('button', { name: /guardar propiedad/i }))
    expect(useEntrarStore.getState().isOpen).toBe(false)
    expect(useDeviceSavesStore.getState().ids).toEqual(['L1'])
  })
  it('a guest heart saves in the browser', () => {
    h.switches = {}
    renderAt('/explorar')
    fireEvent.click(screen.getByRole('button', { name: /guardar propiedad/i }))
    expect(useEntrarStore.getState().isOpen).toBe(false)
    expect(useDeviceSavesStore.getState().ids).toEqual(['L1'])
    expect(readPendingSave()).toBeNull()
  })
})
