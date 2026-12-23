// @vitest-environment jsdom
// ASI-15 — Asistente · el equipo (boards w-ai-home, w-ai-reminded,
// w-ai-agentoff, w-ai-pauseall, w-ai-paused, w-ai-usage, w-ai-agent,
// w-ai-agentview). Gate, website half: the admin pauses all and resumes,
// turns one off (asked first), reminds an asesor by email (the server picks
// the address); a plain asesor has no Equipo and no Uso.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

const st = vi.hoisted(() => ({ on: true as boolean | 'loading', access: { inmId: 'sol01', admin: true } as unknown, asesor: true }))
const plan = vi.hoisted(() => ({ value: 'negocio' as 'negocio' | 'paused' }))
const svc = vi.hoisted(() => ({ readTeam: vi.fn(), readTeamUsage: vi.fn(), switchMember: vi.fn(), pauseAll: vi.fn(), remindMember: vi.fn() }))

vi.mock('@/lib/capabilitySwitches', () => ({ useCapabilitySwitchState: (n: string) => (n === 'asistente' ? st.on : false) }))
vi.mock('@/app/components/shell/pageMetaContext', () => ({ useSetPageMeta: () => {} }))
vi.mock('@/hooks/useMediaQuery', () => ({ useIsDesktop: () => true, useMediaQuery: () => true }))
vi.mock('@/stores/authStore', () => ({
  useAuthStore: (sel: (s: unknown) => unknown) => sel({ firebaseUser: { uid: 'carla' }, user: { isVerifiedRealtor: st.asesor } }),
}))
vi.mock('@/app/features/inmobiliaria/services/membershipService', async (orig) => ({
  ...(await orig<typeof import('@/app/features/inmobiliaria/services/membershipService')>()),
  readTeam: vi.fn(async () => ({ ok: true, team: { name: 'Sol del Norte', places: { plan: plan.value, seats: 5, used: 5, held: 0, free: 0 }, members: [] } })),
}))
vi.mock('../teamAccess', () => ({ useTeamAccess: () => st.access, readTeamAccess: async () => st.access, forgetTeamAccess: () => {} }))
vi.mock('../teamService', async (orig) => ({
  ...(await orig<typeof import('../teamService')>()),
  readTeam: (...a: unknown[]) => svc.readTeam(...a),
  readTeamUsage: (...a: unknown[]) => svc.readTeamUsage(...a),
  switchMember: (...a: unknown[]) => svc.switchMember(...a),
  pauseAll: (...a: unknown[]) => svc.pauseAll(...a),
  remindMember: (...a: unknown[]) => svc.remindMember(...a),
}))

import EquipoPage from '../EquipoPage'
import AsesorPage from '../AsesorPage'
import UsoPage from '../UsoPage'
import { parseTeam, parseUsage, type Team } from '../teamService'
import AsistenteTabs from '@/app/features/asistenteMine/components/AsistenteTabs'

const wk = (c: number, v: number, w: number) => ({ conversations: c, visits: v, visitsByAsistente: Math.max(0, v - 1), waiting: w, handedOff: 2, visitsChanged: 0 })
const m = (uid: string, name: string, over: Record<string, unknown> = {}) => ({
  uid, name, photoKey: null, you: false, state: 'on', enabled: true, canSwitch: true,
  whatsapp: { state: 'connected', phone: '+51 900 *** 107' }, calendar: { state: 'connected' }, week: wk(12, 2, 0),
  hours: { mon: [{ from: '16:00', to: '19:00' }], tue: [], wed: [], thu: [], fri: [], sat: [{ from: '09:00', to: '13:00' }], sun: [] }, remind: null, ...over,
})
function team(over: Record<string, unknown> = {}, members?: unknown[]): Team {
  return parseTeam({
    status: 'ok', inmobiliaria: { name: 'Sol del Norte' }, week: { from: '2026-12-14', to: '2026-12-20' }, paused: false,
    totals: { members: 5, withAsistente: 4, conversations: 46, visits: 16, visitsByAsistente: 12, waiting: 4 },
    members: members ?? [
      m('andrea', 'Andrea Ruiz', { state: 'not_set_up', enabled: false, canSwitch: false, week: null, whatsapp: { state: 'not_connected', phone: null }, calendar: { state: 'not_connected' }, remind: { kind: 'setup', sentToday: false } }),
      m('carla', 'Carla Zapata', { you: true, week: wk(7, 8, 2) }),
      m('diego', 'Diego Paz'),
      m('jorge', 'Jorge Morales', { week: wk(9, 2, 1) }),
      m('lucia', 'Lucía Paz', { week: wk(18, 4, 1) }),
    ],
    truncated: false,
    ...over,
  })!
}
const ok = <T,>(value: T) => ({ ok: true, value })

