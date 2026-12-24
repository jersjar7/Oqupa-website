// @vitest-environment jsdom
// IA-22 — Cambiar permisos (w-ia-edit) and Cambiar las propiedades (w-ia-edit-res).
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'

const h = vi.hoisted(() => ({
  list: vi.fn(), grant: vi.fn(), update: vi.fn(), choices: vi.fn(),
  sw: { aiConnections: true as boolean | 'loading' },
  auth: { firebaseUser: { uid: 'me' } as unknown, isInitialized: true },
  ctx: { kind: 'member', inmId: 'i1', inmName: 'Sol del Norte', logoKey: null, role: 'admin' } as unknown,
}))
vi.mock('../aiConnectionsService', () => ({ listConnections: h.list, readGrant: h.grant, updateGrant: h.update }))
vi.mock('../propertyChoices', () => ({ loadChoices: h.choices }))
vi.mock('@/lib/capabilitySwitches', () => ({ useCapabilitySwitchState: () => h.sw.aiConnections, useCapabilitySwitch: () => h.sw.aiConnections === true }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: (sel?: (s: unknown) => unknown) => (sel ? sel(h.auth) : h.auth) }))
vi.mock('@/app/features/account/accountContext', () => ({ useAccountContext: () => ({ on: true, ctx: h.ctx, settled: true, ready: true }) }))
vi.mock('@/app/features/ajustes/AjustesShell', () => ({ default: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }))
vi.mock('@/pages/NotFoundPage', () => ({ default: () => <div>PÁGINA NO ENCONTRADA</div> }))

import EditPermissionsPage from '../EditPermissionsPage'
import EditPropertiesPage from '../EditPropertiesPage'

const row = (over: Record<string, unknown> = {}) => ({
  connectionId: 'c1', provider: 'claude', providerName: 'Claude', status: 'active', label: 'Activa', line: '', statusReason: null, statusUrl: null,
  account: 'company', inmId: 'i1', pausedBy: null, createdAtMs: 1, lastUsedAtMs: null, expiresAtMs: null, statusAtMs: null, finishByMs: null, ...over,
})
const NONE = { explorar: 'none', publicaciones: 'none', analitica: 'none', contactos: 'none', negocio: 'none' }
const read = (groups: Record<string, string>, over: Record<string, unknown> = {}) => ({
  grant: { groups: { ...NONE, ...groups }, resources: { scope: 'all', listingIds: [], groupIds: [] } },
  effective: groups, policy: null, needsReconsent: false, grantVersion: 3, ...over,
})

function Where() { const l = useLocation(); return <div data-testid="where">{l.pathname}|{JSON.stringify(l.state)}</div> }
const at = (path: string) => render(
  <MemoryRouter initialEntries={[path]}>
    <Routes>
      <Route path="/ajustes/conexiones-ia/:id/permisos" element={<EditPermissionsPage />} />
      <Route path="/ajustes/conexiones-ia/:id/propiedades" element={<EditPropertiesPage />} />
      <Route path="/ajustes/conexiones-ia/:id" element={<Where />} />
      <Route path="/ajustes/conexiones-ia" element={<div>LISTA</div>} />
    </Routes>
  </MemoryRouter>,
)

beforeEach(() => {
  h.list.mockReset().mockResolvedValue({ ok: true, value: [row()] })
  h.grant.mockReset().mockResolvedValue({ ok: true, value: read({ explorar: 'ver', publicaciones: 'preparar', analitica: 'ver' }) })
  h.update.mockReset().mockResolvedValue({ ok: true, value: { changed: true, needsReconsent: false, grantVersion: 4 } })
  h.choices.mockReset().mockResolvedValue({
    listings: [{ id: 'a', title: 'Casa · Castilla', price: 'S/ 350,000', photoKey: null }, { id: 'b', title: 'Departamento · Piura', price: null, photoKey: null }],
    groups: [{ id: 'g1', name: 'Casas en venta' }],
  })
  h.sw = { aiConnections: true }
  h.auth = { firebaseUser: { uid: 'me' }, isInitialized: true }
  h.ctx = { kind: 'member', inmId: 'i1', inmName: 'Sol del Norte', logoKey: null, role: 'admin' }
})
afterEach(cleanup)

