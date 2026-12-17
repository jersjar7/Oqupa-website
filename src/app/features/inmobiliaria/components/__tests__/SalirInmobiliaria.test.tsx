// @vitest-environment jsdom
// NEG-17 — SALIR (ACC-13, 03 §2.4 "Leaving"): what stays, who attends now; the server decides.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'

vi.mock('@/stores/authStore', () => ({
  useAuthStore: (sel: (s: unknown) => unknown) => sel({ firebaseUser: { uid: 'bea' }, user: { name: 'Bea Paz', isVerifiedRealtor: true } }),
}))
const neg = vi.hoisted(() => ({ list: vi.fn() }))
vi.mock('@/app/features/negocio/services/negocioService', () => ({ listCompanyListings: (...a: unknown[]) => neg.list(...a) }))
const svc = vi.hoisted(() => ({ leave: vi.fn(), list: vi.fn(), team: vi.fn() }))
vi.mock('../../services/membershipService', async (orig) => ({
  ...(await orig<typeof import('../../services/membershipService')>()),
  leaveInmobiliaria: (...a: unknown[]) => svc.leave(...a),
  readTeamList: (...a: unknown[]) => svc.list(...a),
  readTeam: (...a: unknown[]) => svc.team(...a),
}))
import SalirInmobiliaria from '../SalirInmobiliaria'

HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) { this.setAttribute('open', '') }
HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) { this.removeAttribute('open') }

const L = (n: number, mine: number) => Array.from({ length: n }, (_, i) => ({ id: `l${i}`, status: 'available', aTuCargo: i < mine }))
const member = (name: string, o: Record<string, unknown> = {}) => ({ name, role: 'asesor', attends: true, titular: false, defaultAssignee: false, ...o })

beforeEach(() => {
  svc.leave.mockReset(); svc.list.mockReset(); svc.team.mockReset(); neg.list.mockReset()
  neg.list.mockResolvedValue({ ok: true, listings: L(8, 5), truncated: false })
  svc.list.mockResolvedValue({ ok: true, members: [member('Ada Ruiz', { role: 'admin', titular: true }), member('Andrea Seminario', { defaultAssignee: true }), member('Bea Paz')] })
})

const open = async () => {
  render(<SalirInmobiliaria inmId="inmA" inmName="Sol del Norte" titular={false} admin={false} />)
  fireEvent.click(screen.getByRole('button', { name: 'Salir de Sol del Norte' }))
  return screen.getByRole('alertdialog')
}

