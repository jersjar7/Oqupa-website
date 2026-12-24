// @vitest-environment jsdom
// IA-22 — one connection (w-ia-detail, w-ia-pause, w-ia-paused, w-ia-disconnect, w-ia-reauth, w-ia-role).
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, within, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'

const h = vi.hoisted(() => ({
  list: vi.fn(), grant: vi.fn(), change: vi.fn(),
  sw: { aiConnections: true as boolean | 'loading', activityList: false },
  auth: { firebaseUser: { uid: 'me' } as unknown, isInitialized: true },
  ctx: { kind: 'member', inmId: 'i1', inmName: 'Sol del Norte', logoKey: null, role: 'admin' } as unknown,
}))
vi.mock('../aiConnectionsService', () => ({ listConnections: h.list, readGrant: h.grant, changeConnection: h.change }))
vi.mock('@/lib/capabilitySwitches', () => ({
  useCapabilitySwitchState: (n: string) => h.sw[n as 'aiConnections'],
  useCapabilitySwitch: (n: string) => h.sw[n as 'aiConnections'] === true,
}))
vi.mock('@/stores/authStore', () => ({ useAuthStore: (sel?: (s: unknown) => unknown) => (sel ? sel(h.auth) : h.auth) }))
vi.mock('@/app/features/account/accountContext', () => ({ useAccountContext: () => ({ on: true, ctx: h.ctx, settled: true, ready: true }) }))
vi.mock('@/app/features/ajustes/AjustesShell', () => ({ default: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }))
vi.mock('@/app/features/activity/hooks/useMyActivity', () => ({ useMyActivity: () => ({ data: undefined }) }))
vi.mock('@/pages/NotFoundPage', () => ({ default: () => <div>PÁGINA NO ENCONTRADA</div> }))
vi.mock('@/app/features/aiConnect/mcpSpike', () => ({ mcpSpikeBaseUrl: () => 'https://mcp.test' }))

import ConnectionDetailPage from '../ConnectionDetailPage'

const row = (over: Record<string, unknown> = {}) => ({
  connectionId: 'c1', provider: 'claude', providerName: 'Claude', status: 'active', label: 'Activa', line: 'Funciona dentro de lo que se concedió.',
  statusReason: null, statusUrl: null, account: 'company', inmId: 'i1', pausedBy: null,
  createdAtMs: Date.UTC(2026, 11, 2, 15), lastUsedAtMs: null, expiresAtMs: Date.UTC(2027, 2, 2, 15), statusAtMs: Date.UTC(2026, 11, 3, 15), finishByMs: null, requestId: null, ...over,
})
const grant = (groups: Record<string, string>, scope = 'all') => ({
  grant: { groups, resources: { scope, listingIds: scope === 'listings' ? ['a', 'b'] : [], groupIds: [] } },
  effective: groups, policy: null, needsReconsent: false, grantVersion: 2,
})
const GROUPS = { explorar: 'ver', publicaciones: 'preparar', analitica: 'ver', contactos: 'none', negocio: 'none' }

const ConsentStub = () => <div>CONSENTIMIENTO {useLocation().search}</div>

const page = () => render(
  <MemoryRouter initialEntries={['/ajustes/conexiones-ia/c1']}>
    <Routes>
      <Route path="/ajustes/conexiones-ia" element={<div>LISTA</div>} />
      <Route path="/ajustes/conexiones-ia/:id" element={<ConnectionDetailPage />} />
      <Route path="/app/login" element={<div>ENTRAR</div>} />
      <Route path="/app/conectar-ia" element={<ConsentStub />} />
    </Routes>
  </MemoryRouter>,
)

const load = (r: Record<string, unknown>, g: Record<string, string> = GROUPS) => {
  h.list.mockResolvedValue({ ok: true, value: [r] })
  h.grant.mockResolvedValue({ ok: true, value: grant(g) as never })
}

beforeEach(() => {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true }
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false }
  h.list.mockReset(); h.grant.mockReset(); h.change.mockReset().mockResolvedValue({ ok: true, value: { changed: true } })
  h.sw = { aiConnections: true, activityList: false }
  h.auth = { firebaseUser: { uid: 'me' }, isInitialized: true }
  h.ctx = { kind: 'member', inmId: 'i1', inmName: 'Sol del Norte', logoKey: null, role: 'admin' }
  load(row())
  // the read-only grant is the one that came with the server's version
  h.grant.mockResolvedValue({ ok: true, value: { grant: { groups: GROUPS, resources: { scope: 'all', listingIds: [], groupIds: [] } }, effective: GROUPS, policy: null, needsReconsent: false, grantVersion: 2 } })
})
afterEach(cleanup)

