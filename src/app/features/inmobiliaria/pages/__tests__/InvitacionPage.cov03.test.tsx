// @vitest-environment jsdom
// COV-03 — oqupa.com/invitacion/<token> as drawn (w-invitacion, w-invite-signin,
// w-invite-states, w-invite-done): the inmobiliaria's tile, the lines with
// their icons, one full-width button; and NEG-15's «what moves» lines, in the
// app's own words, when the server names them (ADR-086 #5).
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import type { Invitation } from '../../services/membershipService'

const state = vi.hoisted(() => ({ auth: {} as Record<string, unknown> }))
vi.mock('@/lib/capabilitySwitches', () => ({
  useCapabilitySwitchState: () => true,
  useCapabilitySwitch: () => true,
}))
vi.mock('@/lib/analyticsSuppression', () => ({ setPrivatePage: vi.fn() }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: () => state.auth }))
vi.mock('@/lib/utils', async (orig) => ({ ...(await orig<typeof import('@/lib/utils')>()), setReturnUrl: vi.fn() }))
const svc = vi.hoisted(() => ({ read: vi.fn(), accept: vi.fn() }))
vi.mock('../../services/membershipService', async (orig) => ({
  ...(await orig<typeof import('../../services/membershipService')>()),
  readInvitation: (...a: unknown[]) => svc.read(...a),
  acceptInvitation: (...a: unknown[]) => svc.accept(...a),
}))

import InvitacionPage from '../InvitacionPage'

const TOKEN = 'A'.repeat(43)
const SIGNED_IN = { isInitialized: true, isLoading: false, firebaseUser: { uid: 'lucia', emailVerified: true }, user: { name: 'Lucía', isPhoneVerified: true } }
const inv = (over: Partial<Invitation> = {}): Invitation => ({
  inmName: 'Sol del Norte', invitedBy: 'Carla Zapata', role: 'asesor', attends: true, maskedPhone: '+51 900 *** 103',
  expiresAt: Date.parse('2026-12-23T17:00:00Z'), state: 'open', viewer: 'ok', memberOf: null, logoKey: null, moves: null, ...over,
})
const renderAt = () => render(
  <MemoryRouter initialEntries={[`/invitacion/${TOKEN}`]}>
    <Routes><Route path="/invitacion/:token" element={<InvitacionPage />} /></Routes>
  </MemoryRouter>,
)
const icons = (c: HTMLElement) => [...c.querySelectorAll('[data-icon]')].map((e) => e.getAttribute('data-icon'))

beforeEach(() => { state.auth = { ...SIGNED_IN }; svc.read.mockReset(); svc.accept.mockReset() })

