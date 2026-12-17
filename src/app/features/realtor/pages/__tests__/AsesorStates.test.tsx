// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

/**
 * PRO-13 — Soy asesor for an approved asesor (concept C74–C76), behind
 * `webAsesorStates` with `soyAsesor`:
 *   - «Ya eres asesor en Oqupa», his profile's address, VER MI PERFIL, IR A NEGOCIO;
 *   - a Gratis inmobiliaria with no free place: open until a day, LISTO and
 *     «Retirar mi pedido»;
 *   - closed after 7 days: IR A NEGOCIO, BUSCAR OTRA INMOBILIARIA.
 * No email line (Jerson's question 6). Off: «Ya eres un agente aprobado», as
 * before. Names and numbers are made up.
 */

const { st, mineMock, withdrawMock, profileMock } = vi.hoisted(() => ({
  st: { switches: {} as Record<string, boolean>, user: null as unknown },
  mineMock: vi.fn(),
  withdrawMock: vi.fn(),
  profileMock: vi.fn(),
}))

vi.mock('@/lib/capabilitySwitches', () => ({
  useCapabilitySwitchState: (n: string) => st.switches[n] === true,
  useCapabilitySwitch: (n: string) => st.switches[n] === true,
}))
vi.mock('@/lib/analytics', () => ({
  AnalyticsLogger: { realtorApplicationSubmitted: vi.fn(), realtorApplicationStarted: vi.fn() },
}))
vi.mock('@/services/firestoreService', () => ({ firestoreService: { submitRealtorApplication: vi.fn() } }))
vi.mock('@/stores/authStore', () => {
  const useAuthStore = () => ({ user: st.user, refreshUser: vi.fn() })
  useAuthStore.getState = () => ({ user: st.user })
  return { useAuthStore }
})
vi.mock('../../mvcsCorrection', async (orig) => ({
  ...(await orig<typeof import('../../mvcsCorrection')>()),
  checkCorrection: () => Promise.resolve({ status: 'none' }),
}))
vi.mock('@/app/features/inmobiliaria/services/membershipService', async (orig) => ({
  ...(await orig<typeof import('@/app/features/inmobiliaria/services/membershipService')>()),
  readMine: (...a: unknown[]) => mineMock(...a),
  withdrawRequest: (...a: unknown[]) => withdrawMock(...a),
  newIdempotencyKey: () => 'key-0000000000000001',
}))
vi.mock('@/app/features/companyPages/services/publicPagesService', () => ({
  publicPagesService: { getProfile: (...a: unknown[]) => profileMock(...a) },
}))

import RealtorRegistrationPage from '../RealtorRegistrationPage'

const APPROVED = {
  id: 'uMiguel', name: 'Miguel Castro', email: 'miguel@example.com', isPhoneVerified: true,
  isVerifiedRealtor: true, realtorApplicationStatus: 'approved',
  contactInfo: { whatsappPhoneNumber: '+51999000111' },
}
const ON = { soyAsesor: true, webAsesorStates: true, commandGateway: true, inmobiliarias: true, membershipJoin: true }
const DEC24 = Date.parse('2026-12-24T17:00:00Z')
const none = { ok: true, mine: { member: null, request: null, closed: null } }

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/app/realtor-registration']}>
      <Routes>
        <Route path="/app/realtor-registration" element={<RealtorRegistrationPage />} />
        <Route path="/app" element={<p>NEGOCIO</p>} />
        <Route path="/a/:slug" element={<p>PERFIL</p>} />
        <Route path="/inmobiliarias" element={<p>DIRECTORIO</p>} />
        <Route path="/app/profile" element={<p>MI PERFIL</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  st.switches = { ...ON }
  st.user = APPROVED
  mineMock.mockReset().mockResolvedValue(none)
  withdrawMock.mockReset()
  profileMock.mockReset().mockResolvedValue({ uid: 'uMiguel', slug: 'miguel-castro' })
})