describe('guards', () => {
  it('switch off: Página no encontrada; signed out: sign-in; unknown id: a plain line and the way back', async () => {
    h.sw.aiConnections = false
    page()
    expect(screen.getByText('PÁGINA NO ENCONTRADA')).toBeTruthy()
    cleanup()
    h.sw.aiConnections = true
    h.auth = { firebaseUser: null, isInitialized: true }
    page()
    expect(screen.getByText('ENTRAR')).toBeTruthy()
    cleanup()
    h.auth = { firebaseUser: { uid: 'me' }, isInitialized: true }
    h.list.mockResolvedValue({ ok: true, value: [] })
    page()
    expect(await screen.findByText('No encontramos esta conexión.')).toBeTruthy()
  })
})

describe('Activa (w-ia-detail)', () => {
  it('who, since when, the groups she gave and what it has no permission for; the properties; her limits', async () => {
    const { container } = page()
    expect(await screen.findByRole('heading', { name: 'Claude' })).toBeTruthy()
    expect(screen.getByText('Activa')).toBeTruthy()
    expect(screen.getByText(/Sol del Norte · Administrador · conectada el 2 de diciembre/)).toBeTruthy()
    const can = screen.getByRole('region', { name: 'Lo que puede hacer' })
    expect(await within(can).findByRole('group', { name: 'Publicaciones' })).toBeTruthy()
    expect(within(can).queryByRole('group', { name: 'Perfil y negocio' })).toBeNull()
    expect(within(can).getByText(/Perfil y negocio · Mensajes y visitas/)).toBeTruthy()
    expect(screen.getByText('Toda la inmobiliaria')).toBeTruthy()
    expect(screen.getByText('Vence el 2 de marzo.')).toBeTruthy()
    expect(screen.getByText('Tu IA nunca puede más que tú.')).toBeTruthy()
    expect(screen.getByText('Solo tú puedes hacerlo')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Cambiar permisos' }).getAttribute('href')).toBe('/ajustes/conexiones-ia/c1/permisos')
    expect(screen.getByRole('link', { name: 'Cambiar' }).getAttribute('href')).toBe('/ajustes/conexiones-ia/c1/propiedades')
    expect(container.querySelector('img')).toBeNull()
    expect(container.textContent).not.toMatch(/Oqupa Negocio|Tu plan/)
  })

  it('the switches on this page take no taps (changing is Cambiar permisos)', async () => {
    page()
    const can = await screen.findByRole('region', { name: 'Lo que puede hacer' })
    await within(can).findByRole('group', { name: 'Publicaciones' })
    expect(within(can).queryAllByRole('button')).toHaveLength(0)
  })
})

describe('Pausar (w-ia-pause)', () => {
  it('asks first, in plain words; Cancelar changes nothing', async () => {
    page()
    fireEvent.click(await screen.findByRole('button', { name: 'PAUSAR' }))
    const dlg = await screen.findByRole('alertdialog').catch(() => screen.findByRole('dialog'))
    expect(within(dlg).getByText('¿Pausar Claude?')).toBeTruthy()
    expect(within(dlg).getByText('Claude no podrá ver ni cambiar nada en Sol del Norte hasta que lo reanudes. Lo ya hecho no cambia.')).toBeTruthy()
    fireEvent.click(within(dlg).getByRole('button', { name: 'Cancelar' }))
    expect(h.change).not.toHaveBeenCalled()
  })

  it('PAUSAR sends the pause on this connection and the page shows it paused', async () => {
    page()
    fireEvent.click(await screen.findByRole('button', { name: 'PAUSAR' }))
    const dlg = (await screen.findAllByRole('button', { name: 'PAUSAR' })).pop()!.closest('[role="dialog"], [role="alertdialog"]') as HTMLElement
    h.list.mockResolvedValue({ ok: true, value: [row({ status: 'paused', label: 'En pausa', pausedBy: 'person' })] })
    fireEvent.click(within(dlg).getByRole('button', { name: 'PAUSAR' }))
    await waitFor(() => expect(h.change).toHaveBeenCalledWith('me', 'c1', 'pause'))
    expect(await screen.findByText('En pausa desde el 3 de diciembre')).toBeTruthy()
    expect(screen.getByText('No puede ver ni cambiar nada hasta que la reanudes. Lo ya hecho no cambia.')).toBeTruthy()
  })

  it('a refusal stays in the window as the server\'s own sentence; nothing is shown as changed', async () => {
    h.change.mockResolvedValue({ ok: false, code: 'invalid', message: 'No pudimos pausar la conexión. Vuelve a intentarlo.' })
    page()
    fireEvent.click(await screen.findByRole('button', { name: 'PAUSAR' }))
    const dlg = (await screen.findAllByRole('button', { name: 'PAUSAR' })).pop()!.closest('[role="dialog"], [role="alertdialog"]') as HTMLElement
    fireEvent.click(within(dlg).getByRole('button', { name: 'PAUSAR' }))
    expect(await within(dlg).findByText('No pudimos pausar la conexión. Vuelve a intentarlo.')).toBeTruthy()
    expect(screen.queryByText(/En pausa desde/)).toBeNull()
  })
})

describe('En pausa (w-ia-paused)', () => {
  it('REANUDAR is the main action and runs the resume; Desconectar stays; rows are dimmed', async () => {
    load(row({ status: 'paused', label: 'En pausa', pausedBy: 'person' }))
    page()
    expect(await screen.findByText('En pausa desde el 3 de diciembre')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'PAUSAR' })).toBeNull()
    expect(screen.getByRole('button', { name: 'DESCONECTAR' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'REANUDAR' }))
    await waitFor(() => expect(h.change).toHaveBeenCalledWith('me', 'c1', 'resume'))
  })

  it('a pause the administradora made cannot be lifted here, and the page says who', async () => {
    load(row({ status: 'paused', label: 'En pausa', pausedBy: 'admin' }))
    page()
    expect(await screen.findByText('La pausó la administradora de tu inmobiliaria. Solo ella puede reanudarla.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'REANUDAR' })).toBeNull()
  })
})

describe('Desconectar (w-ia-disconnect)', () => {
  it('is honest about the limit, then revokes and goes back to the list', async () => {
    page()
    fireEvent.click(await screen.findByRole('button', { name: 'DESCONECTAR' }))
    const dlg = (await screen.findAllByRole('button', { name: 'DESCONECTAR' })).pop()!.closest('[role="dialog"], [role="alertdialog"]') as HTMLElement
    expect(within(dlg).getByText('¿Desconectar Claude?')).toBeTruthy()
    expect(within(dlg).getByText(/Lo que ya recibió puede seguir en Claude\./)).toBeTruthy()
    expect(within(dlg).getByText('Para volver a usarlo, tendrás que conectarlo de nuevo.')).toBeTruthy()
    fireEvent.click(within(dlg).getByRole('button', { name: 'DESCONECTAR' }))
    await waitFor(() => expect(h.change).toHaveBeenCalledWith('me', 'c1', 'revoke'))
    expect(await screen.findByText('LISTA')).toBeTruthy()
  })
})

describe('the states that need her (w-ia-reauth, w-ia-role)', () => {
  it('Volver a autorizar: the yellow line, AUTORIZAR OTRA VEZ opens the steps, Desconectar stays, no Pausar', async () => {
    load(row({ status: 'reauth_needed', label: 'Volver a autorizar', account: 'personal', inmId: null }))
    page()
    expect(await screen.findByText('Claude necesita tu permiso otra vez')).toBeTruthy()
    expect(screen.getByText('Cambiamos lo que Oqupa le puede dar a una IA. Hasta que autorices, no puede hacer nada.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'PAUSAR' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'AUTORIZAR OTRA VEZ' }))
    expect(await screen.findByText('Se agrega desde tu IA, no desde Oqupa.')).toBeTruthy()
  })

  it('Cambió tu rol: names what she left, the old rows as «Lo que tenía», nothing to change and nothing to press (it already ended)', async () => {
    h.ctx = { kind: 'independent' }
    load(row({ status: 'role_changed', label: 'Cambió tu rol', statusReason: 'Saliste de Sol del Norte.' }))
    page()
    expect(await screen.findByText('Saliste de Sol del Norte.')).toBeTruthy()
    expect(screen.getByText('Claude ya no puede ver ni cambiar las propiedades de la inmobiliaria. Tu cuenta personal sigue igual.')).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Lo que tenía' })).toBeTruthy()
    expect(screen.getByText('Ninguna de la inmobiliaria')).toBeTruthy()
    expect(screen.getByText('Perdió el acceso al instante.')).toBeTruthy()
    expect(screen.queryByRole('link', { name: 'Cambiar permisos' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'PAUSAR' })).toBeNull()
    // FIX-IA22: the drawn Desconectar is there; the server now accepts it from this state.
    expect(screen.getByRole('button', { name: 'DESCONECTAR' })).toBeTruthy()
    expect(screen.getByText('Asesor independiente')).toBeTruthy()
  })

  it('Cambió tu rol: DESCONECTAR asks, revokes this connection and goes back to the list', async () => {
    h.ctx = { kind: 'independent' }
    load(row({ status: 'role_changed', label: 'Cambió tu rol', statusReason: 'Saliste de Sol del Norte.' }))
    page()
    fireEvent.click(await screen.findByRole('button', { name: 'DESCONECTAR' }))
    const dlg = (await screen.findAllByRole('button', { name: 'DESCONECTAR' })).pop()!.closest('[role="dialog"], [role="alertdialog"]') as HTMLElement
    fireEvent.click(within(dlg).getByRole('button', { name: 'DESCONECTAR' }))
    await waitFor(() => expect(h.change).toHaveBeenCalledWith('me', 'c1', 'revoke'))
    expect(await screen.findByText('LISTA')).toBeTruthy()
  })

  it('AUTORIZAR OTRA VEZ opens her own consent page when the server gave a request, else the steps', async () => {
    const req = 'reqAAAAAAAAAAAAAAAAAAAAAAAA1'
    load(row({ status: 'reauth_needed', label: 'Volver a autorizar', account: 'personal', inmId: null, requestId: req }))
    page()
    fireEvent.click(await screen.findByRole('button', { name: 'AUTORIZAR OTRA VEZ' }))
    expect(await screen.findByText(`CONSENTIMIENTO ?req=${req}`)).toBeTruthy()
    cleanup()
    load(row({ status: 'expired', label: 'Vencida', account: 'personal', inmId: null, requestId: null }))
    page()
    fireEvent.click(await screen.findByRole('button', { name: 'AUTORIZAR OTRA VEZ' }))
    expect(await screen.findByText('Se agrega desde tu IA, no desde Oqupa.')).toBeTruthy()
  })

  it('what the table lights is what the server lets through: the inmobiliaria\'s cap lowers it, her stored choice does not', async () => {
    h.grant.mockResolvedValue({ ok: true, value: { grant: { groups: { ...GROUPS, publicaciones: 'ejecutar' }, resources: { scope: 'all', listingIds: [], groupIds: [] } }, effective: { ...GROUPS, publicaciones: 'preparar' }, policy: { maxMode: 'preparar', groups: null }, needsReconsent: false, grantVersion: 2 } })
    page()
    const can = await screen.findByRole('region', { name: 'Lo que puede hacer' })
    const g = await within(can).findByRole('group', { name: 'Publicaciones' })
    expect(within(g).getByRole('img', { name: /Preparar: sí/ })).toBeTruthy()
    expect(within(g).getByRole('img', { name: /Ejecutar: no/ })).toBeTruthy()
  })

  it('an ended connection says «Lo que tiene concedido» / «Lo que tenía», never «Lo que puede hacer»', async () => {
    load(row({ status: 'expired', label: 'Vencida' }))
    page()
    expect(await screen.findByRole('heading', { name: 'Lo que tiene concedido' })).toBeTruthy()
  })

  it('with two Claude connections no activity is claimed for either', async () => {
    h.sw.activityList = true
    h.list.mockResolvedValue({ ok: true, value: [row(), row({ connectionId: 'c9' })] })
    page()
    await screen.findByRole('heading', { name: 'Claude' })
    expect(screen.getByText('Todavía no hizo nada.')).toBeTruthy()
  })

  it('Vencida: says when it ended; Revocada: nothing to press', async () => {
    load(row({ status: 'expired', label: 'Vencida' }))
    page()
    expect(await screen.findByText('La conexión terminó el 2 de marzo')).toBeTruthy()
    cleanup()
    load(row({ status: 'revoked', label: 'Revocada', line: 'Se desconectó; para usarla otra vez, conéctala de nuevo.' }))
    page()
    await screen.findByRole('heading', { name: 'Claude' }); await screen.findByText('Se desconectó; para usarla otra vez, conéctala de nuevo.')
    expect(screen.queryByRole('button', { name: 'DESCONECTAR' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'PAUSAR' })).toBeNull()
  })

  it('Proveedor no disponible links to the provider\'s own status page, as a safe https address', async () => {
    load(row({ status: 'provider_unavailable', label: 'Proveedor no disponible', statusUrl: 'https://status.claude.com/' }))
    page()
    const a = await screen.findByRole('link', { name: 'Ver el estado del proveedor' })
    expect(a.getAttribute('href')).toBe('https://status.claude.com/')
    expect(a.getAttribute('rel')).toContain('noopener')
  })

  it('the grant failing to load does not hide the connection or its buttons', async () => {
    h.grant.mockResolvedValue({ ok: false, code: 'error', message: 'x' })
    page()
    expect(await screen.findByText('No pudimos cargar los permisos.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'DESCONECTAR' })).toBeTruthy()
    expect(screen.queryByRole('link', { name: 'Cambiar permisos' })).toBeNull()
  })
})
