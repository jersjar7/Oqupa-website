// @vitest-environment jsdom
// AI-00 — /app/conectar-ia, the sign-in and consent step when someone adds
// Oqupa to Claude or ChatGPT. The MCP server sends the browser here with an
// opaque request id; the page shows who is asking and, on PERMITIR, sends the
// person's fresh ID token to the server, which answers where to go back to.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'

const auth = vi.hoisted(() => ({
  state: {
    isInitialized: true,
    isLoading: false,
    firebaseUser: null as null | { uid: string; email: string; emailVerified: boolean; getIdToken: (force?: boolean) => Promise<string> },
    user: null as null | { name?: string; isPhoneVerified?: boolean },
  },
}))
vi.mock('@/stores/authStore', () => ({ useAuthStore: () => auth.state }))
const returnUrl = vi.hoisted(() => ({ set: vi.fn() }))
vi.mock('@/lib/utils', async (orig) => ({ ...(await orig<typeof import('@/lib/utils')>()), setReturnUrl: returnUrl.set }))
vi.mock('../mcpSpike', () => ({ mcpSpikeBaseUrl: () => 'https://mcp.test' }))
// STU-S1: the monthly-limit step is behind `estudioSettings`; off unless a test turns it on.
const studio = vi.hoisted(() => ({ on: false, setAiLimit: vi.fn() }))
vi.mock('@/lib/capabilitySwitches', () => ({ useCapabilitySwitch: () => studio.on }))
vi.mock('@/app/features/account/accountContext', () => ({ useAccountContext: () => ({ on: true, ctx: { kind: 'person' }, settled: true, ready: true }) }))
vi.mock('@/app/features/studioSettings/studioSettingsService', async (orig) => ({ ...(await orig<typeof import('@/app/features/studioSettings/studioSettingsService')>()), setAiLimit: studio.setAiLimit }))
const authSvc = vi.hoisted(() => ({ logout: vi.fn(async () => {}) }))
vi.mock('@/services/authService', () => ({ authService: authSvc }))

import ConectarIaPage from '../ConectarIaPage'

const REQ = 'a'.repeat(43)
const getIdToken = vi.fn(async () => 'fresh-id-token')
const assign = vi.fn()

function signedInVerified() {
  auth.state.firebaseUser = { uid: 'u1', email: 'ana@example.com', emailVerified: true, getIdToken }
  auth.state.user = { name: 'Ana', isPhoneVerified: true }
}

function answer(status: number, body: object) {
  return Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } }))
}

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/app/conectar-ia" element={<ConectarIaPage />} />
        <Route path="/app/login" element={<p>pantalla de ingreso</p>} />
        <Route path="/app/verify" element={<VerifyProbe />} />
      </Routes>
    </MemoryRouter>,
  )
}

function VerifyProbe() {
  const loc = useLocation()
  return <p>{loc.search === '?reverify=phone' ? 'verificar teléfono otra vez' : 'pantalla de verificación'}</p>
}

let fetchMock: ReturnType<typeof vi.fn>
beforeEach(async () => {
  ;(await import('@/lib/privatePaths')).clearAiConnectRequest()
  auth.state.firebaseUser = null
  auth.state.user = null
  returnUrl.set.mockReset()
  studio.on = false
  studio.setAiLimit.mockReset().mockResolvedValue({ ok: true, value: 0 })
  getIdToken.mockClear()
  assign.mockReset()
  fetchMock = vi.fn()
  vi.stubGlobal('fetch', fetchMock)
  vi.stubGlobal('location', { ...window.location, assign })
})
afterEach(() => vi.unstubAllGlobals())

