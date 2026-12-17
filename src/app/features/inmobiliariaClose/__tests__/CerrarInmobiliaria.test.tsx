// @vitest-environment jsdom
// PLN-03 — closing an inmobiliaria from «Tu lugar en …» (F69 w-close-confirm,
// F70 w-close-others). Offered to its titular; the server (PLN-00) decides.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'

const state = vi.hoisted(() => ({ switches: {} as Record<string, boolean> }))
vi.mock('@/lib/capabilitySwitches', () => ({
  useCapabilitySwitchState: (name: string) => state.switches[name] ?? false,
  useCapabilitySwitch: (name: string) => state.switches[name] === true,
}))
vi.mock('@/stores/authStore', () => ({
  useAuthStore: (sel: (s: unknown) => unknown) => sel({ firebaseUser: { uid: 'raul' }, user: { name: 'Raúl Chira', isVerifiedRealtor: true } }),
}))
const neg = vi.hoisted(() => ({ list: vi.fn() }))
vi.mock('@/app/features/negocio/services/negocioService', () => ({ listCompanyListings: (...a: unknown[]) => neg.list(...a) }))
const mem = vi.hoisted(() => ({ team: vi.fn() }))
vi.mock('@/app/features/inmobiliaria/services/membershipService', async (orig) => ({
  ...(await orig<typeof import('@/app/features/inmobiliaria/services/membershipService')>()),
  readTeam: (...a: unknown[]) => mem.team(...a),
}))
const svc = vi.hoisted(() => ({ close: vi.fn(), page: vi.fn() }))
vi.mock('../closeService', async (orig) => ({
  ...(await orig<typeof import('../closeService')>()),
  closeInmobiliaria: (...a: unknown[]) => svc.close(...a),
  readPageSlug: (...a: unknown[]) => svc.page(...a),
}))
import CerrarInmobiliaria from '../CerrarInmobiliaria'

const ON = { commandGateway: true, inmobiliarias: true, inmobiliariaClose: true }
const L = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `l${i}`, status: 'available', aTuCargo: true }))
const person = (uid: string) => ({ uid, name: uid, photoKey: null, role: 'asesor', attends: true, titular: false, defaultAssignee: false })
const teamOf = (n: number) => ({ ok: true, team: { name: 'Tangarará', me: { uid: 'raul', titular: true }, members: [{ ...person('raul'), role: 'admin', titular: true }, ...Array.from({ length: n - 1 }, (_, i) => person(`p${i}`))], invitations: [{ inviteId: 'i1' }], requests: [] } })

function Where() {
  const loc = useLocation()
  return <p data-testid="where">{loc.pathname}|{JSON.stringify(loc.state ?? null)}</p>
}

const r = (titular = true) => render(
  <MemoryRouter initialEntries={['/app/profile']}>
    <Routes>
      <Route path="/app/profile" element={<CerrarInmobiliaria inmId="inmT" inmName="Tangarará" titular={titular} />} />
      <Route path="*" element={<Where />} />
    </Routes>
  </MemoryRouter>,
)

beforeEach(() => {
  state.switches = { ...ON }
  svc.close.mockReset(); svc.page.mockReset(); neg.list.mockReset(); mem.team.mockReset()
  neg.list.mockResolvedValue({ ok: true, listings: L(6), truncated: false })
  svc.page.mockResolvedValue('tangarara')
  mem.team.mockResolvedValue(teamOf(1))
})

