// @vitest-environment jsdom
// ACC-05 — "Pedir entrar" on the "RUC ya registrado" card (concept
// w-rucclaimed / A-H22, A-H5): asking to join by the RUC, the waiting state
// with its expiry, RETIRAR, and the server's Spanish refusal shown as it is.
// Behind commandGateway + inmobiliarias + membershipJoin.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render as rtlRender, screen, fireEvent, waitFor } from '@testing-library/react'
import type { ReactElement } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

const state = vi.hoisted(() => ({ switches: {} as Record<string, boolean | 'loading'> }))
vi.mock('@/lib/capabilitySwitches', () => ({
  useCapabilitySwitchState: (name: string) => state.switches[name] ?? false,
  useCapabilitySwitch: (name: string) => state.switches[name] === true,
}))
const auth = vi.hoisted(() => ({ verified: false }))
vi.mock('@/stores/authStore', () => ({
  useAuthStore: (sel: (s: unknown) => unknown) => sel({ firebaseUser: { uid: 'me' }, user: { isVerifiedRealtor: auth.verified } }),
}))
const svc = vi.hoisted(() => ({ request: vi.fn(), withdraw: vi.fn(), mine: vi.fn(), keys: 0 }))
vi.mock('../../services/membershipService', async (orig) => ({
  ...(await orig<typeof import('../../services/membershipService')>()),
  requestToJoin: (...a: unknown[]) => svc.request(...a),
  withdrawRequest: (...a: unknown[]) => svc.withdraw(...a),
  readMine: (...a: unknown[]) => svc.mine(...a),
  newIdempotencyKey: () => `key-000000000000000${++svc.keys}`,
}))

import JoinRequest from '../JoinRequest'

// JoinRequest may open Soy asesor (PRO-13), so it renders inside a router.
const render = (ui: ReactElement) => rtlRender(
  <MemoryRouter initialEntries={['/app/inmobiliaria/crear']}>
    <Routes>
      <Route path="/app/inmobiliaria/crear" element={ui} />
      <Route path="/app/realtor-registration" element={<p>SOY ASESOR</p>} />
    </Routes>
  </MemoryRouter>,
)

const ON = { commandGateway: true, inmobiliarias: true, membershipJoin: true }
const DEC21 = Date.parse('2026-12-21T17:00:00Z')

beforeEach(() => {
  state.switches = { ...ON }
  auth.verified = false
  svc.request.mockReset(); svc.withdraw.mockReset(); svc.mine.mockReset()
  svc.mine.mockResolvedValue({ ok: true, mine: { member: null, request: null } })
})

