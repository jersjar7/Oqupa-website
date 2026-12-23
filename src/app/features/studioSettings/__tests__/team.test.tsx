// @vitest-environment jsdom
// STU-S1 — «Créditos del equipo · Quién puede gastarlos» (w-ea-equipo): the admin's per-person switch.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup, within } from '@testing-library/react'
import type { TeamMember } from '@/app/features/inmobiliaria/services/membershipService'

const h = vi.hoisted(() => ({ read: vi.fn(), policy: vi.fn(), team: vi.fn() }))
vi.mock('../studioSettingsService', async (orig) => ({
  ...(await orig<typeof import('../studioSettingsService')>()),
  readStudioSettings: h.read,
  setStudioPolicy: h.policy,
}))
vi.mock('@/app/features/inmobiliaria/services/membershipService', () => ({ readTeam: h.team }))

const { default: StudioTeamCredits } = await import('../StudioTeamCredits')

const m = (uid: string, name: string, role: 'admin' | 'asesor'): TeamMember => ({
  uid, name, photoKey: null, role, attends: true, titular: false, defaultAssignee: false,
})
const CARLA = m('carla', 'Carla Zapata', 'admin')
const LUCIA = m('lucia', 'Lucía Paredes', 'asesor')
const DIEGO = m('diego', 'Diego Ramírez', 'asesor')
const JORGE = m('jorge', 'Jorge Morales', 'asesor')

const company = (admin: boolean, allowedToGenerate: string[] = []) => ({
  ok: true, value: { aiLimit: { creditsPerMonth: 0, spent: 0 }, credits: null, company: { admin, mayGenerate: admin, allowedToGenerate } },
})

beforeEach(() => {
  h.read.mockReset().mockResolvedValue(company(true, ['lucia', 'diego']))
  h.team.mockReset().mockResolvedValue({ ok: true, team: { members: [CARLA, LUCIA, DIEGO, JORGE] } })
  h.policy.mockReset().mockImplementation(async (_i: string, list: string[]) => ({ ok: true, value: list }))
})
afterEach(cleanup)

const rowOf = (name: string) => screen.getByText(name).closest('li') as HTMLElement

describe('the admin\'s list', () => {
  it('shows each person with her switch; administradores are always on and no control; off says «pide aprobación»', async () => {
    render(<StudioTeamCredits inmId="inmA" myUid="carla" />)
    expect(await screen.findByText('Quién puede gastarlos')).toBeTruthy()
    expect(screen.getByText('Créditos del equipo')).toBeTruthy()
    expect(within(rowOf('Carla Zapata')).getByText('Tú · Administrador')).toBeTruthy()
    expect(within(rowOf('Carla Zapata')).queryByRole('switch')).toBeNull()
    expect(within(rowOf('Lucía Paredes')).getByRole('switch').getAttribute('aria-checked')).toBe('true')
    expect(within(rowOf('Jorge Morales')).getByRole('switch').getAttribute('aria-checked')).toBe('false')
    expect(within(rowOf('Jorge Morales')).getByText('Asesor · pide aprobación')).toBeTruthy()
    expect(screen.getByText('Si está apagado, su pedido llega a Aprobaciones y tú decides.')).toBeTruthy()
    expect(h.read).toHaveBeenCalledWith('carla', 'inm_inmA')
  })

  it('turning one on sends the whole list of asesores allowed, for her inmobiliaria', async () => {
    render(<StudioTeamCredits inmId="inmA" myUid="carla" />)
    fireEvent.click(await within(await screen.findByText('Jorge Morales').then((e) => e.closest('li') as HTMLElement)).findByRole('switch'))
    await waitFor(() => expect(h.policy).toHaveBeenCalledWith('inmA', ['lucia', 'diego', 'jorge']))
    await waitFor(() => expect(within(rowOf('Jorge Morales')).getByRole('switch').getAttribute('aria-checked')).toBe('true'))
  })

  it('turning one off removes only her; an admin is never written into the list', async () => {
    render(<StudioTeamCredits inmId="inmA" myUid="carla" />)
    await screen.findByText('Lucía Paredes')
    fireEvent.click(within(rowOf('Lucía Paredes')).getByRole('switch'))
    await waitFor(() => expect(h.policy).toHaveBeenCalledWith('inmA', ['diego']))
  })

  it('a refused change slides back and says it was not saved', async () => {
    h.policy.mockResolvedValueOnce({ ok: false, message: 'Solo un administrador puede hacerlo.' })
    render(<StudioTeamCredits inmId="inmA" myUid="carla" />)
    await screen.findByText('Jorge Morales')
    fireEvent.click(within(rowOf('Jorge Morales')).getByRole('switch'))
    expect(await screen.findByText('No se pudo guardar')).toBeTruthy()
    expect(within(rowOf('Jorge Morales')).getByRole('switch').getAttribute('aria-checked')).toBe('false')
  })
})

describe('who sees it', () => {
  it('an asesor sees nothing (the list is the admin\'s); a person with no company sees nothing', async () => {
    h.read.mockResolvedValue(company(false))
    const { container } = render(<StudioTeamCredits inmId="inmA" myUid="lucia" />)
    await waitFor(() => expect(h.read).toHaveBeenCalled())
    await waitFor(() => expect(container.querySelector('[data-testid="studio-team-credits"]')).toBeNull())
    expect(h.team).not.toHaveBeenCalled()
    cleanup()
    h.read.mockResolvedValue({ ok: true, value: { aiLimit: { creditsPerMonth: 0, spent: 0 }, credits: 0, company: null } })
    const second = render(<StudioTeamCredits inmId="inmA" myUid="x" />)
    await waitFor(() => expect(second.container.querySelector('[data-testid="studio-team-credits"]')).toBeNull())
  })

  it('a failed read is not shown as an empty list: it says so and can retry', async () => {
    h.read.mockResolvedValueOnce({ ok: false, message: '' })
    render(<StudioTeamCredits inmId="inmA" myUid="carla" />)
    expect((await screen.findByRole('alert')).textContent).toMatch(/No pudimos leer tu equipo/)
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByText('Lucía Paredes')).toBeTruthy()
  })
})
