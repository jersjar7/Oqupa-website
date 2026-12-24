// @vitest-environment jsdom
// IA-24 — Equipo → Conexiones de IA, one connection, the disconnect window and Política de la inmobiliaria.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, within, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

const h = vi.hoisted(() => ({
  read: vi.fn(), change: vi.fn(), save: vi.fn(), mine: vi.fn(), team: vi.fn(),
  sw: { aiConnections: true as boolean | 'loading' },
  join: true as boolean | 'loading',
  auth: { firebaseUser: { uid: 'carla' } as unknown, isInitialized: true },
}))
vi.mock('../aiTeamService', () => ({ readTeamConnections: h.read, changeTeamConnection: h.change, saveAiPolicy: h.save }))
vi.mock('@/app/features/inmobiliaria/services/membershipService', () => ({ readMine: h.mine, readTeam: h.team, FAILED: 'x', call: vi.fn(), newIdempotencyKey: () => 'k' }))
vi.mock('@/app/features/inmobiliaria/inmobiliariaSwitches', () => ({ useMembershipJoinState: () => h.join }))
vi.mock('@/lib/capabilitySwitches', () => ({
  useCapabilitySwitchState: (n: string) => h.sw[n as 'aiConnections'],
  useCapabilitySwitch: (n: string) => h.sw[n as 'aiConnections'] === true,
}))
vi.mock('@/stores/authStore', () => ({ useAuthStore: (sel?: (s: unknown) => unknown) => (sel ? sel(h.auth) : h.auth) }))
vi.mock('@/app/components/shell/pageMetaContext', () => ({ useSetPageMeta: () => undefined }))
vi.mock('@/pages/NotFoundPage', () => ({ default: () => <div>PÁGINA NO ENCONTRADA</div> }))

import AiTeamPage from '../AiTeamPage'
import AiTeamDetailPage from '../AiTeamDetailPage'
import AiPolicyPage from '../AiPolicyPage'

const conn = (over: Record<string, unknown> = {}) => ({
  connectionId: 'c1', uid: 'u1', memberName: 'Jorge Morales', provider: 'chatgpt', providerName: 'ChatGPT', providerLogo: null, status: 'active', label: 'Activa',
  scope: 'all', groups: { publicaciones: 'preparar', analitica: 'ver' }, pausedBy: null, createdAtMs: 1, lastUsedAtMs: Date.now() - 3600_000, statusAtMs: Date.now() - 60_000, ...over,
})
const teamAnswer = (connections: unknown[], policy: unknown = { maxMode: 'preparar', groups: null }) => ({
  ok: true, value: { rows: connections.map((c) => ({ ...(c as object), label: (c as { label: string }).label })), policy, inmName: 'Sol del Norte' },
})
const members = [
  { uid: 'u1', role: 'asesor' }, { uid: 'u2', role: 'asesor' }, { uid: 'carla', role: 'admin' },
]

const at = (path: string) => render(
  <MemoryRouter initialEntries={[path]}>
    <Routes>
      <Route path="/app/inmobiliaria/equipo/ia" element={<AiTeamPage />} />
      <Route path="/app/inmobiliaria/equipo/ia/politica" element={<AiPolicyPage />} />
      <Route path="/app/inmobiliaria/equipo/ia/:id" element={<AiTeamDetailPage />} />
      <Route path="/app/login" element={<div>ENTRAR</div>} />
      <Route path="/app/profile" element={<div>PERFIL</div>} />
    </Routes>
  </MemoryRouter>,
)

// The read comes back through the real parser, so tests feed the server's own shape.
import { parseTeam } from '../aiTeamModel'
const server = (connections: unknown[], policy: unknown = { maxMode: 'preparar', groups: null }) => ({
  ok: true, value: parseTeam({ connections, policy, inmobiliaria: { name: 'Sol del Norte' } }),
})