const mode = (group: string, m: string) => screen.getByRole('button', { name: new RegExp(`^${group}: ${m}`) })

describe('Cambiar permisos', () => {
  it('the consent page\'s own table, with what she gave lit, the legend, «Solo tú» and the footer line', async () => {
    at('/ajustes/conexiones-ia/c1/permisos')
    expect(await screen.findByRole('heading', { name: 'Permisos de Claude' })).toBeTruthy()
    expect(screen.getByText('Lo que quites se aplica al instante.')).toBeTruthy()
    expect(mode('Publicaciones', 'Preparar').getAttribute('aria-pressed')).toBe('true')
    expect(mode('Publicaciones', 'Ejecutar').getAttribute('aria-pressed')).toBe('false')
    expect(screen.getAllByRole('group').map((g) => g.getAttribute('aria-label'))).toContain('Perfil y negocio')
    expect(screen.getByText('Tu IA lo deja listo y tú lo apruebas en Aprobaciones.')).toBeTruthy()
    expect(screen.getByText('Solo tú puedes hacerlo')).toBeTruthy()
    expect(screen.getByText('Agregar permisos pide tu aceptación otra vez.')).toBeTruthy()
  })

  it('narrowing saves the new grant against the version she saw and returns to the connection with the plain notice', async () => {
    at('/ajustes/conexiones-ia/c1/permisos')
    await screen.findByRole('heading', { name: 'Permisos de Claude' })
    fireEvent.click(mode('Publicaciones', 'Preparar')) // tapping the chosen one steps down to Ver
    fireEvent.click(mode('Analítica e informes', 'Ver')) // and off
    fireEvent.click(screen.getByRole('button', { name: 'GUARDAR' }))
    await waitFor(() => expect(h.update).toHaveBeenCalledTimes(1))
    expect(h.update).toHaveBeenCalledWith('me', 'c1', { groups: { explorar: 'ver', publicaciones: 'ver' }, resources: { scope: 'all', listingIds: [], groupIds: [] } }, 3)
    expect((await screen.findByTestId('where')).textContent).toBe('/ajustes/conexiones-ia/c1|{"notice":"permissions"}')
  })

  it('adding one is a wider grant: the notice says the AI must be accepted again', async () => {
    at('/ajustes/conexiones-ia/c1/permisos')
    await screen.findByRole('heading', { name: 'Permisos de Claude' })
    fireEvent.click(mode('Publicaciones', 'Ejecutar'))
    fireEvent.click(screen.getByRole('button', { name: 'GUARDAR' }))
    expect((await screen.findByTestId('where')).textContent).toContain('permissions-ask')
  })

  it('what the administradora removed cannot be switched on, and says why', async () => {
    h.grant.mockResolvedValue({ ok: true, value: read({ explorar: 'ver' }, { policy: { maxMode: 'preparar', groups: ['explorar', 'publicaciones', 'analitica'] } }) })
    at('/ajustes/conexiones-ia/c1/permisos')
    await screen.findByRole('heading', { name: 'Permisos de Claude' })
    const blocked = screen.getByRole('button', { name: /Mensajes y visitas: Ver \(tu inmobiliaria no lo permite\)/ })
    expect(blocked.getAttribute('aria-disabled')).toBe('true')
    fireEvent.click(blocked)
    expect(blocked.getAttribute('aria-pressed')).toBe('false')
    expect(screen.getByRole('button', { name: /Publicaciones: Ejecutar \(tu inmobiliaria no lo permite\)/ })).toBeTruthy()
    expect(screen.getAllByText('Ejecutar: tu inmobiliaria no lo permite').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Tu inmobiliaria no lo permite').length).toBeGreaterThan(0)
  })

  it('a mode the policy removed is not drawn as on even if she once chose it, and its ADR-111 line goes with it', async () => {
    h.grant.mockResolvedValue({ ok: true, value: read({ contactos: 'preparar' }, { policy: { maxMode: 'ver', groups: null } }) })
    at('/ajustes/conexiones-ia/c1/permisos')
    await screen.findByRole('heading', { name: 'Permisos de Claude' })
    expect(screen.getByRole('button', { name: /Mensajes y visitas: Preparar \(tu inmobiliaria no lo permite\)/ }).getAttribute('aria-pressed')).toBe('false')
    expect(screen.queryByText(/Puede leer la última línea/)).toBeNull()
  })

  it('a personal connection has no «Perfil y negocio»', async () => {
    h.list.mockResolvedValue({ ok: true, value: [row({ account: 'personal', inmId: null })] })
    at('/ajustes/conexiones-ia/c1/permisos')
    await screen.findByRole('heading', { name: 'Permisos de Claude' })
    expect(screen.getAllByRole('group').map((g) => g.getAttribute('aria-label'))).not.toContain('Perfil y negocio')
  })

  it('with Mensajes y visitas at Preparar the one ADR-111 line shows: it reads the last line to draft, never sends', async () => {
    h.grant.mockResolvedValue({ ok: true, value: read({ contactos: 'preparar' }) })
    at('/ajustes/conexiones-ia/c1/permisos')
    expect(await screen.findByText('Puede leer la última línea de un chat que espera por ti para redactar la respuesta. Nunca la envía.')).toBeTruthy()
    fireEvent.click(mode('Mensajes y visitas', 'Preparar'))
    expect(screen.queryByText(/Puede leer la última línea/)).toBeNull()
  })

  it('a refusal stays on the page in her words; a version that moved says so; nothing leaves', async () => {
    h.update.mockResolvedValueOnce({ ok: false, code: 'stale', message: 'x' })
    at('/ajustes/conexiones-ia/c1/permisos')
    await screen.findByRole('heading', { name: 'Permisos de Claude' })
    fireEvent.click(screen.getByRole('button', { name: 'GUARDAR' }))
    expect(await screen.findByText('Esta conexión cambió mientras la mirabas. Vuelve a abrirla.')).toBeTruthy()
    h.update.mockResolvedValueOnce({ ok: false, code: 'error', message: 'No pudimos completar esto. Vuelve a intentarlo.' })
    fireEvent.click(screen.getByRole('button', { name: 'GUARDAR' }))
    expect(await screen.findByText('No pudimos completar esto. Vuelve a intentarlo.')).toBeTruthy()
    expect(screen.queryByTestId('where')).toBeNull()
  })

  it('a connection that cannot change (revoked, role changed, expired) goes back to its page; switch off: Página no encontrada', async () => {
    h.list.mockResolvedValue({ ok: true, value: [row({ status: 'role_changed' })] })
    at('/ajustes/conexiones-ia/c1/permisos')
    expect((await screen.findByTestId('where')).textContent).toContain('/ajustes/conexiones-ia/c1')
    cleanup()
    h.sw.aiConnections = false
    at('/ajustes/conexiones-ia/c1/permisos')
    expect(screen.getByText('PÁGINA NO ENCONTRADA')).toBeTruthy()
  })
})

describe('Cambiar las propiedades', () => {
  const props = async () => { await screen.findByRole('heading', { name: '¿Sobre qué propiedades?' }); await screen.findByRole('radiogroup') }

  it('opens on what she chose before; an administrator sees «Toda la inmobiliaria · SOLO ADMINISTRADORES»', async () => {
    at('/ajustes/conexiones-ia/c1/propiedades')
    await props()
    expect(screen.getByText('Claude solo trabaja con lo que elijas, nunca con todo a la vez.')).toBeTruthy()
    const all = screen.getByRole('radio', { name: /Toda la inmobiliaria/ })
    expect(all.getAttribute('aria-checked')).toBe('true')
    expect(screen.getByText('SOLO ADMINISTRADORES')).toBeTruthy()
    expect(screen.getByRole('radio', { name: /Un grupo/ })).toBeTruthy()
    expect(screen.getByText('Ampliar las propiedades pide tu aceptación otra vez.')).toBeTruthy()
    expect(h.choices).toHaveBeenCalledWith({ uid: 'me', company: { inmId: 'i1', role: 'admin' } })
  })

  it('an asesor\'s «all» is her portfolio, never the whole inmobiliaria', async () => {
    h.ctx = { kind: 'member', inmId: 'i1', inmName: 'Sol del Norte', logoKey: null, role: 'asesor' }
    at('/ajustes/conexiones-ia/c1/propiedades')
    await props()
    expect(screen.getByRole('radio', { name: /Mi cartera asignada/ })).toBeTruthy()
    expect(screen.queryByText(/Toda la inmobiliaria/)).toBeNull()
    expect(screen.queryByText('SOLO ADMINISTRADORES')).toBeNull()
  })

  it('choosing some: nothing to save until one is ticked; then the grant keeps every permission and narrows the properties', async () => {
    h.grant.mockResolvedValue({ ok: true, value: read({ explorar: 'ver', publicaciones: 'preparar' }) })
    at('/ajustes/conexiones-ia/c1/propiedades')
    await props()
    fireEvent.click(screen.getByRole('radio', { name: /Las que yo elija/ }))
    expect((screen.getByRole('button', { name: 'GUARDAR' }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(screen.getByRole('checkbox', { name: /Casa · Castilla/ }))
    fireEvent.click(screen.getByRole('button', { name: 'GUARDAR' }))
    await waitFor(() => expect(h.update).toHaveBeenCalledTimes(1))
    expect(h.update).toHaveBeenCalledWith('me', 'c1', { groups: { explorar: 'ver', publicaciones: 'preparar' }, resources: { scope: 'listings', listingIds: ['a'], groupIds: [] } }, 3)
    // narrower than «all»: applies at once, no new acceptance
    expect((await screen.findByTestId('where')).textContent).toContain('"notice":"properties"')
  })

  it('reaching more than before says the AI must be accepted again', async () => {
    h.grant.mockResolvedValue({ ok: true, value: read({ publicaciones: 'ver' }, { grant: { groups: { ...NONE, publicaciones: 'ver' }, resources: { scope: 'listings', listingIds: ['a'], groupIds: [] } } }) })
    at('/ajustes/conexiones-ia/c1/propiedades')
    await props()
    expect(screen.getByRole('radio', { name: /Las que yo elija/ }).getAttribute('aria-checked')).toBe('true')
    fireEvent.click(screen.getByRole('checkbox', { name: /Departamento · Piura/ }))
    fireEvent.click(screen.getByRole('button', { name: 'GUARDAR' }))
    expect((await screen.findByTestId('where')).textContent).toContain('properties-ask')
  })

  it('an id she can no longer see (sold, removed) is never sent', async () => {
    h.grant.mockResolvedValue({ ok: true, value: read({ publicaciones: 'ver' }, { grant: { groups: { ...NONE, publicaciones: 'ver' }, resources: { scope: 'listings', listingIds: ['a', 'gone'], groupIds: [] } } }) })
    at('/ajustes/conexiones-ia/c1/propiedades')
    await props()
    fireEvent.click(screen.getByRole('button', { name: 'GUARDAR' }))
    await waitFor(() => expect(h.update).toHaveBeenCalledTimes(1))
    expect(h.update.mock.calls[0]![2].resources).toEqual({ scope: 'listings', listingIds: ['a'], groupIds: [] })
  })

  it('a failed read of her properties says so and saves nothing', async () => {
    h.choices.mockResolvedValue(null)
    at('/ajustes/conexiones-ia/c1/propiedades')
    expect(await screen.findByText('No pudimos cargar tus propiedades.')).toBeTruthy()
    expect((screen.getByRole('button', { name: 'GUARDAR' }) as HTMLButtonElement).disabled).toBe(true)
  })
})