function mount(path = '/app/asistente/equipo') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/app/asistente/equipo" element={<EquipoPage />} />
        <Route path="/app/asistente/equipo/:uid" element={<AsesorPage />} />
        <Route path="/app/asistente/uso" element={<UsoPage />} />
        <Route path="/app/asistente" element={<p>MI ASISTENTE</p>} />
      </Routes>
    </MemoryRouter>,
  )
}
const row = (name: string) => screen.getByRole('row', { name: new RegExp(`^${name}`) })

beforeEach(() => {
  st.on = true
  st.access = { inmId: 'sol01', admin: true }
  st.asesor = true
  for (const f of Object.values(svc)) f.mockReset()
  svc.readTeam.mockResolvedValue(ok(team()))
})

describe('who sees it', () => {
  it('a plain asesor: no Equipo, no Uso; the pages send him to Mi asistente', async () => {
    st.access = { inmId: 'sol01', admin: false }
    render(<MemoryRouter><AsistenteTabs /></MemoryRouter>)
    expect(screen.queryByRole('link', { name: 'Equipo' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Uso' })).toBeNull()
    expect(screen.getByRole('link', { name: 'Mi asistente' })).toBeTruthy()
    mount()
    expect(await screen.findByText('MI ASISTENTE')).toBeTruthy()
    expect(svc.readTeam).not.toHaveBeenCalled()
  })
  it('someone in no company, or the switch off: the same', async () => {
    st.access = null
    mount('/app/asistente/uso')
    expect(await screen.findByText('MI ASISTENTE')).toBeTruthy()
    st.access = { inmId: 'sol01', admin: true }
    st.on = false
    mount()
    expect((await screen.findAllByText('MI ASISTENTE')).length).toBeGreaterThan(0)
  })
  it('an admin: Equipo first, then Uso and (IA-12) Canales last', () => {
    render(<MemoryRouter><AsistenteTabs /></MemoryRouter>)
    const names = screen.getAllByRole('link').map((a) => a.textContent)
    expect(names[0]).toBe('Equipo')
    expect(names.slice(-2)).toEqual(['Uso', 'Canales'])
  })
  it('the server says she is no longer an admin: she leaves the page', async () => {
    svc.readTeam.mockResolvedValue({ ok: false, code: 'forbidden', message: 'x' })
    mount()
    expect(await screen.findByText('MI ASISTENTE')).toBeTruthy()
  })
})

describe('the team this week (w-ai-home)', () => {
  it('the numbers, one row each, and the privacy line', async () => {
    mount()
    await screen.findByText('4 de 5 asesores con asistente')
    expect(screen.getByText('Sol del Norte · esta semana, 14 – 20 dic')).toBeTruthy()
    expect(screen.getByText('46')).toBeTruthy()
    expect(screen.getByText('12 las agendaron las asistentes')).toBeTruthy()
    expect(within(row('Carla Zapata')).getByText('(tú)')).toBeTruthy()
    expect(within(row('Andrea Ruiz')).getByText('Sin configurar')).toBeTruthy()
    expect(within(row('Andrea Ruiz')).getByRole('button', { name: /Recordarle/ })).toBeTruthy()
    expect(screen.getByText('Las conversaciones las ve solo cada asesor.')).toBeTruthy()
    expect(svc.readTeam).toHaveBeenCalledWith('sol01')
    // UI review r1: every row says it opens (the board's VER), no hover needed.
    expect(within(row('Diego Paz')).getByTestId('row-opens')).toBeTruthy()
  })
})

describe('ASI-19 · Asistente terminada (J52)', () => {
  const ended = (over: Record<string, unknown> = {}) => team({ planEnded: true, totals: { members: 5, withAsistente: 0, conversations: 0, visits: 0, visitsByAsistente: 0, waiting: 0 }, ...over }, [
    m('lucia', 'Lucía Paredes', { state: 'plan_ended', enabled: false, canSwitch: false, week: null }),
    m('carla', 'Carla Zapata', { you: true, state: 'plan_ended', enabled: false, canSwitch: false, week: null }),
    m('andrea', 'Andrea Seminario', { state: 'no_plan', enabled: false, canSwitch: false, week: null, whatsapp: { state: 'not_connected', phone: null }, calendar: { state: 'not_connected' } }),
  ])
  beforeEach(() => { plan.value = 'negocio'; svc.readTeam.mockResolvedValue(ok(ended())) })

  it('says she ended, that nothing is lost, and RENOVAR LA ASISTENTE goes to the review page', async () => {
    mount()
    const banner = await screen.findByRole('region', { name: 'La asistente terminó' })
    expect(within(banner).getByText('No pudimos cobrar la asistente en 14 días. Tus propiedades siguen publicadas y los mensajes llegan al WhatsApp de cada asesor.')).toBeTruthy()
    const link = within(banner).getByRole('link', { name: 'Renovar la asistente' })
    await waitFor(() => expect(link.getAttribute('href')).toBe('/negocio/asistente?renovar=1'))
  })

  it('nothing is lost: the three doors stay (conversations, visits, past reports) and the rows read «En pausa»', async () => {
    mount()
    await screen.findByRole('region', { name: 'La asistente terminó' })
    const keeps = within(screen.getByTestId('ended-keeps'))
    expect(keeps.getByRole('link', { name: /Conversaciones/ }).getAttribute('href')).toBe('/app/asistente/conversaciones')
    expect(keeps.getByRole('link', { name: /Visitas agendadas/ }).getAttribute('href')).toBe('/app/visitas')
    expect(keeps.getByRole('link', { name: /Reportes/ }).getAttribute('href')).toBe('/app/asistente/reportes')
    expect(screen.getByText('Cada asesor sigue viendo las suyas')).toBeTruthy()
    expect(within(row('Lucía Paredes')).getByText('En pausa')).toBeTruthy()
    expect(within(row('Andrea Seminario')).queryByText('En pausa')).toBeNull()
    // No control for a stopped asistente: no switch, no Pausar todas, no weekly numbers.
    expect(screen.queryByRole('button', { name: /Pausar todas/ })).toBeNull()
    expect(screen.queryByRole('switch')).toBeNull()
    expect(screen.queryByText(/esta semana/)).toBeNull()
  })

  it('with Negocio itself ended, RENOVAR goes to Renovar Negocio first (her asistente is added from Plan after)', async () => {
    plan.value = 'paused'
    mount()
    const link = await screen.findByRole('link', { name: 'Renovar la asistente' })
    await waitFor(() => expect(link.getAttribute('href')).toBe('/negocio/activar'))
  })

  it('a team whose asistente is on has none of this', async () => {
    svc.readTeam.mockResolvedValue(ok(team()))
    mount()
    await screen.findByText('4 de 5 asesores con asistente')
    expect(screen.queryByRole('region', { name: 'La asistente terminó' })).toBeNull()
  })

  it('the server word and the flag are read as the server says them', () => {
    expect(ended().planEnded).toBe(true)
    expect(team().planEnded).toBe(false)
    expect(ended().members[0]!.state).toBe('plan_ended')
  })
})

describe('Pausar todas (w-ai-pauseall → w-ai-paused)', () => {
  it('asks first, then pauses; the banner offers Reanudar todas', async () => {
    mount()
    fireEvent.click(await screen.findByRole('button', { name: /Pausar todas/ }))
    const dialog = screen.getByRole('alertdialog')
    expect(within(dialog).getByText('¿Pausar todas las asistentes?')).toBeTruthy()
    expect(within(dialog).getByText('4 asistentes activas')).toBeTruthy()
    svc.pauseAll.mockResolvedValue(ok('paused'))
    svc.readTeam.mockResolvedValue(ok(team({ paused: true }, team().members.map((x) => ({ ...x, state: x.canSwitch ? 'team_paused' : x.state, enabled: false })))))
    fireEvent.click(within(dialog).getByRole('button', { name: 'Pausar todas' }))
    await waitFor(() => expect(svc.pauseAll).toHaveBeenCalledWith('sol01', true))
    expect(await screen.findByText('Las asistentes están en pausa')).toBeTruthy()
    expect(screen.getByText('Todas las asistentes en pausa')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Pausar todas/ })).toBeNull()
    // While all are paused, no switch can be pressed: Reanudar todas is the one action.
    expect(screen.queryAllByRole('switch')).toHaveLength(0)
    svc.pauseAll.mockResolvedValue(ok('resumed'))
    svc.readTeam.mockResolvedValue(ok(team()))
    fireEvent.click(screen.getByRole('button', { name: /Reanudar todas/ }))
    await waitFor(() => expect(svc.pauseAll).toHaveBeenLastCalledWith('sol01', false))
    expect(await screen.findByText('Las asistentes vuelven a responder.')).toBeTruthy()
  })
  it('Cancelar changes nothing', async () => {
    mount()
    fireEvent.click(await screen.findByRole('button', { name: /Pausar todas/ }))
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Cancelar' }))
    expect(svc.pauseAll).not.toHaveBeenCalled()
  })
})

describe('Apagar una (w-ai-agentoff)', () => {
  it('asks with his name; Apagar turns it off and tells', async () => {
    mount()
    await screen.findByText('4 de 5 asesores con asistente')
    fireEvent.click(within(row('Diego Paz')).getByRole('switch'))
    const dialog = screen.getByRole('alertdialog')
    expect(within(dialog).getByText('¿Apagar la asistente de Diego?')).toBeTruthy()
    // UI review r1: the switch stays on until APAGAR.
    expect(within(row('Diego Paz')).getByRole('switch').getAttribute('aria-checked')).toBe('true')
    expect(within(dialog).getByText('12 conversaciones esta semana')).toBeTruthy()
    expect(within(dialog).getByText(/Le avisamos a Diego\./)).toBeTruthy()
    svc.switchMember.mockResolvedValue(ok('turned_off'))
    fireEvent.click(within(dialog).getByRole('button', { name: 'Apagar' }))
    await waitFor(() => expect(svc.switchMember).toHaveBeenCalledWith('sol01', 'diego', false))
    expect(await screen.findByText('Apagamos la asistente de Diego.')).toBeTruthy()
  })
  it('cancelled: the switch is back on, nothing sent', async () => {
    mount()
    await screen.findByText('4 de 5 asesores con asistente')
    fireEvent.click(within(row('Diego Paz')).getByRole('switch'))
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Cancelar' }))
    expect(within(row('Diego Paz')).getByRole('switch').getAttribute('aria-checked')).toBe('true')
    expect(svc.switchMember).not.toHaveBeenCalled()
  })
  it('turning one back on needs no question', async () => {
    svc.readTeam.mockResolvedValue(ok(team({}, [m('diego', 'Diego Paz', { state: 'off', enabled: false })])))
    svc.switchMember.mockResolvedValue(ok('turned_on'))
    mount()
    await screen.findByRole('row', { name: /^Diego Paz/ })
    fireEvent.click(within(row('Diego Paz')).getByRole('switch'))
    await waitFor(() => expect(svc.switchMember).toHaveBeenCalledWith('sol01', 'diego', true))
    expect(screen.queryByRole('alertdialog')).toBeNull()
  })
})

describe('Recordarle (w-ai-reminded)', () => {
  it('sends the email for that uid and says so; the row then says «Correo enviado hoy»', async () => {
    mount()
    await screen.findByText('4 de 5 asesores con asistente')
    svc.remindMember.mockResolvedValue(ok('queued'))
    svc.readTeam.mockResolvedValue(ok(team({}, team().members.map((x) => (x.uid === 'andrea' ? { ...x, remind: { kind: 'setup', sentToday: true } } : x)))))
    fireEvent.click(within(row('Andrea Ruiz')).getByRole('button', { name: /Recordarle/ }))
    await waitFor(() => expect(svc.remindMember).toHaveBeenCalledWith('sol01', 'andrea', 'setup'))
    expect(await screen.findByText('Le enviamos un correo a Andrea.')).toBeTruthy()
    expect(await within(row('Andrea Ruiz')).findByText('Correo enviado hoy')).toBeTruthy()
  })
  it('WhatsApp off: the banner offers Avisarle por correo', async () => {
    svc.readTeam.mockResolvedValue(ok(team({}, [m('jorge', 'Jorge Morales', { state: 'whatsapp_off', whatsapp: { state: 'disconnected', phone: '+51 900 *** 106' }, remind: { kind: 'disconnected', sentToday: false } })])))
    svc.remindMember.mockResolvedValue(ok('queued'))
    mount()
    expect(await screen.findByText('El WhatsApp de Jorge se desconectó')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Avisarle por correo/ }))
    await waitFor(() => expect(svc.remindMember).toHaveBeenCalledWith('sol01', 'jorge', 'disconnected'))
  })
})