beforeEach(() => {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true }
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false }
  for (const f of [h.read, h.change, h.save, h.mine, h.team]) f.mockReset()
  h.mine.mockResolvedValue({ ok: true, mine: { member: { admin: true, inmId: 'inm1' } } })
  h.team.mockResolvedValue({ ok: true, team: { members } })
  h.read.mockResolvedValue(server([]))
  h.change.mockResolvedValue({ ok: true, value: { changed: true } })
  h.save.mockResolvedValue({ ok: true, value: { changed: true } })
  h.sw = { aiConnections: true }; h.join = true
  h.auth = { firebaseUser: { uid: 'carla' }, isInitialized: true }
})
afterEach(cleanup)
void teamAnswer

describe('who gets in', () => {
  it('switch off: Página no encontrada and nothing is read', () => {
    h.sw.aiConnections = false
    at('/app/inmobiliaria/equipo/ia')
    expect(screen.getByText('PÁGINA NO ENCONTRADA')).toBeTruthy()
    expect(h.read).not.toHaveBeenCalled()
  })
  it('signed out goes to sign-in; an asesor goes back to her profile and the server is never asked', async () => {
    h.auth = { firebaseUser: null, isInitialized: true }
    at('/app/inmobiliaria/equipo/ia')
    expect(screen.getByText('ENTRAR')).toBeTruthy()
    cleanup()
    h.auth = { firebaseUser: { uid: 'jorge' }, isInitialized: true }
    h.mine.mockResolvedValue({ ok: true, mine: { member: { admin: false, inmId: 'inm1' } } })
    at('/app/inmobiliaria/equipo/ia')
    expect(await screen.findByText('PERFIL')).toBeTruthy()
    expect(h.read).not.toHaveBeenCalled()
  })
})