describe('ConectarIaPage', () => {
  it('signed out: remembers this exact page and goes to sign-in, asking the server nothing', async () => {
    renderAt(`/app/conectar-ia?req=${REQ}`)
    expect(await screen.findByText('pantalla de ingreso')).toBeTruthy()
    // The key is not stored in the way back: it stays in this tab only (R1-6).
    expect(returnUrl.set).toHaveBeenCalledWith('/app/conectar-ia')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('signed in without a verified phone: remembers the page and goes to verification', async () => {
    auth.state.firebaseUser = { uid: 'u1', email: 'a@b.c', emailVerified: true, getIdToken }
    auth.state.user = { name: 'Ana', isPhoneVerified: false }
    renderAt(`/app/conectar-ia?req=${REQ}`)
    expect(await screen.findByText('pantalla de verificación')).toBeTruthy()
    expect(returnUrl.set).toHaveBeenCalledWith('/app/conectar-ia')
  })

  it('a missing or malformed request id: says the link is not valid, calls nothing', async () => {
    signedInVerified()
    renderAt('/app/conectar-ia?req=<script>')
    expect(await screen.findByText(/Este enlace no es válido/)).toBeTruthy()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('shows who is asking (Claude), where it returns, and the account', async () => {
    signedInVerified()
    fetchMock.mockReturnValueOnce(answer(200, { clientName: 'Claude', provider: 'claude', redirectHost: 'claude.ai', scopes: ['explorar'] }))
    renderAt(`/app/conectar-ia?req=${REQ}`)
    expect(await screen.findByRole('heading', { name: /Conectar Claude con Oqupa/ })).toBeTruthy()
    expect(screen.getByText(/claude\.ai/)).toBeTruthy()
    expect(screen.getByText(/ana@example\.com/)).toBeTruthy()
    expect(screen.getByText(/TEXTO LEGAL PROVISIONAL/)).toBeTruthy()
    expect(fetchMock.mock.calls[0]![0]).toBe(`https://mcp.test/oauth/request?req=${REQ}`)
  })

  it('an unknown app is named as unverified, with the name it gave itself', async () => {
    signedInVerified()
    fetchMock.mockReturnValueOnce(answer(200, { clientName: 'Claude Oficial', provider: 'other', redirectHost: 'localhost:6274', scopes: ['explorar'] }))
    renderAt(`/app/conectar-ia?req=${REQ}`)
    expect(await screen.findByText(/no verificada/i)).toBeTruthy()
    expect(screen.queryByRole('heading', { name: /^Conectar Claude con Oqupa$/ })).toBeNull()
  })

  it('an unverified app calling itself "Claude" never gets the name in the heading or the promise', async () => {
    signedInVerified()
    fetchMock.mockReturnValueOnce(answer(200, { clientName: 'Claude', provider: 'other', redirectHost: 'evil.example', scopes: ['explorar'] }))
    renderAt(`/app/conectar-ia?req=${REQ}`)
    expect(await screen.findByRole('heading', { name: 'Conectar una aplicación con Oqupa' })).toBeTruthy()
    expect(screen.queryByText(/^Claude podrá/)).toBeNull()
    expect(screen.getByText(/Se presenta como «Claude»/)).toBeTruthy()
  })

  it('PERMITIR sends a fresh ID token and the request, then goes where the server says', async () => {
    signedInVerified()
    fetchMock
      .mockReturnValueOnce(answer(200, { clientName: 'ChatGPT', provider: 'chatgpt', redirectHost: 'chatgpt.com', scopes: ['explorar'] }))
      .mockReturnValueOnce(answer(200, { redirectTo: 'https://chatgpt.com/connector_platform_oauth_redirect?code=c&state=s' }))
    renderAt(`/app/conectar-ia?req=${REQ}`)
    fireEvent.click(await screen.findByRole('button', { name: 'PERMITIR' }))
    await waitFor(() => expect(assign).toHaveBeenCalledWith('https://chatgpt.com/connector_platform_oauth_redirect?code=c&state=s'))
    expect(getIdToken).toHaveBeenCalledWith(true)
    const [url, init] = fetchMock.mock.calls[1]!
    expect(url).toBe('https://mcp.test/oauth/consent')
    expect(init.method).toBe('POST')
    expect(init.headers.authorization).toBe('Bearer fresh-id-token')
    expect(JSON.parse(init.body)).toEqual({ req: REQ, decision: 'allow' })
  })

  it('CANCELAR sends the refusal and goes back to the app with it', async () => {
    signedInVerified()
    fetchMock
      .mockReturnValueOnce(answer(200, { clientName: 'Claude', provider: 'claude', redirectHost: 'claude.ai', scopes: ['explorar'] }))
      .mockReturnValueOnce(answer(200, { redirectTo: 'https://claude.ai/api/mcp/auth_callback?error=access_denied&state=s' }))
    renderAt(`/app/conectar-ia?req=${REQ}`)
    fireEvent.click(await screen.findByRole('button', { name: 'CANCELAR' }))
    await waitFor(() => expect(assign).toHaveBeenCalled())
    expect(JSON.parse(fetchMock.mock.calls[1]![1].body)).toEqual({ req: REQ, decision: 'deny' })
  })

  it('an expired request says so in plain words', async () => {
    signedInVerified()
    fetchMock.mockReturnValueOnce(answer(404, { error: 'request_not_found' }))
    renderAt(`/app/conectar-ia?req=${REQ}`)
    expect(await screen.findByText(/Esta solicitud venció/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'PERMITIR' })).toBeNull()
  })

  it('the server refusing the person (not verified) is shown, nothing is followed', async () => {
    signedInVerified()
    fetchMock
      .mockReturnValueOnce(answer(200, { clientName: 'Claude', provider: 'claude', redirectHost: 'claude.ai', scopes: ['explorar'] }))
      .mockReturnValueOnce(answer(403, { error: 'not_verified' }))
    renderAt(`/app/conectar-ia?req=${REQ}`)
    fireEvent.click(await screen.findByRole('button', { name: 'PERMITIR' }))
    expect(await screen.findByText(/Completa la verificación de tu cuenta/)).toBeTruthy()
    expect(assign).not.toHaveBeenCalled()
    // R1-2: not a dead end — the way to re-verify the phone, and back here after.
    fireEvent.click(screen.getByRole('button', { name: 'VERIFICAR MI TELÉFONO' }))
    expect(returnUrl.set).toHaveBeenCalledWith('/app/conectar-ia')
    expect(await screen.findByText('verificar teléfono otra vez')).toBeTruthy()
  })

  it('AI-01: PERMITIR on an old sign-in signs out and goes to sign-in, keeping the request and this page', async () => {
    signedInVerified()
    authSvc.logout.mockClear()
    fetchMock
      .mockReturnValueOnce(answer(200, { clientName: 'Claude', provider: 'claude', redirectHost: 'claude.ai', scopes: ['explorar'] }))
      .mockReturnValueOnce(answer(401, { error: 'reauth_required' }))
    renderAt(`/app/conectar-ia?req=${REQ}`)
    fireEvent.click(await screen.findByRole('button', { name: 'PERMITIR' }))
    expect(await screen.findByText('pantalla de ingreso')).toBeTruthy()
    expect(authSvc.logout).toHaveBeenCalledTimes(1)
    expect(returnUrl.set).toHaveBeenCalledWith('/app/conectar-ia')
    expect(assign).not.toHaveBeenCalled()
    const { aiConnectRequest } = await import('@/lib/privatePaths')
    expect(aiConnectRequest()).toBe(REQ)
  })

  it('AI-01: the server sends PERMITIR on to its finish address (the same browser); the page follows it', async () => {
    signedInVerified()
    fetchMock
      .mockReturnValueOnce(answer(200, { clientName: 'Claude', provider: 'claude', redirectHost: 'claude.ai', scopes: ['explorar'] }))
      .mockReturnValueOnce(answer(200, { redirectTo: `https://mcp.test/oauth/finish?req=${REQ}` }))
    renderAt(`/app/conectar-ia?req=${REQ}`)
    fireEvent.click(await screen.findByRole('button', { name: 'PERMITIR' }))
    await waitFor(() => expect(assign).toHaveBeenCalledWith(`https://mcp.test/oauth/finish?req=${REQ}`))
  })

  it('the request id is read from where start-up kept it when the address no longer has it', async () => {
    signedInVerified()
    const { stripAiConnectRequest } = await import('@/lib/privatePaths')
    stripAiConnectRequest({ location: { pathname: '/app/conectar-ia', search: `?req=${REQ}` } as Location,
      history: { state: null, replaceState: () => {} } as unknown as History })
    fetchMock.mockReturnValueOnce(answer(200, { clientName: 'Claude', provider: 'claude', redirectHost: 'claude.ai', scopes: ['explorar'] }))
    renderAt('/app/conectar-ia')
    expect(await screen.findByRole('heading', { name: 'Conectar Claude con Oqupa' })).toBeTruthy()
    expect(fetchMock.mock.calls[0]![0]).toBe(`https://mcp.test/oauth/request?req=${REQ}`)
  })

  it('never promises that removing the connector in Claude disconnects it', async () => {
    signedInVerified()
    fetchMock.mockReturnValueOnce(answer(200, { clientName: 'Claude', provider: 'claude', redirectHost: 'claude.ai', scopes: ['explorar'] }))
    renderAt(`/app/conectar-ia?req=${REQ}`)
    await screen.findByRole('button', { name: 'PERMITIR' })
    expect(screen.queryByText(/desconectar/i)).toBeNull()
  })

  it('never follows a return address that is not a web address', async () => {
    signedInVerified()
    fetchMock
      .mockReturnValueOnce(answer(200, { clientName: 'Claude', provider: 'claude', redirectHost: 'claude.ai', scopes: ['explorar'] }))
      .mockReturnValueOnce(answer(200, { redirectTo: 'javascript:alert(1)' }))
    renderAt(`/app/conectar-ia?req=${REQ}`)
    fireEvent.click(await screen.findByRole('button', { name: 'PERMITIR' }))
    expect(await screen.findByText(/No pudimos conectar/)).toBeTruthy()
    expect(assign).not.toHaveBeenCalled()
  })
})

describe('mcpSpikeBaseUrl', () => {
  it('is the staging server on staging, nothing on production', async () => {
    const { mcpSpikeBaseUrl } = await vi.importActual<typeof import('../mcpSpike')>('../mcpSpike')
    expect(mcpSpikeBaseUrl({ VITE_FIREBASE_PROJECT_ID: 'oqupa-staging', DEV: false })).toBe('https://mcp-spike-324931340315.southamerica-east1.run.app')
    expect(mcpSpikeBaseUrl({ VITE_FIREBASE_PROJECT_ID: 'oqupa-production', DEV: false })).toBeNull()
    expect(mcpSpikeBaseUrl({ VITE_FIREBASE_PROJECT_ID: 'oqupa-production', DEV: false, VITE_MCP_SPIKE_URL: 'https://evil.example' })).toBeNull()
    expect(mcpSpikeBaseUrl({ VITE_FIREBASE_PROJECT_ID: 'oqupa-staging', DEV: true, VITE_MCP_SPIKE_URL: 'http://localhost:8787' })).toBe('http://localhost:8787')
  })
})


describe('STU-S1 — the monthly outside-AI limit, offered right after PERMITIR', () => {
  const asking = () => fetchMock.mockReturnValueOnce(answer(200, { clientName: 'ChatGPT', provider: 'chatgpt', redirectHost: 'chatgpt.com', scopes: ['explorar'] }))

  it('switch off: PERMITIR goes straight to the server, no limit step, nothing saved', async () => {
    signedInVerified()
    asking().mockReturnValueOnce(answer(200, { redirectTo: 'https://chatgpt.com/cb?code=c' }))
    renderAt(`/app/conectar-ia?req=${REQ}`)
    fireEvent.click(await screen.findByRole('button', { name: 'PERMITIR' }))
    await waitFor(() => expect(assign).toHaveBeenCalled())
    expect(studio.setAiLimit).not.toHaveBeenCalled()
    expect(screen.queryByText('¿Cuánto puede gastar tu IA cada mes?')).toBeNull()
  })

  it('switch on: PERMITIR shows «¿Cuánto puede gastar tu IA cada mes?» starting at 0; nothing is sent to the server yet', async () => {
    studio.on = true
    signedInVerified()
    asking()
    renderAt(`/app/conectar-ia?req=${REQ}`)
    fireEvent.click(await screen.findByRole('button', { name: 'PERMITIR' }))
    expect(await screen.findByRole('heading', { name: '¿Cuánto puede gastar tu IA cada mes?' })).toBeTruthy()
    expect((screen.getByLabelText('Créditos al mes') as HTMLInputElement).value).toBe('0')
    expect(screen.getByText(/Con 0, tu IA puede ver tus propiedades/)).toBeTruthy()
    expect(fetchMock).toHaveBeenCalledTimes(1) // only the request lookup
    expect(assign).not.toHaveBeenCalled()
  })

  it('GUARDAR LÍMITE Y CONTINUAR saves the chosen limit first, then gives the consent and goes on', async () => {
    studio.on = true
    signedInVerified()
    asking().mockReturnValueOnce(answer(200, { redirectTo: 'https://chatgpt.com/cb?code=c' }))
    renderAt(`/app/conectar-ia?req=${REQ}`)
    fireEvent.click(await screen.findByRole('button', { name: 'PERMITIR' }))
    fireEvent.click(await screen.findByRole('button', { name: '60' }))
    fireEvent.click(screen.getByRole('button', { name: 'GUARDAR LÍMITE Y CONTINUAR' }))
    await waitFor(() => expect(assign).toHaveBeenCalledWith('https://chatgpt.com/cb?code=c'))
    expect(studio.setAiLimit).toHaveBeenCalledWith('u1', 'u1', 60)
    expect(JSON.parse(fetchMock.mock.calls[1]![1].body)).toEqual({ req: REQ, decision: 'allow' })
  })

  it('a limit that could not be saved stops here: no consent is given, the reason is shown, she can try again', async () => {
    studio.on = true
    signedInVerified()
    asking()
    studio.setAiLimit.mockResolvedValueOnce({ ok: false, message: 'No pudimos guardar el límite. Intenta de nuevo.' })
    renderAt(`/app/conectar-ia?req=${REQ}`)
    fireEvent.click(await screen.findByRole('button', { name: 'PERMITIR' }))
    fireEvent.click(await screen.findByRole('button', { name: 'GUARDAR LÍMITE Y CONTINUAR' }))
    expect((await screen.findByRole('alert')).textContent).toMatch(/No pudimos guardar el límite/)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(assign).not.toHaveBeenCalled()
  })

  it('ATRÁS returns to the permission; Cancelar cancels the connection (the refusal goes back to the app)', async () => {
    studio.on = true
    signedInVerified()
    asking().mockReturnValueOnce(answer(200, { redirectTo: 'https://chatgpt.com/cb?error=access_denied' }))
    renderAt(`/app/conectar-ia?req=${REQ}`)
    fireEvent.click(await screen.findByRole('button', { name: 'PERMITIR' }))
    fireEvent.click(await screen.findByRole('button', { name: 'ATRÁS' }))
    expect(await screen.findByRole('button', { name: 'PERMITIR' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'PERMITIR' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Cancelar' }))
    await waitFor(() => expect(assign).toHaveBeenCalled())
    expect(JSON.parse(fetchMock.mock.calls[1]![1].body)).toEqual({ req: REQ, decision: 'deny' })
    expect(studio.setAiLimit).not.toHaveBeenCalled()
  })
})