describe('SalirInmobiliaria', () => {
  it('says what stays and who attends it now', async () => {
    const d = await open()
    await within(d).findByText('Tus 5 publicaciones y sus próximas visitas se quedan con Sol del Norte. Las atenderá Andrea Seminario.')
    expect(within(d).getByText('Los dueños de las propiedades que te eligieron deciden si siguen contigo.')).toBeTruthy()
    expect(within(d).getByText('Vuelves a ser asesor independiente. Tu perfil y tus calificaciones siguen contigo.')).toBeTruthy()
  })

  it('she was the default and nobody else attends: says so, names nobody', async () => {
    svc.list.mockResolvedValue({ ok: true, members: [member('Ada Ruiz', { role: 'admin', titular: true, attends: false }), member('Bea Paz', { defaultAssignee: true })] })
    const d = await open()
    await within(d).findByText('Sol del Norte se queda sin nadie que atienda a los compradores; sus administradores lo resuelven.')
    expect(within(d).getByText('Tus 5 publicaciones y sus próximas visitas se quedan con Sol del Norte.')).toBeTruthy()
  })

  it('SALIR runs the command in the company account; then she is told', async () => {
    svc.leave.mockResolvedValue({ ok: true, moved: 5, assignedTo: 'andrea' })
    const d = await open()
    await within(d).findByText(/Las atenderá Andrea/)
    fireEvent.click(within(d).getByRole('button', { name: /^salir$/i }))
    await waitFor(() => expect(svc.leave).toHaveBeenCalledTimes(1))
    expect(svc.leave.mock.calls[0]![0]).toBe('inmA')
    expect(await screen.findByText('Ya no estás en Sol del Norte')).toBeTruthy()
  })

  it('refused (the only admin): the server\'s words, the window stays', async () => {
    svc.leave.mockResolvedValue({ ok: false, thrown: false, code: 'invalid', reason: 'name_admin_first', message: 'Primero nombra a otra administradora.', extra: {} })
    const d = await open()
    await within(d).findByText(/Las atenderá/)
    fireEvent.click(within(d).getByRole('button', { name: /^salir$/i }))
    await within(d).findByText('Primero nombra a otra administradora.')
    expect(screen.queryByText('Ya no estás en Sol del Norte')).toBeNull()
  })

  it('a lost answer retries with the same key', async () => {
    svc.leave.mockResolvedValueOnce({ ok: false, thrown: true, code: 'error', reason: null, message: 'No pudimos completar esto. Vuelve a intentarlo.', extra: {} })
    svc.leave.mockResolvedValueOnce({ ok: true, moved: 5, assignedTo: null })
    const d = await open()
    await within(d).findByText(/Las atenderá/)
    fireEvent.click(within(d).getByRole('button', { name: /^salir$/i }))
    await within(d).findByText('No pudimos completar esto. Vuelve a intentarlo.')
    fireEvent.click(within(d).getByRole('button', { name: /^salir$/i }))
    await waitFor(() => expect(svc.leave).toHaveBeenCalledTimes(2))
    expect(svc.leave.mock.calls[0]![1]).toBe(svc.leave.mock.calls[1]![1])
  })

  it('the titular: no SALIR', () => {
    render(<SalirInmobiliaria inmId="inmA" inmName="Sol del Norte" titular admin />)
    expect(screen.queryByRole('button', { name: /salir/i })).toBeNull()
    expect(screen.getByText('Eres el titular de Sol del Norte: no puedes salir mientras lo seas.')).toBeTruthy()
  })

  // ALN-05 (w-profile-leave, builder note 10): one wording before and after —
  // «Vuelves a ser asesor independiente», never «Sigues siendo».
  it('ALN-05: after leaving, the same words as the window: «Vuelves a ser asesor independiente»', async () => {
    svc.leave.mockResolvedValue({ ok: true, moved: 5, assignedTo: 'andrea' })
    const d = await open()
    await within(d).findByText(/Las atenderá Andrea/)
    fireEvent.click(within(d).getByRole('button', { name: /^salir$/i }))
    const line = await screen.findByText(/Vuelves a ser asesor independiente: tu perfil y tus calificaciones siguen contigo\./)
    expect(line.textContent).toBe('Tus publicaciones y sus próximas visitas se quedan con Sol del Norte. Vuelves a ser asesor independiente: tu perfil y tus calificaciones siguen contigo. Los dueños de las propiedades que te eligieron deciden si siguen contigo.')
    expect(document.body.textContent).not.toMatch(/Sigues siendo/)
  })

  it('ALN-05: each line of the window has its icon, as drawn (house, handshake, id card)', async () => {
    const d = await open()
    const first = await within(d).findByText(/Las atenderá Andrea/)
    const rows = [first, within(d).getByText(/Los dueños de las propiedades/), within(d).getByText(/Vuelves a ser asesor/)]
    const icons = rows.map((r) => r.closest('li')?.querySelector('svg')?.getAttribute('class') ?? '')
    expect(icons[0]).toMatch(/lucide-house/)
    expect(icons[1]).toMatch(/lucide-handshake/)
    expect(icons[2]).toMatch(/lucide-id-card/)
  })

  it('the success line uses the server\'s answer, never a guessed name', async () => {
    svc.leave.mockResolvedValue({ ok: true, moved: 5, assignedTo: null })
    const d = await open()
    await within(d).findByText(/Las atenderá Andrea/)
    fireEvent.click(within(d).getByRole('button', { name: /^salir$/i }))
    expect(await screen.findByText(/se quedan con Sol del Norte; por ahora nadie las atiende/)).toBeTruthy()
    expect(screen.queryByText(/las atiende Andrea/)).toBeNull()
  })

  it('a colleague with her name: the list cannot tell them apart, so it names nobody and warns of nothing', async () => {
    svc.list.mockResolvedValue({ ok: true, members: [member('Bea Paz', { defaultAssignee: true }), member('Bea Paz')] })
    const d = await open()
    await within(d).findByText(/se quedan con Sol del Norte\.$/)
    expect(within(d).queryByText(/se queda sin nadie/)).toBeNull()
  })

  it('an admin: who takes over is exact (the team with ids), the default when it is not her', async () => {
    svc.team.mockResolvedValue({ ok: true, team: {
      name: 'Sol del Norte', me: { uid: 'bea', titular: false }, places: { plan: 'negocio', seats: 5, used: 3, held: 0, free: 2 },
      canInvite: true, canInviteNonAttendingAdmin: true, invitations: [], requests: [],
      members: [
        { uid: 'bea', name: 'Bea Paz', photoKey: null, role: 'admin', attends: true, titular: false, defaultAssignee: true, since: 1 },
        { uid: 'old', name: 'Oscar Antiguo', photoKey: null, role: 'asesor', attends: true, titular: false, defaultAssignee: false, since: 0 },
        { uid: 'new', name: 'Nina Nueva', photoKey: null, role: 'asesor', attends: true, titular: false, defaultAssignee: false, since: 5 },
      ],
    } })
    render(<SalirInmobiliaria inmId="inmA" inmName="Sol del Norte" titular={false} admin />)
    fireEvent.click(screen.getByRole('button', { name: 'Salir de Sol del Norte' }))
    expect(await screen.findByText(/Las atenderá Oscar Antiguo\./)).toBeTruthy()
    expect(svc.list).not.toHaveBeenCalled()
  })

  it('closed after a lost answer: everything is read again', async () => {
    const assign = vi.fn()
    Object.defineProperty(window, 'location', { value: { ...window.location, assign }, configurable: true })
    svc.leave.mockResolvedValue({ ok: false, thrown: true, code: 'error', reason: null, message: 'No pudimos completar esto. Vuelve a intentarlo.', extra: {} })
    const d = await open()
    await within(d).findByText(/Las atenderá/)
    fireEvent.click(within(d).getByRole('button', { name: /^salir$/i }))
    await within(d).findByText('No pudimos completar esto. Vuelve a intentarlo.')
    fireEvent.click(within(d).getByRole('button', { name: /cancelar/i }))
    expect(assign).toHaveBeenCalledWith('/app/profile')
  })

  it('after leaving, the invitation links she kept on this browser go', async () => {
    window.localStorage.setItem('oqupa.inviteLinks.bea', '{}')
    svc.leave.mockResolvedValue({ ok: true, moved: 0, assignedTo: 'andrea' })
    const d = await open()
    await within(d).findByText(/Las atenderá/)
    fireEvent.click(within(d).getByRole('button', { name: /^salir$/i }))
    await screen.findByText(/Ya no estás en Sol del Norte/)
    expect(window.localStorage.getItem('oqupa.inviteLinks.bea')).toBeNull()
  })
})
