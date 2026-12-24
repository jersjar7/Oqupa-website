// @vitest-environment jsdom
// IA-22 — Ajustes → Conexiones de IA, the list (w-ia-empty, w-ia-list, w-ia-add*, b-ia-states).
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, within, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'

const h = vi.hoisted(() => ({
  list: vi.fn(),
  sw: { aiConnections: true as boolean | 'loading', estudioSettings: false, activityList: false },
  auth: { firebaseUser: { uid: 'me' } as unknown, isInitialized: true },
  ctx: { kind: 'person' } as unknown,
}))
vi.mock('../aiConnectionsService', () => ({ listConnections: h.list }))
vi.mock('@/lib/capabilitySwitches', () => ({
  useCapabilitySwitchState: (n: string) => h.sw[n as 'aiConnections'],
  useCapabilitySwitch: (n: string) => h.sw[n as 'aiConnections'] === true,
}))
vi.mock('@/stores/authStore', () => ({ useAuthStore: (sel?: (s: unknown) => unknown) => (sel ? sel(h.auth) : h.auth) }))
vi.mock('@/app/features/account/accountContext', () => ({ useAccountContext: () => ({ on: true, ctx: h.ctx, settled: true, ready: true }) }))
vi.mock('@/app/features/ajustes/AjustesShell', () => ({ default: ({ children }: { children: React.ReactNode }) => <div data-testid="shell">{children}</div> }))
vi.mock('@/app/features/studioSettings/AiLimitCard', () => ({ default: () => <div data-testid="ai-limit-card" /> }))
vi.mock('@/pages/NotFoundPage', () => ({ default: () => <div>PÁGINA NO ENCONTRADA</div> }))
vi.mock('@/app/features/aiConnect/mcpSpike', () => ({ mcpSpikeBaseUrl: () => 'https://mcp.test' }))

import AiConnectionsPage from '../AiConnectionsPage'

const row = (over: Record<string, unknown> = {}) => ({
  connectionId: 'c1', provider: 'claude', providerName: 'Claude', status: 'active', label: 'Activa', line: 'Funciona dentro de lo que se concedió.',
  statusReason: null, statusUrl: null, account: 'personal', inmId: null, pausedBy: null,
  createdAtMs: Date.UTC(2026, 11, 2), lastUsedAtMs: null, expiresAtMs: null, statusAtMs: null, finishByMs: null, requestId: null, ...over,
})

const ConsentStub = () => <div>CONSENTIMIENTO {useLocation().search}</div>

const page = () => render(
  <MemoryRouter initialEntries={['/ajustes/conexiones-ia']}>
    <Routes>
      <Route path="/ajustes/conexiones-ia" element={<AiConnectionsPage />} />
      <Route path="/ajustes/conexiones-ia/:id" element={<div>DETALLE</div>} />
      <Route path="/app/login" element={<div>ENTRAR</div>} />
      <Route path="/app/conectar-ia" element={<ConsentStub />} />
    </Routes>
  </MemoryRouter>,
)

beforeEach(() => {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true }
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false }
  h.list.mockReset().mockResolvedValue({ ok: true, value: [] })
  h.sw = { aiConnections: true, estudioSettings: false, activityList: false }
  h.auth = { firebaseUser: { uid: 'me' }, isInitialized: true }
  h.ctx = { kind: 'person' }
})
afterEach(cleanup)

describe('Solicitada → CONTINUAR (FIX-IA22)', () => {
  const requested = (over: Record<string, unknown> = {}) => row({ connectionId: null, status: 'requested', label: 'Solicitada', line: 'La IA pidió conectarse y no terminaste.', finishByMs: Date.UTC(2026, 11, 4, 15, 30), ...over })
  it('opens the consent page on her own request', async () => {
    const req = 'reqAAAAAAAAAAAAAAAAAAAAAAAA1'
    h.list.mockResolvedValue({ ok: true, value: [requested({ requestId: req })] })
    page()
    fireEvent.click(await screen.findByRole('button', { name: 'CONTINUAR' }))
    expect(await screen.findByText(`CONSENTIMIENTO ?req=${req}`)).toBeTruthy()
  })
  it('with no request from the server it shows the steps instead of a dead page', async () => {
    h.list.mockResolvedValue({ ok: true, value: [requested()] })
    page()
    fireEvent.click(await screen.findByRole('button', { name: 'CONTINUAR' }))
    expect(await screen.findByText('Se agrega desde tu IA, no desde Oqupa.')).toBeTruthy()
  })
})