describe('Invitación as drawn', () => {
  it('the tile with the initials, INVITACIÓN, and the four drawn lines with their icons', async () => {
    svc.read.mockResolvedValue({ ok: true, invitation: inv() })
    const { container } = renderAt()
    await screen.findByText('Únete a Sol del Norte')
    expect(screen.getByText('SN')).toBeTruthy()
    expect(screen.getByText('Carla Zapata te invita como asesor.')).toBeTruthy()
    expect(icons(container)).toEqual(['profile', 'star', 'chat', 'house', 'cancel'])
    expect(screen.getByText('Si pediste entrar a otra inmobiliaria, ese pedido se cancela.')).toBeTruthy()
    // Hostile review r1: the accept moves her listings whatever the switch, so the
    // consent names it even when the server gives no count (ADR-083, ADR-086 #5).
    expect(screen.getByText('Tus publicaciones pasan a Sol del Norte y se quedan ahí si te vas.')).toBeTruthy()
    // No figures the server does not give (NEG-15 left them out too).
    expect(screen.queryByText(/Verificada/)).toBeNull()
    expect(screen.getByText('La invitación vence el 23 de diciembre.')).toBeTruthy()
    const btn = screen.getByRole('button', { name: /aceptar/i })
    expect(btn.closest('[class*="w-full"]')).toBeTruthy()
  })

  it('with what moves (NEG-15): the app\'s lines, and her real request instead of the general one', async () => {
    svc.read.mockResolvedValue({ ok: true, invitation: inv({ moves: { listings: 2, boosts: 1, ownersChose: 1, requestTo: 'Casa Piura' } }) })
    renderAt()
    await screen.findByText('Únete a Sol del Norte')
    expect(screen.getByText(/Tus 2 publicaciones pasan a Sol del Norte contigo a cargo\./)).toBeTruthy()
    expect(screen.getByText('Si te vas o te quitan del equipo, tus publicaciones se quedan con Sol del Norte.')).toBeTruthy()
    expect(screen.getByText('La casa del dueño que te eligió sigue siendo suya; él decide si sigue contigo.')).toBeTruthy()
    expect(screen.getByText('Tu destacado pasa a Sol del Norte hasta que termine.')).toBeTruthy()
    expect(screen.getByText('Tu solicitud a Casa Piura se cancela.')).toBeTruthy()
    expect(screen.queryByText(/Si pediste entrar/)).toBeNull()
  })

  it('moves with nothing to move and no request: only the drawn profile lines', async () => {
    svc.read.mockResolvedValue({ ok: true, invitation: inv({ moves: { listings: 0, boosts: 0, ownersChose: 0, requestTo: null } }) })
    const { container } = renderAt()
    await screen.findByText('Únete a Sol del Norte')
    expect(icons(container)).toEqual(['profile', 'star', 'chat'])
  })

  it('one publication: singular', async () => {
    svc.read.mockResolvedValue({ ok: true, invitation: inv({ moves: { listings: 1, boosts: 0, ownersChose: 0, requestTo: null } }) })
    renderAt()
    expect(await screen.findByText(/Tu publicación pasa a Sol del Norte contigo a cargo\./)).toBeTruthy()
    expect(screen.getByText('Si te vas o te quitan del equipo, tu publicación se queda con Sol del Norte.')).toBeTruthy()
  })

  it('accepted: the check, LISTO, IR A MI PERFIL', async () => {
    svc.read.mockResolvedValue({ ok: true, invitation: inv() })
    svc.accept.mockResolvedValue({ ok: true, name: 'Sol del Norte', role: 'asesor' })
    const { container } = renderAt()
    fireEvent.click(await screen.findByRole('button', { name: /aceptar/i }))
    await screen.findByText('Ya eres parte de Sol del Norte')
    expect(icons(container)).toEqual(['done'])
    expect(screen.getByText('Listo')).toBeTruthy()
    expect(screen.getByRole('button', { name: /ir a mi perfil/i })).toBeTruthy()
  })

  it('signed out: the envelope, INICIAR SESIÓN and CREAR CUENTA, each full width', () => {
    state.auth = { isInitialized: true, isLoading: false, firebaseUser: null, user: null }
    const { container } = renderAt()
    expect(icons(container)).toEqual(['envelope'])
    for (const name of [/iniciar sesión/i, /crear cuenta/i]) {
      expect(screen.getByRole('button', { name }).closest('[class*="w-full"]')).toBeTruthy()
    }
  })

  it.each([
    [{ viewer: 'wrong_phone' as const }, 'phone'],
    [{ state: 'expired' as const }, 'expired'],
    [{ state: 'used' as const }, 'used'],
    [{ state: 'cancelled' as const }, 'closed'],
    [{ viewer: 'member_elsewhere' as const, memberOf: 'Casa Piura' }, 'building'],
    [{ viewer: 'plan_paused' as const }, 'people'],
    [{ viewer: 'not_joinable' as const }, 'people'],
  ])('%o: its drawn icon and IR A MI PERFIL', async (over, icon) => {
    svc.read.mockResolvedValue({ ok: true, invitation: inv(over) })
    const { container } = renderAt()
    const btn = await screen.findByRole('button', { name: /ir a mi perfil/i })
    expect(icons(container)).toEqual([icon])
    expect(btn.getAttribute('data-variant')).toBe('outline')
  })

  it('no such invitation: the broken link, no button', async () => {
    svc.read.mockResolvedValue({ ok: false, thrown: false, code: 'not_found', reason: 'invitation_missing', message: 'x', extra: {} })
    const { container } = renderAt()
    await screen.findByText('Esta invitación no existe')
    expect(icons(container)).toEqual(['missing'])
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('verify: the shield and VERIFICAR MI CELULAR, filled', async () => {
    svc.read.mockResolvedValue({ ok: true, invitation: inv({ viewer: 'phone_required' }) })
    const { container } = renderAt()
    const btn = await screen.findByRole('button', { name: /verificar mi celular/i })
    expect(icons(container)).toEqual(['verify'])
    expect(btn.getAttribute('data-variant')).toBe('main')
  })
})