describe('«Ya eres asesor en Oqupa» (C74)', () => {
  it('shows his profile address and both buttons', async () => {
    renderPage()
    expect(await screen.findByRole('heading', { name: 'Ya eres asesor en Oqupa' })).toBeDefined()
    expect(await screen.findByText(/Tu perfil de asesor ya está en el mapa de Piura: .*\/a\/miguel-castro\./)).toBeDefined()
    expect(screen.getByRole('link', { name: 'Ver mi perfil' }).getAttribute('href')).toBe('/a/miguel-castro')
    expect(screen.getByRole('link', { name: 'Ir a Negocio' }).getAttribute('href')).toBe('/app')
    expect(screen.queryByText('Ya eres un agente aprobado')).toBeNull()
  })

  it('no public profile (none yet, switched off, a review account): no «en el mapa» claim; VER MI PERFIL opens Mi perfil', async () => {
    profileMock.mockResolvedValue(null)
    renderPage()
    await screen.findByRole('heading', { name: 'Ya eres asesor en Oqupa' })
    expect(screen.queryByText(/en el mapa de Piura/)).toBeNull()
    expect(screen.getByRole('link', { name: 'Ver mi perfil' }).getAttribute('href')).toBe('/app/profile')
  })

  it('joining off: never asks about memberships, still «Ya eres asesor»', async () => {
    st.switches = { soyAsesor: true, webAsesorStates: true }
    renderPage()
    await screen.findByRole('heading', { name: 'Ya eres asesor en Oqupa' })
    expect(mineMock).not.toHaveBeenCalled()
  })

  it('the memberships read fails: still «Ya eres asesor» (true either way)', async () => {
    mineMock.mockResolvedValue({ ok: false, thrown: true, code: 'error', reason: null, message: 'x', extra: {} })
    renderPage()
    expect(await screen.findByRole('heading', { name: 'Ya eres asesor en Oqupa' })).toBeDefined()
  })

  it('a read that hangs gives up after 10 s: «Ya eres asesor», no address', async () => {
    // Catch the page's 10 s give-up timer and fire it at once.
    const real = globalThis.setTimeout
    const spy = vi.spyOn(globalThis, 'setTimeout').mockImplementation(((fn: () => void, ms?: number) =>
      (ms === 10_000 ? real(fn, 0) : real(fn, ms))) as typeof setTimeout)
    try {
      mineMock.mockReturnValue(new Promise(() => {}))
      profileMock.mockReturnValue(new Promise(() => {}))
      renderPage()
      expect(await screen.findByRole('heading', { name: 'Ya eres asesor en Oqupa' })).toBeDefined()
      expect(screen.queryByText(/en el mapa de Piura/)).toBeNull()
      expect(spy.mock.calls.some((c) => c[1] === 10_000)).toBe(true)
    } finally {
      spy.mockRestore()
    }
  })

  it('a member of an inmobiliaria: the page as before', async () => {
    mineMock.mockResolvedValue({ ok: true, mine: { member: { inmId: 'i1', name: 'Tangarará', admin: false, attends: true, titular: false }, request: null, closed: null } })
    renderPage()
    expect(await screen.findByText('Ya eres un agente aprobado')).toBeDefined()
    expect(screen.queryByRole('heading', { name: 'Ya eres asesor en Oqupa' })).toBeNull()
  })
})