describe('ASI-20: a disconnected asesor (w-ai-wa-off, w-ai-wa-off-sent)', () => {
  const off = (sentToday: boolean) => team({}, [
    m('carla', 'Carla Zapata', { you: true }),
    m('jorge', 'Jorge Morales', { state: 'whatsapp_off', whatsapp: { state: 'disconnected', phone: '+51 900 *** 106' }, remind: { kind: 'disconnected', sentToday } }),
  ])
  const dump = async (name: string) => {
    const dir = process.env.ASI20_DUMP
    if (!dir) return
    const fs = await import('node:fs')
    fs.writeFileSync(`${dir}/${name}.html`, document.body.innerHTML)
  }
  it('the red banner and the row: «Avisarle» in both; the header counts who is answering', async () => {
    svc.readTeam.mockResolvedValue(ok(off(false)))
    mount()
    expect(await screen.findByText('El WhatsApp de Jorge se desconectó')).toBeTruthy()
    expect(screen.getByText('Su asistente no responde hasta que Jorge lo vuelva a conectar desde su cuenta.')).toBeTruthy()
    expect(within(row('Jorge Morales')).getByRole('button', { name: /Avisarle/ })).toBeTruthy()
    expect(screen.getByText(/de 4 asistentes respondiendo/)).toBeTruthy()
    await dump('j48')
  })
  it('after the email: both the banner button and the row say «Correo enviado hoy», nothing left to press', async () => {
    svc.readTeam.mockResolvedValue(ok(off(false)))
    svc.remindMember.mockResolvedValue(ok('queued'))
    mount()
    await screen.findByText('El WhatsApp de Jorge se desconectó')
    svc.readTeam.mockResolvedValue(ok(off(true)))
    fireEvent.click(screen.getByRole('button', { name: /Avisarle por correo/ }))
    expect(await screen.findByText('Le enviamos un correo a Jorge.')).toBeTruthy()
    await waitFor(() => expect(screen.getAllByText('Correo enviado hoy')).toHaveLength(2))
    expect(screen.queryByRole('button', { name: /Avisarle/ })).toBeNull()
    await dump('j49')
  })
  it('a second press the same day is answered «duplicate» by the server: still one email told', async () => {
    svc.readTeam.mockResolvedValue(ok(off(false)))
    svc.remindMember.mockResolvedValue(ok('duplicate'))
    mount()
    await screen.findByText('El WhatsApp de Jorge se desconectó')
    fireEvent.click(screen.getByRole('button', { name: /Avisarle por correo/ }))
    expect(await screen.findByText('Le enviamos un correo a Jorge.')).toBeTruthy()
  })
})

