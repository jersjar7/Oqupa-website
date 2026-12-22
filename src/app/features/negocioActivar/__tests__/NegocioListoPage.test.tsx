// @vitest-environment jsdom
// NEG-28 — «Negocio activo» (concept F9 / L70, Web PDF pp. 323, 571): shown only when the plan really is active,
// as the Stripe events wrote it — never on the strength of the redirect alone.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, waitFor, act } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'

const state = vi.hoisted(() => ({
  sw: true as boolean | 'loading',
  ctx: { kind: 'member', inmId: 'inmAaaaa11', inmName: 'Sol del Norte', logoKey: null, role: 'admin' } as unknown,
  plans: [] as string[],
  read: vi.fn(),
}))
vi.mock('@/lib/capabilitySwitches', () => ({ useCapabilitySwitchState: () => state.sw, useCapabilitySwitch: () => state.sw === true }))
vi.mock('@/app/features/account/accountContext', () => ({ useAccountContext: () => ({ on: true, ctx: state.ctx, settled: true, ready: true }) }))
vi.mock('@/app/features/profilePhoto/profilePhotoSwitch', () => ({ useOwnPhotoRef: () => null }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: (sel?: (s: unknown) => unknown) => { const s = { user: { name: 'Carla Zapata' }, firebaseUser: { uid: 'u1' } }; return sel ? sel(s) : s } }))
vi.mock('@/app/features/inmobiliaria/services/membershipService', () => ({
  readTeam: (...a: unknown[]) => state.read(...a),
}))

import NegocioListoPage, { POLL_MS, GIVE_UP_MS } from '../NegocioListoPage'

function Where() { const l = useLocation(); return <p data-testid="where">{l.pathname}</p> }
const renderIt = () => render(
  <MemoryRouter initialEntries={['/negocio/listo']}>
    <Routes>
      <Route path="/negocio/listo" element={<NegocioListoPage />} />
      <Route path="*" element={<Where />} />
    </Routes>
  </MemoryRouter>,
)
const team = (plan: string) => ({ ok: true, team: { places: { plan, seats: 5, used: 1, held: 0, free: 4 } } })

beforeEach(() => {
  cleanup()
  vi.useFakeTimers({ shouldAdvanceTime: true })
  state.sw = true
  state.ctx = { kind: 'member', inmId: 'inmAaaaa11', inmName: 'Sol del Norte', logoKey: null, role: 'admin' }
  state.read = vi.fn(async () => team('negocio'))
})
afterEach(() => { vi.useRealTimers() })

describe('Negocio activo', () => {
  it('shows the drawn screen once the plan is active', async () => {
    const { container } = renderIt()
    expect(await screen.findByRole('heading', { name: 'Oqupa Negocio está activo' })).toBeTruthy()
    expect(container.textContent).toContain('Ya puedes invitar a tu equipo. Te enviamos el recibo por correo.')
    expect(screen.getByRole('link', { name: 'Invitar a mi equipo' }).getAttribute('href')).toBe('/app/inmobiliaria/equipo')
    expect(screen.getByRole('link', { name: 'Ir al Resumen' }).getAttribute('href')).toBe('/app')
    expect(container.textContent).toContain('Paso 2 de 2 · Listo')
  })

  it('waits for the plan (Stripe\'s event) instead of claiming it, then shows it', async () => {
    state.read = vi.fn()
      .mockResolvedValueOnce(team('gratis'))
      .mockResolvedValueOnce(team('gratis'))
      .mockResolvedValue(team('negocio'))
    renderIt()
    await act(async () => { await Promise.resolve() })
    expect(screen.queryByRole('heading', { name: 'Oqupa Negocio está activo' })).toBeNull()
    await act(async () => { await vi.advanceTimersByTimeAsync(POLL_MS * 2 + 50) })
    expect(await screen.findByRole('heading', { name: 'Oqupa Negocio está activo' })).toBeTruthy()
  })

  it('gives up quietly after a while and goes to the Resumen — it never says «activo» for a plan that is not', async () => {
    state.read = vi.fn(async () => team('gratis'))
    renderIt()
    await act(async () => { await vi.advanceTimersByTimeAsync(GIVE_UP_MS + POLL_MS) })
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/app'))
    expect(screen.queryByText('Oqupa Negocio está activo')).toBeNull()
  })

  it('is Página no encontrada while negocioBilling is off, and a non-admin goes to /app', async () => {
    state.sw = false
    renderIt()
    expect(await screen.findByRole('heading', { name: 'Página no encontrada' })).toBeTruthy()
    cleanup()
    state.sw = true
    state.ctx = { kind: 'person' }
    renderIt()
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/app'))
  })
})