describe('JoinRequest', () => {
  it('switch off: only the old hint, no button', () => {
    state.switches = { ...ON, membershipJoin: false }
    render(<JoinRequest ruc="20999999957" name="Sol del Norte" />)
    expect(screen.queryByRole('button', { name: /pedir entrar/i })).toBeNull()
    expect(screen.getByText(/pide a quien la administra que te invite/i)).toBeTruthy()
  })

  it('PEDIR ENTRAR sends the RUC once and shows the waiting state with its date', async () => {
    svc.request.mockResolvedValue({ ok: true, inmName: 'Sol del Norte', expiresAt: DEC21 })
    render(<JoinRequest ruc="20999999957" name="Sol del Norte" />)
    fireEvent.click(await screen.findByRole('button', { name: /pedir entrar/i }))
    await screen.findByText(/falta que sol del norte confirme/i)
    expect(screen.getByText(/21 de diciembre/)).toBeTruthy()
    expect(svc.request).toHaveBeenCalledTimes(1)
    expect(svc.request.mock.calls[0]!.slice(0, 2)).toEqual(['me', '20999999957'])
  })

  it('a refusal shows the server message as it is', async () => {
    svc.request.mockResolvedValue({ ok: false, thrown: false, code: 'conflict', reason: 'request_open', message: 'Ya pediste entrar a otra inmobiliaria.', extra: {} })
    render(<JoinRequest ruc="20999999957" name="Sol del Norte" />)
    fireEvent.click(await screen.findByRole('button', { name: /pedir entrar/i }))
    await screen.findByText('Ya pediste entrar a otra inmobiliaria.')
  })

  it('an open request is shown on arrival, and RETIRAR withdraws it', async () => {
    svc.mine.mockResolvedValue({ ok: true, mine: { member: null, request: { inmName: 'Sol del Norte', expiresAt: DEC21 } } })
    svc.withdraw.mockResolvedValue({ ok: true })
    render(<JoinRequest ruc="20999999957" name="Sol del Norte" />)
    fireEvent.click(await screen.findByRole('button', { name: /retirar/i }))
    await waitFor(() => expect(svc.withdraw).toHaveBeenCalledTimes(1))
    await screen.findByRole('button', { name: /pedir entrar/i })
  })

  it('a retry after a lost answer reuses the same key', async () => {
    svc.request
      .mockResolvedValueOnce({ ok: false, thrown: true, code: 'error', reason: null, message: 'No pudimos completar esto. Vuelve a intentarlo.', extra: {} })
      .mockResolvedValueOnce({ ok: true, inmName: 'Sol del Norte', expiresAt: DEC21 })
    render(<JoinRequest ruc="20999999957" name="Sol del Norte" />)
    fireEvent.click(await screen.findByRole('button', { name: /pedir entrar/i }))
    await screen.findByText(/no pudimos completar/i)
    fireEvent.click(screen.getByRole('button', { name: /pedir entrar/i }))
    await screen.findByText(/falta que sol del norte confirme/i)
    expect(svc.request.mock.calls[0]![2]).toBe(svc.request.mock.calls[1]![2])
  })

  // PRO-13 (C75): an approved asesor who asked a Gratis inmobiliaria with no
  // free place goes to Soy asesor, which shows «… aún no tiene un lugar libre».
  describe('no free place (PRO-13, behind webAsesorStates)', () => {
    const noPlace = { ok: true, mine: { member: null, request: { inmName: 'Tangarará', expiresAt: DEC21, noPlace: true }, closed: null } }

    it('an approved asesor is taken to Soy asesor', async () => {
      state.switches = { ...ON, webAsesorStates: true }
      auth.verified = true
      svc.request.mockResolvedValue({ ok: true, inmName: 'Tangarará', expiresAt: DEC21 })
      render(<JoinRequest ruc="20999999957" name="Tangarará" />)
      svc.mine.mockResolvedValue(noPlace)
      fireEvent.click(await screen.findByRole('button', { name: /pedir entrar/i }))
      await screen.findByText('SOY ASESOR')
    })

    it('arriving with an open no-place request: Soy asesor, not the waiting card', async () => {
      state.switches = { ...ON, webAsesorStates: true }
      auth.verified = true
      svc.mine.mockResolvedValue(noPlace)
      render(<JoinRequest ruc="20999999957" name="Tangarará" />)
      await screen.findByText('SOY ASESOR')
    })

    it('a place is free: the waiting card, as before', async () => {
      state.switches = { ...ON, webAsesorStates: true }
      auth.verified = true
      svc.request.mockResolvedValue({ ok: true, inmName: 'Tangarará', expiresAt: DEC21 })
      render(<JoinRequest ruc="20999999957" name="Tangarará" />)
      svc.mine.mockResolvedValue({ ok: true, mine: { member: null, request: { inmName: 'Tangarará', expiresAt: DEC21, noPlace: false }, closed: null } })
      fireEvent.click(await screen.findByRole('button', { name: /pedir entrar/i }))
      await screen.findByText(/falta que tangarará confirme/i)
    })

    it('switch off, or not an approved asesor: the waiting card, never a second read', async () => {
      for (const [sw, verified] of [[false, true], [true, false]] as const) {
        state.switches = { ...ON, webAsesorStates: sw }
        auth.verified = verified
        svc.mine.mockReset().mockResolvedValue({ ok: true, mine: { member: null, request: null, closed: null } })
        svc.request.mockReset().mockResolvedValue({ ok: true, inmName: 'Tangarará', expiresAt: DEC21 })
        const { unmount } = render(<JoinRequest ruc="20999999957" name="Tangarará" />)
        fireEvent.click(await screen.findByRole('button', { name: /pedir entrar/i }))
        await screen.findByText(/falta que tangarará confirme/i)
        expect(svc.mine).toHaveBeenCalledTimes(1)
        unmount()
      }
    })
  })
})