describe('switch and sign-in', () => {
  it('off: Página no encontrada and nothing is asked of the server', () => {
    h.sw.aiConnections = false
    page()
    expect(screen.getByText('PÁGINA NO ENCONTRADA')).toBeTruthy()
    expect(h.list).not.toHaveBeenCalled()
  })
  it('signed out: to sign-in', () => {
    h.auth = { firebaseUser: null, isInitialized: true }
    page()
    expect(screen.getByText('ENTRAR')).toBeTruthy()
    expect(h.list).not.toHaveBeenCalled()
  })
})

describe('sin conexiones (w-ia-empty)', () => {
  it('one promise, one button, the free line and the four hooks; no price, no logo', async () => {
    const { container } = page()
    expect(await screen.findByText('Conecta tu inteligencia artificial')).toBeTruthy()
    expect(screen.getByText('Usa Claude o ChatGPT con tus propiedades, tus números y tus visitas. Tú decides qué puede hacer.')).toBeTruthy()
    expect(screen.getAllByRole('button', { name: 'AGREGAR UNA CONEXIÓN' })).toHaveLength(1)
    expect(screen.getByText('Conectar tu IA es gratis.')).toBeTruthy()
    for (const t of ['Comparte desde una sola propiedad', 'Informes para los dueños', 'Contactos y visitas en un solo lugar', 'La asistente, de noche']) expect(screen.getByText(t)).toBeTruthy()
    expect(container.querySelector('img')).toBeNull()
    expect(container.textContent).not.toMatch(/S\/|US\$|Negocio|plan/i)
    expect(screen.getByText('Privacidad y ayuda').closest('a')!.getAttribute('href')).toBe('/ajustes/conexiones-ia/privacidad')
  })
})