describe('CerrarInmobiliaria', () => {
  it('off: nothing', () => {
    state.switches = { commandGateway: true, inmobiliarias: true }
    r()
    expect(screen.queryByRole('button', { name: 'Cerrar Tangarará' })).toBeNull()
  })

  it('not the titular: nothing', () => {
    r(false)
    expect(screen.queryByRole('button', { name: 'Cerrar Tangarará' })).toBeNull()
  })

  it('the last member: what closing does, as drawn (F69)', async () => {
    r()
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar Tangarará' }))
    const d = await screen.findByRole('alertdialog')
    expect(within(d).getByText('Eres la única persona de Tangarará')).toBeTruthy()
    await within(d).findByText('6 propiedades')
    expect(within(d).getByText(/vuelven a ti, a tu nombre, como están ahora, con sus números\./)).toBeTruthy()
    expect(within(d).getByText('La página oqupa.com/tangarara y su QR dejan de abrir. Quien los abra verá que Tangarará cerró su página.')).toBeTruthy()
    expect(within(d).getByText('Sigues siendo asesor independiente, con tu perfil y tus calificaciones.')).toBeTruthy()
    expect(within(d).getByText(/^Puedes reabrirla hasta el \d+ de [a-z]+\.$/)).toBeTruthy()
    expect(svc.close).not.toHaveBeenCalled()
  })

  it('confirmed: the server closes it; Mis propiedades opens with what it answered', async () => {
    svc.close.mockResolvedValue({ ok: true, name: 'Tangarará', returned: 6, reopenUntilWords: '16 de enero' })
    r()
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar Tangarará' }))
    const d = await screen.findByRole('alertdialog')
    await within(d).findByText('6 propiedades')
    fireEvent.click(within(d).getByRole('button', { name: 'Cerrar Tangarará' }))
    await waitFor(() => expect(svc.close).toHaveBeenCalledTimes(1))
    expect(svc.close.mock.calls[0]![0]).toBe('inmT')
    const where = await screen.findByTestId('where')
    expect(where.textContent).toBe('/app/listings|{"pln03Closed":{"inmId":"inmT","name":"Tangarará","returned":6,"reopenUntilWords":"16 de enero"}}')
  })

  it('with others in the team: no close, Ir a Equipo (F70)', async () => {
    mem.team.mockResolvedValue(teamOf(5))
    r()
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar Tangarará' }))
    const d = await screen.findByRole('alertdialog')
    await within(d).findByText('Para cerrar Tangarará, primero deben salir los demás del equipo.')
    expect(within(d).getByText('Hoy son 5 personas. Si quieres dejarla tú, pásale la administración a alguien del equipo.')).toBeTruthy()
    expect(within(d).queryByRole('button', { name: 'Cerrar Tangarará' })).toBeNull()
    fireEvent.click(within(d).getByRole('button', { name: 'Ir a Equipo' }))
    expect((await screen.findByTestId('where')).textContent).toBe('/app/inmobiliaria/equipo|null')
  })

  it('the server says others joined meanwhile: the same F70 window, its sentence', async () => {
    svc.close.mockResolvedValue({ ok: false, thrown: false, code: 'invalid', reason: 'not_last', message: 'Para cerrar Tangarará, primero deben salir los demás del equipo.', extra: {} })
    r()
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar Tangarará' }))
    const d = await screen.findByRole('alertdialog')
    await within(d).findByText('6 propiedades')
    fireEvent.click(within(d).getByRole('button', { name: 'Cerrar Tangarará' }))
    await screen.findByRole('button', { name: 'Ir a Equipo' })
    const d2 = screen.getByRole('alertdialog')
    expect(within(d2).getByText('Para cerrar Tangarará, primero deben salir los demás del equipo.')).toBeTruthy()
  })

  it('any other refusal: the server\'s words, the window stays; a lost answer retries with the same key', async () => {
    svc.close.mockResolvedValueOnce({ ok: false, thrown: true, code: 'error', reason: null, message: 'No pudimos completar esto. Vuelve a intentarlo.', extra: {} })
    svc.close.mockResolvedValueOnce({ ok: false, thrown: false, code: 'forbidden', reason: 'not_titular', message: 'Solo quien figura como titular puede cerrar la inmobiliaria.', extra: {} })
    r()
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar Tangarará' }))
    const d = await screen.findByRole('alertdialog')
    await within(d).findByText('6 propiedades')
    fireEvent.click(within(d).getByRole('button', { name: 'Cerrar Tangarará' }))
    await within(d).findByText('No pudimos completar esto. Vuelve a intentarlo.')
    fireEvent.click(within(d).getByRole('button', { name: 'Cerrar Tangarará' }))
    await within(d).findByText('Solo quien figura como titular puede cerrar la inmobiliaria.')
    expect(svc.close.mock.calls[0]![1]).toBe(svc.close.mock.calls[1]![1])
  })

  it('the count is unknown (a list too long): no number is guessed', async () => {
    neg.list.mockResolvedValue({ ok: true, listings: L(3), truncated: true })
    svc.page.mockResolvedValue(null)
    r()
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar Tangarará' }))
    const d = await screen.findByRole('alertdialog')
    await within(d).findByText('propiedades')
    expect(within(d).getByText('Su página y su QR dejan de abrir. Quien los abra verá que Tangarará cerró su página.')).toBeTruthy()
  })
})