describe('the list (w-ia-agency)', () => {
  it('shows each connection with who started it, the role, the properties, the state and the actions', async () => {
    h.read.mockResolvedValue(server([
      conn(),
      conn({ connectionId: 'c2', uid: 'u2', memberName: 'Diego Ramírez', status: 'paused', label: 'En pausa', pausedBy: 'admin', groups: {} }),
      conn({ connectionId: 'c3', uid: 'u3', memberName: 'Andrea Seminario', status: 'revoked', label: 'Revocada', statusAtMs: Date.UTC(2026, 11, 8, 15) }),
    ]))
    const { container } = at('/app/inmobiliaria/equipo/ia')
    expect(await screen.findByText('Jorge Morales')).toBeTruthy()
    expect(screen.getByText('Ves las conexiones que usan las propiedades de la inmobiliaria. Las cuentas personales de cada asesor no aparecen aquí.')).toBeTruthy()
    expect(screen.getByText('Publicaciones: ver y preparar')).toBeTruthy()
    expect(screen.getByText('Pausada por una administradora')).toBeTruthy()
    expect(screen.getByText('Ya no está en el equipo')).toBeTruthy()
    expect(screen.getByText('Andrea Seminario salió del equipo el 8 de dic. Su conexión con Sol del Norte terminó al instante.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Reanudar' })).toBeTruthy()
    expect(screen.getAllByRole('button', { name: 'Desconectar' })).toHaveLength(2)
    expect(screen.getByRole('link', { name: 'POLÍTICA DE LA INMOBILIARIA' }).getAttribute('href')).toBe('/app/inmobiliaria/equipo/ia/politica')
    expect(screen.getByText('Toca una fila para ver qué hace esa conexión con las propiedades de la inmobiliaria.')).toBeTruthy()
    expect(container.querySelector('img')).toBeNull()
  })
  it('Pausar sends the command on that connection and the page re-reads', async () => {
    h.read.mockResolvedValue(server([conn()]))
    at('/app/inmobiliaria/equipo/ia')
    fireEvent.click(await screen.findByRole('button', { name: 'Pausar' }))
    await waitFor(() => expect(h.change).toHaveBeenCalledWith('inm1', 'c1', 'teamPause'))
    await waitFor(() => expect(h.read).toHaveBeenCalledTimes(2))
  })
  it('Desconectar asks first, names the person and the AI, and sends nothing until DESCONECTAR', async () => {
    h.read.mockResolvedValue(server([conn()]))
    at('/app/inmobiliaria/equipo/ia')
    fireEvent.click(await screen.findByRole('button', { name: 'Desconectar' }))
    const dlg = await screen.findByRole('alertdialog')
    expect(within(dlg).getByText('¿Desconectar la IA de Jorge?')).toBeTruthy()
    expect(within(dlg).getByText('ChatGPT deja de tener acceso a las propiedades de Sol del Norte al instante. Jorge recibe un aviso y puede conectarlo otra vez.')).toBeTruthy()
    expect(h.change).not.toHaveBeenCalled()
    fireEvent.click(within(dlg).getByRole('button', { name: 'DESCONECTAR' }))
    await waitFor(() => expect(h.change).toHaveBeenCalledWith('inm1', 'c1', 'teamRevoke'))
  })
  it('a refusal stays in the window and the row does not change', async () => {
    h.read.mockResolvedValue(server([conn()]))
    h.change.mockResolvedValue({ ok: false, code: 'not_found', message: 'No encontramos esa conexión.' })
    at('/app/inmobiliaria/equipo/ia')
    fireEvent.click(await screen.findByRole('button', { name: 'Desconectar' }))
    const dlg = await screen.findByRole('alertdialog')
    fireEvent.click(within(dlg).getByRole('button', { name: 'DESCONECTAR' }))
    expect(await within(dlg).findByText('No encontramos esa conexión.')).toBeTruthy()
    expect(h.read).toHaveBeenCalledTimes(1)
  })
  it('a connection paused by the person has no Reanudar', async () => {
    h.read.mockResolvedValue(server([conn({ status: 'paused', label: 'En pausa', pausedBy: 'person' })]))
    at('/app/inmobiliaria/equipo/ia')
    expect(await screen.findByText('Pausada por ella o él')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Reanudar' })).toBeNull()
  })
  it('a failed read says so and offers to try again', async () => {
    h.read.mockResolvedValue({ ok: false, code: 'error', message: 'x' })
    at('/app/inmobiliaria/equipo/ia')
    expect(await screen.findByText('No pudimos cargar las conexiones.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeTruthy()
  })
})

describe('one connection (w-ia-agency-detail)', () => {
  const paused = conn({ connectionId: 'c2', uid: 'u2', memberName: 'Diego Ramírez', status: 'paused', label: 'En pausa', pausedBy: 'admin', groups: { publicaciones: 'preparar', analitica: 'ver', contactos: 'preparar' } })
  it('names the AI, who started it and the properties; REANUDAR and DESCONECTAR; what it may do; her personal account never shown', async () => {
    h.read.mockResolvedValue(server([conn(), paused]))
    at('/app/inmobiliaria/equipo/ia/c2')
    expect(await screen.findByText('ChatGPT')).toBeTruthy()
    expect(screen.getByText('La inició Diego Ramírez · Asesor · Toda la inmobiliaria')).toBeTruthy()
    expect(screen.getByText('Lo que puede hacer en la inmobiliaria')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'REANUDAR' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'DESCONECTAR' })).toBeTruthy()
    expect(screen.getByText('Lo que estaba en cola quedó bloqueado. Lo ya hecho no cambia.')).toBeTruthy()
    expect(screen.getByText('Ves lo que hace con las propiedades de Sol del Norte. Su cuenta personal no aparece.')).toBeTruthy()
  })
  it('REANUDAR sends teamResume on that connection', async () => {
    h.read.mockResolvedValue(server([paused]))
    at('/app/inmobiliaria/equipo/ia/c2')
    fireEvent.click(await screen.findByRole('button', { name: 'REANUDAR' }))
    await waitFor(() => expect(h.change).toHaveBeenCalledWith('inm1', 'c2', 'teamResume'))
  })
  it('a connection that is not in this inmobiliaria\'s answer is «No encontramos esa conexión»', async () => {
    h.read.mockResolvedValue(server([conn()]))
    at('/app/inmobiliaria/equipo/ia/zzz')
    expect(await screen.findByText('No encontramos esa conexión.')).toBeTruthy()
  })
  it('an ended connection has no page', async () => {
    h.read.mockResolvedValue(server([conn({ status: 'revoked', label: 'Revocada' })]))
    at('/app/inmobiliaria/equipo/ia/c1')
    expect(await screen.findByText('No encontramos esa conexión.')).toBeTruthy()
  })
})

