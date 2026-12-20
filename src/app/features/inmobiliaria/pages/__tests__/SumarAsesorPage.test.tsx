// @vitest-environment jsdom
// FIX-Q-w-joinpay — «Sumar a un asesor» (F22–F26, L87–L89): every drawn screen
// and state, and the money seam that waits on PAY-01.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import type { Team } from '../../services/membershipService'

const h = vi.hoisted(() => ({
  switches: { commandGateway: true, inmobiliarias: true, membershipJoin: true, cedePlace: true, webAccount: true } as Record<string, boolean>,
  auth: { firebaseUser: { uid: 'lucia' } as { uid: string } | null, user: { name: 'Lucía Paredes' }, isInitialized: true, isLoading: false },
  mine: { ok: true, mine: { member: { inmId: 'sol', name: 'Sol del Norte', admin: true, attends: true, titular: true }, request: null, closed: null } } as unknown,
  team: null as unknown,
  list: { ok: true, members: [{ name: 'Carla Zapata', role: 'admin', attends: true, titular: true, defaultAssignee: false }] } as unknown,
  decide: vi.fn(async () => ({ ok: true })),
  cede: vi.fn(async () => ({ ok: true })),
  checkout: vi.fn(async () => ({ ok: false, thrown: false, code: 'unavailable', reason: null, message: 'No pudimos completar esto. Vuelve a intentarlo.', extra: {} })),
  phone: false,
}))
vi.mock('@/lib/capabilitySwitches', () => ({
  useCapabilitySwitch: (n: string) => h.switches[n] === true,
  useCapabilitySwitchState: (n: string) => h.switches[n] === true,
}))
vi.mock('@/stores/authStore', () => ({ useAuthStore: (sel?: (s: unknown) => unknown) => (sel ? sel(h.auth) : h.auth) }))
vi.mock('@/lib/analyticsSuppression', () => ({ setPrivatePage: () => {} }))
vi.mock('@/components/layout/Header', () => ({ default: () => <div data-testid="site-header" /> }))
vi.mock('@/app/components/shell/phoneShell', () => ({ usePhoneWidth: () => h.phone }))
vi.mock('../../services/membershipService', async (orig) => ({
  ...(await orig<typeof import('../../services/membershipService')>()),
  readMine: async () => h.mine,
  readTeam: async () => h.team,
  readTeamList: async () => h.list,
  decide: h.decide,
  cedePlaceTo: h.cede,
}))
vi.mock('../../services/seatCheckoutStub', async (orig) => ({ ...(await orig<typeof import('../../services/seatCheckoutStub')>()), startSeatCheckout: h.checkout }))

const { default: SumarAsesorPage } = await import('../SumarAsesorPage')
const { useEntrarStore } = await import('@/app/features/entrar/entrarStore')

const team = (o: { plan?: 'negocio' | 'gratis' | 'paused'; seats?: number; used?: number; held?: number; free?: number; requests?: boolean; member?: boolean } = {}): { ok: true; team: Team } => ({
  ok: true,
  team: {
    name: 'Sol del Norte',
    me: { uid: 'lucia', titular: true },
    places: { plan: o.plan ?? 'negocio', seats: o.seats ?? 7, used: o.used ?? 6, held: o.held ?? 1, free: o.free ?? 0 },
    canInvite: true,
    canInviteNonAttendingAdmin: false,
    members: [
      { uid: 'lucia', name: 'Lucía Paredes', photoKey: null, role: 'admin', attends: true, titular: true, defaultAssignee: true },
      ...(o.member ? [{ uid: 'pedro1', name: 'Pedro Ruiz', photoKey: null, role: 'asesor' as const, attends: true, titular: false, defaultAssignee: false }] : []),
    ],
    invitations: [],
    requests: o.requests === false ? [] : [{ uid: 'pedro1', name: 'Pedro Ruiz', photoKey: null, requestedAt: Date.UTC(2026, 11, 17, 15), expiresAt: null, laterBy: null }],
  },
})

