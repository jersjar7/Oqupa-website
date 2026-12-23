// @vitest-environment jsdom
// ACC-12 — the heir step in "Antes de eliminar tu cuenta" (concept I9), behind
// the `titularExit` switch: the titular picks who receives; an administrador
// takes over at once; anyone else waits up to 7 days and nothing is deleted
// yet; the last member closes; the server's refusal is shown as written.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'
import type { TeamMember } from '@/app/features/inmobiliaria/services/membershipService'

const h = vi.hoisted(() => ({
  sw: true as boolean | 'loading',
  members: [] as unknown[],
  svc: { deleteAccount: vi.fn(), accountGone: vi.fn(), logout: vi.fn(), confirmAppleBeforeDeletion: vi.fn() },
  readTeam: vi.fn(),
}))
// STU-S1: only `titularExit` is on here; the Estudio IA settings (`estudioSettings`) have their own test.
vi.mock('@/lib/capabilitySwitches', () => ({ useCapabilitySwitchState: (name: string) => (name === 'titularExit' ? h.sw : false) }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: () => ({ firebaseUser: { uid: 'ada' } }) }))
vi.mock('@/services/authService', () => ({ authService: h.svc }))
vi.mock('@/app/features/whatsapp/whatsappService', () => ({ loadStatus: async () => null }))
vi.mock('@/app/features/inmobiliaria/services/membershipService', () => ({ readTeam: h.readTeam }))

const { default: DeleteAccountModal } = await import('../DeleteAccountModal')

const m = (uid: string, name: string, role: 'admin' | 'asesor', since: number, extra: Partial<TeamMember> = {}): TeamMember => ({
  uid, name, photoKey: null, role, attends: true, titular: false, defaultAssignee: false, since, ...extra,
})
const ADA = m('ada', 'Ada Ríos', 'admin', 1, { titular: true, defaultAssignee: true })
const CARLA = m('carla', 'Carla Zapata', 'admin', 4)
const LUCIA = m('lucia', 'Lucía Paredes', 'asesor', 5)
const ctx = { kind: 'member', inmId: 'inmA', inmName: 'Sol del Norte', role: 'admin' } as never

function open(onDeleted = vi.fn()) {
  render(<DeleteAccountModal open onClose={vi.fn()} ctx={ctx} isTitular onDeleted={onDeleted} />)
  return onDeleted
}

beforeEach(() => {
  // jsdom has no <dialog> methods
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true }
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false }
  h.sw = true
  h.members = [ADA, CARLA, LUCIA]
  h.readTeam.mockReset().mockImplementation(async () => ({ ok: true, team: { members: h.members } }))
  h.svc.deleteAccount.mockReset().mockResolvedValue({ status: 'deleted' })
  h.svc.confirmAppleBeforeDeletion.mockReset().mockResolvedValue({ proceed: true })
})
afterEach(cleanup)

describe('the titular picks who receives', () => {
  it('every other member is a choice; nothing can be pressed until one is chosen', async () => {
    open()
    await screen.findByRole('radio', { name: /Carla Zapata/ })
    expect(screen.getAllByRole('radio').map((r) => r.textContent)).toEqual([
      expect.stringContaining('Carla Zapata'), expect.stringContaining('Lucía Paredes'),
    ])
    expect(screen.getByText('Elige quién la recibe', { selector: '*' })).toBeTruthy()
    expect(screen.getByRole('button', { name: /eliminar mi cuenta/i }).getAttribute('aria-disabled')).toBe('true')
    expect(screen.queryByText(/escribiéndonos desde Ayuda/)).toBeNull()
  })

  it('an administrador: handed over and deleted at once', async () => {
    const onDeleted = open()
    fireEvent.click(await screen.findByRole('radio', { name: /Carla Zapata/ }))
    expect(screen.getByText(/Carla pasa a ser titular de Sol del Norte ahora/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Pasar a Carla y eliminar mi cuenta' }))
    await waitFor(() => expect(onDeleted).toHaveBeenCalled())
    expect(h.svc.deleteAccount).toHaveBeenCalledWith({ heirUid: 'carla' })
  })

  it('anyone else: nothing deleted yet; she reads until when and stays', async () => {
    h.svc.deleteAccount.mockResolvedValue({ status: 'scheduled', deleteAt: Date.parse('2026-12-18T05:00:00Z') })
    const onDeleted = open()
    fireEvent.click(await screen.findByRole('radio', { name: /Lucía Paredes/ }))
    expect(screen.getByText(/Lucía tiene 7 días para aceptar/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Pasar a Lucía y eliminar mi cuenta' }))
    expect(await screen.findByText('Listo. Lucía tiene hasta el 18 de diciembre para aceptar. Tu cuenta se elimina cuando Lucía acepte, o el 18 de diciembre si no acepta.')).toBeTruthy()
    expect(h.svc.deleteAccount).toHaveBeenCalledWith({ heirUid: 'lucia' })
    expect(onDeleted).not.toHaveBeenCalled()
  })

  it('the server refusal is shown exactly as written', async () => {
    h.svc.deleteAccount.mockRejectedValue({ code: 'functions/failed-precondition', message: 'Esa persona ya no está en el equipo. Elige a otra.' })
    open()
    fireEvent.click(await screen.findByRole('radio', { name: /Lucía Paredes/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Pasar a Lucía y eliminar mi cuenta' }))
    expect((await screen.findByRole('alert')).textContent).toBe('Esa persona ya no está en el equipo. Elige a otra.')
  })
})

describe('closing only for the last member', () => {
  it('alone: "Cerrar inmobiliaria y eliminar mi cuenta", no choices', async () => {
    h.members = [ADA]
    const onDeleted = open()
    const btn = await screen.findByRole('button', { name: 'Cerrar inmobiliaria y eliminar mi cuenta' })
    expect(screen.queryAllByRole('radio')).toHaveLength(0)
    fireEvent.click(btn)
    await waitFor(() => expect(onDeleted).toHaveBeenCalled())
    expect(h.svc.deleteAccount).toHaveBeenCalledWith({ close: true })
  })

  it('with others: closing is never offered', async () => {
    open()
    await screen.findByRole('radio', { name: /Carla Zapata/ })
    expect(screen.queryByText(/Cerrar inmobiliaria/)).toBeNull()
  })
})

describe('switch off', () => {
  it('the step is not there; the one line, as before', async () => {
    h.sw = false
    open()
    expect(screen.getByText(/^Eres titular de Sol del Norte:/)).toBeTruthy()
    expect(screen.queryAllByRole('radio')).toHaveLength(0)
    expect(h.readTeam).not.toHaveBeenCalled()
  })
})