describe('Agregar una conexión', () => {
  it('Claude steps and the address to paste, with COPIAR; ChatGPT is not offered until V-08; LISTO closes', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    page()
    fireEvent.click(await screen.findByRole('button', { name: 'AGREGAR UNA CONEXIÓN' }))
    const dlg = await screen.findByRole('dialog')
    expect(within(dlg).getByText('Se agrega desde tu IA, no desde Oqupa.')).toBeTruthy()
    const tabs = within(dlg).getAllByRole('tab').map((t) => t.textContent)
    expect(tabs).toEqual(['Claude', 'Otra IA compatible'])
    expect(within(dlg).getByTestId('connector-address').textContent).toBe('https://mcp.test/mcp')
    expect(within(dlg).getByText('Disponible según tu plan de Claude.')).toBeTruthy()
    expect(within(dlg).getByText('No compartes tu contraseña con ninguna IA. Oqupa nunca la pide.')).toBeTruthy()
    fireEvent.click(within(dlg).getByRole('button', { name: /COPIAR/ }))
    await waitFor(() => expect(writeText).toHaveBeenCalledWith('https://mcp.test/mcp'))
    fireEvent.click(within(dlg).getByRole('tab', { name: 'Otra IA compatible' }))
    expect(within(dlg).getByText('Funciona con IA que acepten conectores remotos.')).toBeTruthy()
    fireEvent.click(within(dlg).getByRole('button', { name: 'LISTO' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })
})

describe('la lista y los estados (b-ia-states)', () => {
  const rows = [
    row({ lastUsedAtMs: Date.now() - 60_000 }),
    row({ connectionId: 'c2', provider: 'chatgpt', providerName: 'ChatGPT', status: 'reauth_needed', label: 'Volver a autorizar' }),
    row({ connectionId: 'c3', provider: 'other', providerName: 'Otra IA compatible', status: 'paused', label: 'En pausa', pausedBy: 'person', statusAtMs: Date.UTC(2026, 11, 3, 15) }),
    row({ connectionId: null, provider: 'claude', status: 'requested', label: 'Solicitada', line: 'La IA pidió conectarse y no terminaste.', finishByMs: Date.UTC(2026, 11, 4, 15, 30) }),
    row({ connectionId: null, provider: 'chatgpt', providerName: 'ChatGPT', status: 'denied', label: 'Rechazada' }),
  ]

  it('each connection: its name as text, its state, its account, one line; it opens the connection', async () => {
    h.list.mockResolvedValue({ ok: true, value: rows })
    const { container } = page()
    const list = await screen.findByRole('list', { name: 'Conexiones de IA' })
    const items = within(list).getAllByRole('listitem')
    expect(items).toHaveLength(5)
    expect(within(items[0]!).getByText('Claude')).toBeTruthy()
    expect(within(items[0]!).getByText('Activa')).toBeTruthy()
    expect(within(items[0]!).getByText('Cuenta personal')).toBeTruthy()
    expect(within(items[1]!).getByText('Volver a autorizar')).toBeTruthy()
    expect(within(items[1]!).getByText('Necesita tu permiso otra vez')).toBeTruthy()
    expect(within(items[2]!).getByText('Pausada por ti el 3 de diciembre')).toBeTruthy()
    expect(within(items[0]!).getByRole('link').getAttribute('href')).toBe('/ajustes/conexiones-ia/c1')
    expect(container.querySelector('img')).toBeNull()
    // a connection exists, so the empty promise is gone and the button moves to the header
    expect(screen.queryByText('Conecta tu inteligencia artificial')).toBeNull()
    expect(screen.getAllByRole('button', { name: 'AGREGAR UNA CONEXIÓN' })).toHaveLength(1)
  })

  it('a consent that never became a connection has no page: Solicitada says until when, both offer the steps', async () => {
    h.list.mockResolvedValue({ ok: true, value: rows })
    page()
    const list = await screen.findByRole('list', { name: 'Conexiones de IA' })
    const items = within(list).getAllByRole('listitem')
    expect(within(items[3]!).queryByRole('link')).toBeNull()
    expect(within(items[3]!).getByText('Claude pidió conectarse. Termina antes de las 10:30.', { exact: false })).toBeTruthy()
    expect(within(items[3]!).getByRole('button', { name: 'CONTINUAR' })).toBeTruthy()
    fireEvent.click(within(items[4]!).getByRole('button', { name: 'CÓMO AGREGAR UNA CONEXIÓN' }))
    const dlg = await screen.findByRole('dialog')
    expect(within(dlg).getByText('Se agrega desde tu IA, no desde Oqupa.')).toBeTruthy()
  })

  it('a failed read says so and can be tried again; nothing is invented', async () => {
    h.list.mockResolvedValueOnce({ ok: false, code: 'error', message: 'x' })
    page()
    expect(await screen.findByText('No pudimos cargar tus conexiones.')).toBeTruthy()
    h.list.mockResolvedValueOnce({ ok: true, value: [row()] })
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByText('Activa')).toBeTruthy()
  })
})

describe('what else is on the page', () => {
  it('the monthly limit card only while estudioSettings is on; the Actividad door only while activity is on', async () => {
    h.list.mockResolvedValue({ ok: true, value: [row()] })
    page()
    await screen.findByText('Activa')
    expect(screen.queryByTestId('ai-limit-card')).toBeNull()
    expect(screen.queryByText('Actividad de tu IA')).toBeNull()
    cleanup()
    h.sw = { aiConnections: true, estudioSettings: true, activityList: true }
    page()
    await screen.findByText('Activa')
    expect(screen.getByTestId('ai-limit-card')).toBeTruthy()
    expect(screen.getByText('Actividad de tu IA').closest('a')!.getAttribute('href')).toBe('/app/actividad')
  })
})
