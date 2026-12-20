// @vitest-environment jsdom
// DISC-33 (switch guardadosWeb): taking a house out of Guardados says
// «Quitado de Guardados» with Deshacer, which saves it again. Off: as before.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

const h = vi.hoisted(() => ({
  on: true,
  state: { firebaseUser: { uid: 'u1' } as unknown, user: { phoneVerified: true } as unknown, ids: ['L1'], loadedUid: 'u1' as string | null, loadFailed: false },
  toast: { success: vi.fn(), error: vi.fn() },
}))
vi.mock('@/lib/capabilitySwitches', () => ({
  useCapabilitySwitch: () => false,
  useCapabilitySwitchState: (n: string) => (n === 'guardadosWeb' ? h.on : false),
}))
vi.mock('@/lib/accountReady', () => ({ isAccountReady: () => true }))
vi.mock('@/services/favoritesService', () => ({ favoritesService: { add: vi.fn(async () => {}), remove: vi.fn(async () => {}) } }))
vi.mock('sonner', () => ({ toast: h.toast }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: (sel: (s: typeof h.state) => unknown) => sel(h.state) }))
vi.mock('@/stores/favoritesStore', () => ({ useFavoritesStore: (sel: (s: typeof h.state) => unknown) => sel(h.state) }))

const { default: SaveButton } = await import('../SaveButton')
const { favoritesService } = await import('@/services/favoritesService')

const tap = () => fireEvent.click(screen.getByRole('button', { name: /quitar de guardados/i }))
const renderIt = () => render(<MemoryRouter><SaveButton listingId="L1" variant="plain" /></MemoryRouter>)

beforeEach(() => { h.on = true; vi.clearAllMocks() })
afterEach(cleanup)

describe('the heart in Guardados', () => {
  it('on: the toast offers Deshacer, and Deshacer saves it again', async () => {
    renderIt(); tap()
    await waitFor(() => expect(h.toast.success).toHaveBeenCalled())
    const [msg, opts] = h.toast.success.mock.calls[0]!
    expect(msg).toBe('Quitado de Guardados')
    expect(opts.action.label).toBe('Deshacer')
    // The app's action toast stays 8 s (oqupa_toast snackBarWithAction); sonner's 4 s was gone before a tap.
    expect(opts.duration).toBeGreaterThanOrEqual(8000)
    opts.action.onClick()
    expect(favoritesService.add).toHaveBeenCalledWith('u1', 'L1')
  })
  it('off: the plain toast, nothing to undo', async () => {
    h.on = false
    renderIt(); tap()
    await waitFor(() => expect(h.toast.success).toHaveBeenCalledWith('Quitado de Guardados'))
  })
})
