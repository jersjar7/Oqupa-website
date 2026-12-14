// @vitest-environment jsdom
// ACC-05 — oqupa.com/invitacion/<token> (concept agentjoin A-H9, invitelink
// A-H10): every situation of one link answered, and ACEPTAR once.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import type { Invitation } from '../../services/membershipService'

const state = vi.hoisted(() => ({
  switches: {} as Record<string, boolean | 'loading'>,
  auth: {} as Record<string, unknown>,
  returnUrl: null as string | null,
}))
vi.mock('@/lib/capabilitySwitches', () => ({
  useCapabilitySwitchState: (name: string) => state.switches[name] ?? false,
  useCapabilitySwitch: (name: string) => state.switches[name] === true,
}))
const privatePage = vi.hoisted(() => vi.fn())
vi.mock('@/lib/analyticsSuppression', () => ({ setPrivatePage: privatePage }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: () => state.auth }))
vi.mock('@/lib/utils', async (orig) => ({
  ...(await orig<typeof import('@/lib/utils')>()),
  setReturnUrl: (u: string) => { state.returnUrl = u },
}))
const svc = vi.hoisted(() => ({ read: vi.fn(), accept: vi.fn(), keys: 0 }))
vi.mock('../../services/membershipService', async (orig) => ({
  ...(await orig<typeof import('../../services/membershipService')>()),
  readInvitation: (...a: unknown[]) => svc.read(...a),
  acceptInvitation: (...a: unknown[]) => svc.accept(...a),
  newIdempotencyKey: () => `key-000000000000000${++svc.keys}`,
}))

import InvitacionPage from '../InvitacionPage'

const TOKEN = 'A'.repeat(43)
const ON = { commandGateway: true, inmobiliarias: true, membershipJoin: true }
const SIGNED_IN = {
  isInitialized: true, isLoading: false,
  firebaseUser: { uid: 'diego', emailVerified: true },
  user: { name: 'Diego', isPhoneVerified: true },
}
const inv = (over: Partial<Invitation> = {}): Invitation => ({
  inmName: 'Sol del Norte', invitedBy: 'Ada', role: 'asesor', attends: true, maskedPhone: '+51 900 *** 104',
  expiresAt: Date.parse('2026-12-21T17:00:00Z'), state: 'open', viewer: 'ok', memberOf: null, ...over,
})

const renderAt = (token = TOKEN) => render(
  <MemoryRouter initialEntries={[`/invitacion/${token}`]}>
    <Routes>
      <Route path="/invitacion/:token" element={<InvitacionPage />} />
      <Route path="/app/verify" element={<div>VERIFICAR</div>} />
      <Route path="/app/login" element={<div>LOGIN</div>} />
      <Route path="/app/profile" element={<div>PERFIL</div>} />
      <Route path="/" element={<div>INICIO</div>} />
    </Routes>
  </MemoryRouter>,
)

beforeEach(() => {
  state.switches = { ...ON }
  state.auth = { ...SIGNED_IN }
  state.returnUrl = null
  svc.read.mockReset(); svc.accept.mockReset()
})

describe('InvitacionPage', () => {
  it('switch off: no page', () => {
    state.switches = { ...ON, membershipJoin: false }
    renderAt()
    expect(screen.getByText('INICIO')).toBeTruthy()
  })

  it('signed out: sign-in that comes back here, nothing read', () => {
    state.auth = { isInitialized: true, isLoading: false, firebaseUser: null, user: null }
    renderAt()
    fireEvent.click(screen.getByRole('button', { name: /iniciar sesión/i }))
    expect(state.returnUrl).toBe(`/invitacion/${TOKEN}`)
    expect(screen.getByText('LOGIN')).toBeTruthy()
    expect(svc.read).not.toHaveBeenCalled()
  })

  it('not yet verified: to the verify steps, coming back here', () => {
    state.auth = { ...SIGNED_IN, user: { name: 'Diego', isPhoneVerified: false } }
    renderAt()
    expect(screen.getByText('VERIFICAR')).toBeTruthy()
    expect(state.returnUrl).toBe(`/invitacion/${TOKEN}`)
  })

  it('a malformed link says so without calling the server', () => {
    renderAt('short')
    expect(screen.getByText(/este enlace no es válido/i)).toBeTruthy()
    expect(svc.read).not.toHaveBeenCalled()
  })

  it('the open invitation: who, as what, until when; ACEPTAR makes her a member', async () => {
    svc.read.mockResolvedValue({ ok: true, invitation: inv() })
    svc.accept.mockResolvedValue({ ok: true, name: 'Sol del Norte', role: 'asesor' })
    renderAt()
    await screen.findByText('Únete a Sol del Norte')
    expect(screen.getByText(/ada te invita como asesor/i)).toBeTruthy()
    expect(screen.getByText(/21 de diciembre/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /aceptar/i }))
    await screen.findByText('Ya eres parte de Sol del Norte')
    expect(svc.accept.mock.calls[0]!.slice(0, 2)).toEqual(['diego', TOKEN])
  })

  it.each([
    [{ viewer: 'wrong_phone' as const }, /es para otro celular/i],
    [{ viewer: 'member_here' as const }, /ya eres parte de sol del norte/i],
    [{ viewer: 'member_elsewhere' as const, memberOf: 'Casa Piura' }, /ya eres parte de otra inmobiliaria/i],
    [{ viewer: 'plan_paused' as const }, /no puede sumar personas/i],
    [{ state: 'expired' as const }, /esta invitación venció/i],
    [{ state: 'used' as const }, /ya se usó/i],
    [{ state: 'cancelled' as const }, /ya no está abierta/i],
  ])('%o: answered, no ACEPTAR', async (over, text) => {
    svc.read.mockResolvedValue({ ok: true, invitation: inv(over) })
    renderAt()
    await screen.findByText(text)
    expect(screen.queryByRole('button', { name: /aceptar/i })).toBeNull()
  })

  it('a refused accept shows the server message and keeps ACEPTAR', async () => {
    svc.read.mockResolvedValue({ ok: true, invitation: inv() })
    svc.accept.mockResolvedValue({ ok: false, thrown: false, code: 'invalid', reason: 'no_place', message: 'Esta inmobiliaria no tiene lugares libres.', extra: {} })
    renderAt()
    fireEvent.click(await screen.findByRole('button', { name: /aceptar/i }))
    await screen.findByText('Esta inmobiliaria no tiene lugares libres.')
    expect(screen.getByRole('button', { name: /aceptar/i })).toBeTruthy()
  })

  it('a missing invitation', async () => {
    svc.read.mockResolvedValue({ ok: false, thrown: false, code: 'not_found', reason: 'invitation_missing', message: 'x', extra: {} })
    renderAt()
    await screen.findByText(/esta invitación no existe/i)
  })

  it('the sign-in has no phone: verify again, then back here (review r2 #3)', async () => {
    svc.read.mockResolvedValue({ ok: true, invitation: inv({ viewer: 'phone_required' }) })
    renderAt()
    fireEvent.click(await screen.findByRole('button', { name: /verificar mi celular/i }))
    expect(state.returnUrl).toBe(`/invitacion/${TOKEN}`)
    expect(screen.queryByRole('button', { name: /aceptar/i })).toBeNull()
  })

  it('turns analytics off for the page load: the address is a key (hostile review r3)', async () => {
    svc.read.mockResolvedValue({ ok: true, invitation: inv() })
    renderAt()
    expect(privatePage).toHaveBeenCalledWith(true)
  })
})