describe('one asesor (w-ai-agent)', () => {
  it('his week, his connections masked, his hours; no buyer', async () => {
    mount('/app/asistente/equipo/jorge')
    expect(await screen.findByRole('heading', { name: 'Asistente de Jorge Morales' })).toBeTruthy()
    expect(screen.getByText('Esperan a Jorge')).toBeTruthy()
    expect(screen.getByText('Pasaron a Jorge')).toBeTruthy()
    expect(screen.getByText('+51 900 *** 107')).toBeTruthy()
    expect(screen.getByText('Sábado')).toBeTruthy()
    expect(screen.getByText('9:00 – 13:00')).toBeTruthy()
  })
  it('someone no longer on the team', async () => {
    mount('/app/asistente/equipo/nadie')
    expect(await screen.findByText('Esta persona ya no está en tu equipo.')).toBeTruthy()
  })
})

describe('Uso del mes (w-ai-usage)', () => {
  it('totals, one row each, the 7 days', async () => {
    svc.readTeamUsage.mockResolvedValue(ok(parseUsage({
      status: 'ok', month: { from: '2026-12-01', to: '2026-12-31' }, totals: { conversations: 118, visitsByAsistente: 21, handedOff: 9, messages: 900 },
      members: [
        { uid: 'jorge', name: 'Jorge Morales', hasAsistente: true, conversations: 25, visitsByAsistente: 3, handedOff: 2, messages: { count: 640, cap: 950 } },
        { uid: 'luis', name: 'Luis Sin', hasAsistente: false, conversations: null, visitsByAsistente: null, handedOff: null, messages: null },
      ],
      days: ['09', '10', '11', '12', '13', '14', '15'].map((d, i) => ({ date: `2026-12-${d}`, visits: [2, 3, 4, 3, 2, 4, 3][i] })),
    })))
    mount('/app/asistente/uso')
    expect(await screen.findByText('118')).toBeTruthy()
    expect(screen.getByText('Visitas que agendaron, últimos 7 días')).toBeTruthy()
    // UI review r1: each bar shows its day and its number, no hover needed.
    const chart = screen.getByRole('group', { name: 'Visitas que agendaron, últimos 7 días' })
    expect(within(chart).getByText('mié 9')).toBeTruthy()
    expect(within(chart).getAllByText('4')).toHaveLength(2)
    expect(screen.getByText('640')).toBeTruthy()
    expect(within(screen.getByRole('row', { name: /Luis Sin/ })).getAllByText('—')).toHaveLength(4)
  })
})