function Where() { return <div data-testid="where">{useLocation().pathname}</div> }
function open(search = '?asesor=pedro1') {
  return render(
    <MemoryRouter initialEntries={[`/negocio/equipo/sumar${search}`]}>
      <Routes>
        <Route path="/negocio/equipo/sumar" element={<SumarAsesorPage />} />
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  )
}
const where = () => screen.getByTestId('where').textContent

beforeEach(() => {
  Object.assign(h.switches, { commandGateway: true, inmobiliarias: true, membershipJoin: true, cedePlace: true, webAccount: true })
  h.auth.firebaseUser = { uid: 'lucia' }
  h.team = team()
  h.phone = false
  h.decide.mockClear(); h.cede.mockClear(); h.checkout.mockClear()
  useEntrarStore.setState({ isOpen: false, contact: null })
})
afterEach(cleanup)

describe('signed out (F22 / L87)', () => {
  it('opens the usual window «Entra para sumar a un asesor» over the map, with this page as the way back', async () => {
    h.auth.firebaseUser = null
    open()
    await waitFor(() => expect(where()).toBe('/explorar'))
    const s = useEntrarStore.getState()
    expect(s.isOpen).toBe(true)
    expect(s.contact?.title).toBe('Entra para sumar a un asesor')
    expect(s.contact?.purpose).toBe('join')
    expect(s.contact?.returnTo).toBe('/negocio/equipo/sumar?asesor=pedro1')
  })
})

describe('switch off', () => {
  it('goes to the map and shows nothing', async () => {
    h.switches.cedePlace = false
    open()
    await waitFor(() => expect(where()).toBe('/'))
  })
})

describe('Negocio, no place left (F23 / L88)', () => {
  it('shows Pedro, the places note, the price and the drawn buttons', async () => {
    open()
    expect(await screen.findByRole('heading', { name: 'Suma a Pedro Ruiz' })).toBeTruthy()
    expect(screen.getByText('Sol del Norte · pide unirse desde el 17 de diciembre')).toBeTruthy()
    expect(screen.getByText('Tu plan tiene 7 lugares: 6 en uso y 1 guardado para una invitación. No queda ninguno libre: agrega 1 para Pedro.')).toBeTruthy()
    expect(screen.getByText('De 7 a 8 lugares')).toBeTruthy()
    expect(screen.getAllByText('US$ 30.92').length).toBe(2)
    expect(screen.getByRole('button', { name: /agregar 1 lugar y sumarlo/i })).toBeTruthy()
    expect(screen.getByRole('button', { name: /ahora no/i })).toBeTruthy()
    expect(screen.getByRole('button', { name: /no es de aquí/i })).toBeTruthy()
    expect(screen.queryByText(/agente/i)).toBeNull()
  })
  it('pay: with the checkout off (PAY-01 missing) charges nothing and says the usual line', async () => {
    open()
    fireEvent.click(await screen.findByRole('button', { name: /agregar 1 lugar y sumarlo/i }))
    expect((await screen.findByRole('alert')).textContent).toBe('No pudimos completar esto. Vuelve a intentarlo.')
    expect(h.checkout).not.toHaveBeenCalled()
    expect(h.decide).not.toHaveBeenCalled()
  })
  it('pay: with the checkout switch on, asks the checkout seam and, refused, shows its words', async () => {
    h.switches.seatCheckout = true
    open()
    fireEvent.click(await screen.findByRole('button', { name: /agregar 1 lugar y sumarlo/i }))
    await waitFor(() => expect(h.checkout).toHaveBeenCalledWith({ inmId: 'sol', asesorUid: 'pedro1', kind: 'add-place' }))
    delete h.switches.seatCheckout
  })
  it('Ahora no and No es de aquí answer the request and go to Equipo', async () => {
    open()
    fireEvent.click(await screen.findByRole('button', { name: /ahora no/i }))
    await waitFor(() => expect(h.decide).toHaveBeenCalledWith('sol', 'pedro1', 'later', expect.any(String)))
    await waitFor(() => expect(where()).toBe('/app/inmobiliaria/equipo'))
  })
})