describe('no free place yet (C75)', () => {
  beforeEach(() => {
    mineMock.mockResolvedValue({ ok: true, mine: { member: null, request: { inmName: 'Tangarará', expiresAt: DEC24, noPlace: true }, closed: null } })
  })

  it('open until its day; he stays independent with his houses; no email line', async () => {
    renderPage()
    expect(await screen.findByRole('heading', { name: 'Tangarará aún no tiene un lugar libre' })).toBeDefined()
    expect(screen.getByText('Tu pedido sigue abierto hasta el 24 de diciembre. Mientras tanto sigues como asesor independiente, y tus casas siguen a tu nombre.')).toBeDefined()
    expect(screen.queryByText(/correo/i)).toBeNull()
    expect(screen.getByRole('link', { name: 'Listo' }).getAttribute('href')).toBe('/app')
  })

  it('«Retirar mi pedido» withdraws it and he is back to «Ya eres asesor»', async () => {
    withdrawMock.mockResolvedValue({ ok: true })
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Retirar mi pedido' }))
    await waitFor(() => expect(withdrawMock).toHaveBeenCalledWith('uMiguel', 'key-0000000000000001'))
    expect(await screen.findByRole('heading', { name: 'Ya eres asesor en Oqupa' })).toBeDefined()
  })

  it('a request that already closed counts as withdrawn', async () => {
    withdrawMock.mockResolvedValue({ ok: false, thrown: false, code: 'invalid', reason: 'not_requested', message: 'x', extra: {} })
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Retirar mi pedido' }))
    expect(await screen.findByRole('heading', { name: 'Ya eres asesor en Oqupa' })).toBeDefined()
  })

  it('a refusal shows the server\'s Spanish message and keeps the request', async () => {
    withdrawMock.mockResolvedValue({ ok: false, thrown: false, code: 'invalid', reason: 'other', message: 'No pudimos retirar tu pedido.', extra: {} })
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Retirar mi pedido' }))
    expect(await screen.findByText('No pudimos retirar tu pedido.')).toBeDefined()
    expect(screen.getByRole('heading', { name: 'Tangarará aún no tiene un lugar libre' })).toBeDefined()
  })

  it('a request waiting only for a yes is not this screen: the page as before', async () => {
    mineMock.mockResolvedValue({ ok: true, mine: { member: null, request: { inmName: 'Tangarará', expiresAt: DEC24, noPlace: false }, closed: null } })
    renderPage()
    expect(await screen.findByText('Ya eres un agente aprobado')).toBeDefined()
  })
})

describe('closed after 7 days (C76)', () => {
  it('names the inmobiliaria and the day; IR A NEGOCIO and BUSCAR OTRA INMOBILIARIA', async () => {
    mineMock.mockResolvedValue({ ok: true, mine: { member: null, request: null, closed: { inmName: 'Tangarará', closedAt: DEC24 } } })
    renderPage()
    expect(await screen.findByRole('heading', { name: 'Tangarará no puede sumarte por ahora' })).toBeDefined()
    expect(screen.getByText('Tu pedido se cerró el 24 de diciembre. Sigues como asesor independiente, con tu perfil, tus casas y tus calificaciones.')).toBeDefined()
    expect(screen.getByRole('link', { name: 'Ir a Negocio' }).getAttribute('href')).toBe('/app')
    expect(screen.getByRole('link', { name: 'Buscar otra inmobiliaria' }).getAttribute('href')).toBe('/inmobiliarias')
    expect(screen.queryByText(/correo/i)).toBeNull()
  })
})

describe('switched off', () => {
  it('webAsesorStates off: «Ya eres un agente aprobado», nothing read', async () => {
    st.switches = { ...ON, webAsesorStates: false }
    renderPage()
    expect(await screen.findByText('Ya eres un agente aprobado')).toBeDefined()
    expect(mineMock).not.toHaveBeenCalled()
    expect(profileMock).not.toHaveBeenCalled()
  })

  it('soyAsesor off: the page as before, even with webAsesorStates on', async () => {
    st.switches = { ...ON, soyAsesor: false }
    renderPage()
    expect(await screen.findByText('Ya eres un agente aprobado')).toBeDefined()
    expect(mineMock).not.toHaveBeenCalled()
  })

  it('not approved yet (pending): never these screens', async () => {
    st.user = { ...APPROVED, isVerifiedRealtor: false, realtorApplicationStatus: 'pending' }
    renderPage()
    expect(await screen.findByText('Solicitud en revisión')).toBeDefined()
    expect(screen.queryByRole('heading', { name: 'Ya eres asesor en Oqupa' })).toBeNull()
  })
})
