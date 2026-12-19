// @vitest-environment jsdom
// COV-03 — Mi perfil's inmobiliaria card as drawn (w-profile): one card, the
// inmobiliaria's tile, «Trabajas en …» with the role, a line, then «Tu lugar
// en …» with what stays and SALIR DE … (red outline).
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

vi.mock('@/lib/capabilitySwitches', () => ({ useCapabilitySwitchState: () => true, useCapabilitySwitch: () => true }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: (sel: (s: unknown) => unknown) => sel({ firebaseUser: { uid: 'me' } }) }))
const svc = vi.hoisted(() => ({ mine: vi.fn() }))
vi.mock('../../services/membershipService', async (orig) => ({
  ...(await orig<typeof import('../../services/membershipService')>()),
  readMine: (...a: unknown[]) => svc.mine(...a),
}))
vi.mock('@/app/features/inmobiliariaClose/CerrarInmobiliaria', () => ({ default: () => null }))
import MiInmobiliaria from '../MiInmobiliaria'

const member = (over = {}) => ({ ok: true, mine: { member: { inmId: 'inmA', name: 'Sol del Norte', admin: false, attends: true, titular: false, ...over }, request: null, closed: null } })
beforeEach(() => svc.mine.mockReset())

describe('Mi perfil: the inmobiliaria card as drawn', () => {
  it('one card: tile, where she works, then her place and SALIR', async () => {
    svc.mine.mockResolvedValue(member())
    render(<MemoryRouter><MiInmobiliaria /></MemoryRouter>)
    const where = await screen.findByText('Trabajas en Sol del Norte')
    const card = where.closest('[data-card="inmobiliaria"]')!
    expect(card).toBeTruthy()
    expect(card.textContent).toContain('SN')
    expect(card.textContent).toContain('Asesor')
    expect(card.textContent).toContain('Tu lugar en Sol del Norte')
    expect(card.textContent).toContain('Tus publicaciones se quedan con Sol del Norte si te vas.')
    const salir = screen.getByRole('button', { name: /salir de sol del norte/i })
    expect(card.contains(salir)).toBe(true)
    expect(salir.getAttribute('data-variant')).toBe('destructive')
  })

  it('the titular: no «se quedan» line, she cannot leave', async () => {
    svc.mine.mockResolvedValue(member({ titular: true, admin: true }))
    render(<MemoryRouter><MiInmobiliaria /></MemoryRouter>)
    await screen.findByText(/no puedes salir mientras lo seas/)
    expect(screen.queryByText(/se quedan con Sol del Norte si te vas/)).toBeNull()
  })
})