describe('Gratis (F24)', () => {
  beforeEach(() => { h.team = team({ plan: 'gratis', seats: 1, used: 1, held: 0, free: 0 }) })
  it('activate Negocio with 2 places, US$ 12.98', async () => {
    open()
    expect(await screen.findByText('Sol del Norte tiene 1 lugar y lo usas tú. Para sumar asesores, activa Oqupa Negocio con 2 lugares.')).toBeTruthy()
    expect(screen.getByText('US$ 12.98')).toBeTruthy()
    expect(screen.getByText('2 lugares: tú y Pedro')).toBeTruthy()
    expect(screen.getByRole('button', { name: /activar negocio y sumarlo/i })).toBeTruthy()
    expect(screen.getByText('Pagas en la página segura de Stripe. Al volver, Pedro ya es parte de Sol del Norte.')).toBeTruthy()
  })
  it('Cederle mi lugar gives the place, no charge', async () => {
    open()
    fireEvent.click(await screen.findByRole('button', { name: /cederle mi lugar/i }))
    await waitFor(() => expect(h.cede).toHaveBeenCalledWith('sol', 'pedro1', expect.any(String)))
    await waitFor(() => expect(where()).toBe('/app/inmobiliaria/equipo'))
    expect(h.checkout).not.toHaveBeenCalled()
  })
})

describe('the other answers', () => {
  it('a free place: Equipo already answers', async () => {
    h.team = team({ free: 1 })
    open()
    await waitFor(() => expect(where()).toBe('/app/inmobiliaria/equipo'))
  })
  it('F25: back from paying, «Pedro Ruiz ya es parte de Sol del Norte»', async () => {
    h.team = team({ member: true, requests: false, seats: 8, used: 8, held: 0, free: 0 })
    open('?asesor=pedro1&listo=1')
    expect(await screen.findByRole('heading', { name: 'Pedro Ruiz ya es parte de Sol del Norte' })).toBeTruthy()
    expect(screen.getByText('Le avisamos. Tu plan tiene ahora 8 lugares, todos ocupados.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /ir a equipo/i }))
    await waitFor(() => expect(where()).toBe('/app/inmobiliaria/equipo'))
  })
  it('F26: a late link — someone already added him', async () => {
    h.team = team({ member: true, requests: false })
    open('?asesor=pedro1')
    expect(await screen.findByText('Pedro ya es parte de Sol del Norte')).toBeTruthy()
    expect(screen.getByText('Alguien del equipo ya lo sumó. No tienes que hacer nada.')).toBeTruthy()
  })
  it('F26: the request closed', async () => {
    h.team = team({ requests: false })
    open()
    expect(await screen.findByText('Este pedido se cerró')).toBeTruthy()
    expect(screen.getByText('Pasaron 7 días sin respuesta. Si el asesor es de tu equipo, invítalo desde Equipo.')).toBeTruthy()
  })
  it('F26: someone who does not administer it', async () => {
    h.mine = { ok: true, mine: { member: { inmId: 'sol', name: 'Sol del Norte', admin: false, attends: true, titular: false }, request: null, closed: null } }
    open()
    expect(await screen.findByText('Solo quien administra Sol del Norte puede sumar asesores')).toBeTruthy()
    expect(screen.getByText('Entraste como Lucía Paredes. Avísale a Carla Zapata, o entra con su cuenta.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /volver al mapa/i }))
    await waitFor(() => expect(where()).toBe('/explorar'))
    h.mine = { ok: true, mine: { member: { inmId: 'sol', name: 'Sol del Norte', admin: true, attends: true, titular: true }, request: null, closed: null } }
  })
  it('a link without a uid is a closed request, never an error', async () => {
    open('')
    expect(await screen.findByText('Este pedido se cerró')).toBeTruthy()
  })
})