describe('Política (w-ia-policy)', () => {
  it('starts from what the server keeps: the ceiling lit in every kept group', async () => {
    h.read.mockResolvedValue(server([], { maxMode: 'preparar', groups: ['publicaciones', 'analitica'] }))
    at('/app/inmobiliaria/equipo/ia/politica')
    expect(await screen.findByText('Política de la inmobiliaria')).toBeTruthy()
    expect(screen.getByText('Lo máximo que la IA de cada persona del equipo puede hacer con las propiedades de Sol del Norte.')).toBeTruthy()
    expect(screen.getByRole('img', { name: 'Publicaciones: PREPARAR: permitido' })).toBeTruthy()
    expect(screen.getByRole('img', { name: 'Publicaciones: EJECUTAR: no permitido' })).toBeTruthy()
    expect(screen.getByRole('img', { name: 'Explorar y guardar: VER: no permitido' })).toBeTruthy()
    expect(screen.getByText('Si bajas un máximo, los permisos que ya no caben dejan de valer al instante. Si subes un máximo, las conexiones recuperan lo que ya habían dado.')).toBeTruthy()
    expect(screen.getByText('Al cambiar de rol o salir, se quita el acceso de su IA')).toBeTruthy()
  })
  it('lowering the ceiling and keeping fewer groups saves exactly that; the unchanged page sends the same thing', async () => {
    h.read.mockResolvedValue(server([], { maxMode: 'preparar', groups: null }))
    at('/app/inmobiliaria/equipo/ia/politica')
    fireEvent.click(await screen.findByRole('button', { name: 'Máximo: VER' }))
    fireEvent.click(screen.getByRole('checkbox', { name: 'Permitir Mensajes y visitas' }))
    expect(screen.getByRole('img', { name: 'Publicaciones: PREPARAR: no permitido' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'GUARDAR POLÍTICA' }))
    await waitFor(() => expect(h.save).toHaveBeenCalledWith('inm1', { maxMode: 'ver', groups: ['explorar', 'publicaciones', 'analitica', 'negocio'] }))
  })
  it('if someone else changed the policy while she edited, nothing is saved and she is told', async () => {
    h.read.mockResolvedValueOnce(server([], { maxMode: 'preparar', groups: null }))
    at('/app/inmobiliaria/equipo/ia/politica')
    await screen.findByText('Política de la inmobiliaria')
    h.read.mockResolvedValue(server([], { maxMode: 'ver', groups: null }))
    fireEvent.click(screen.getByRole('button', { name: 'GUARDAR POLÍTICA' }))
    expect(await screen.findByText('La política cambió mientras la editabas. Revisa cómo quedó y vuelve a guardar.')).toBeTruthy()
    expect(h.save).not.toHaveBeenCalled()
  })
  it('a refusal shows its line and stays on the page', async () => {
    h.read.mockResolvedValue(server([]))
    h.save.mockResolvedValue({ ok: false, code: 'forbidden', message: 'Solo una administradora puede hacerlo.' })
    at('/app/inmobiliaria/equipo/ia/politica')
    fireEvent.click(await screen.findByRole('button', { name: 'GUARDAR POLÍTICA' }))
    expect(await screen.findByText('Solo una administradora puede hacerlo.')).toBeTruthy()
  })
})
