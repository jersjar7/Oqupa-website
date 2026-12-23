// @vitest-environment jsdom
// IA-20 — the consent pages (w-ia-c1 … c6, c-denied, c-error, c-more). What
// matters here: nothing is sent until «Aceptación expresa» is ticked, what is
// sent is exactly what was chosen, the browser follows only the server's own
// finish address, and the AI is told when the person says no.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'

const auth = vi.hoisted(() => ({
  state: {
    isInitialized: true, isLoading: false,
    firebaseUser: null as null | { uid: string; email: string; emailVerified: boolean; getIdToken: (force?: boolean) => Promise<string> },
    user: null as null | { name?: string; isPhoneVerified?: boolean },
  },
  switchState: true as boolean | 'loading',
  base: 'https://mcp.test' as string | null,
}))
vi.mock('@/stores/authStore', () => ({ useAuthStore: () => auth.state }))
// STU-S1: the monthly-limit step is behind `estudioSettings`; off unless a test turns it on.
const studio = vi.hoisted(() => ({ on: false, setAiLimit: vi.fn() }))
vi.mock('@/lib/capabilitySwitches', () => ({ useCapabilitySwitchState: () => auth.switchState, useCapabilitySwitch: () => studio.on }))
vi.mock('@/app/features/account/accountContext', () => ({ useAccountContext: () => ({ on: true, ctx: { kind: 'person' }, settled: true, ready: true }) }))
vi.mock('@/app/features/studioSettings/studioSettingsService', async (orig) => ({ ...(await orig<typeof import('@/app/features/studioSettings/studioSettingsService')>()), setAiLimit: studio.setAiLimit }))
vi.mock('@/app/features/aiConnect/mcpSpike', () => ({ mcpSpikeBaseUrl: () => auth.base }))
vi.mock('@/app/features/phoneAccount/phoneAccount', () => ({
  usePhoneAccountState: () => true,
  entrarUrl: (to: string) => `/entrar?volver=${encodeURIComponent(to)}`,
}))
vi.mock('@/pages/NotFoundPage', () => ({ default: () => <div>PÁGINA NO ENCONTRADA</div> }))
const returnUrl = vi.hoisted(() => ({ set: vi.fn() }))
vi.mock('@/lib/utils', async (orig) => ({ ...(await orig<typeof import('@/lib/utils')>()), setReturnUrl: returnUrl.set }))
const authSvc = vi.hoisted(() => ({ logout: vi.fn(async () => {}) }))
vi.mock('@/services/authService', () => ({ authService: authSvc }))

import ConsentPage from '../ConsentPage'

const REQ = 'a'.repeat(43)
const getIdToken = vi.fn(async () => 'fresh-id-token')
const assign = vi.fn()

const FULL = { offered: ['ver', 'preparar', 'ejecutar'], allowed: ['ver', 'preparar', 'ejecutar'] }
const detail = (over: Record<string, unknown> = {}) => ({
  accountKey: 'u1',
  modes: {
    explorar: { offered: ['ver', 'ejecutar'], allowed: ['ver', 'ejecutar'] },
    publicaciones: FULL,
    analitica: { offered: ['ver', 'preparar'], allowed: ['ver', 'preparar'] },
    contactos: FULL,
  },
  resources: {
    allKind: 'personal',
    listings: [{ id: 'l1', title: 'Casa · Castilla', price: 'S/ 350,000', photoKey: null }, { id: 'l2', title: 'Departamento · Piura', price: 'S/ 1,300 al mes', photoKey: null }],
    groups: [], truncated: false,
  },
  ...over,
})
const accounts = [
  { accountKey: 'u1', kind: 'personal', name: null, role: null },
  { accountKey: 'inm_x1', kind: 'inmobiliaria', name: 'Sol del Norte', role: 'asesor' },
]
const OPTIONS = { accounts, days: 90, reconsent: null, account: null }

let calls: { url: string; body: Record<string, unknown> | null; auth: string | null }[]
let routes: Record<string, (b: Record<string, unknown> | null) => Response>
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
const INFO = { clientName: 'ChatGPT', provider: 'chatgpt', redirectHost: 'chatgpt.com', scopes: ['explorar'] }

beforeEach(async () => {
  ;(await import('@/lib/privatePaths')).clearAiConnectRequest()
  studio.on = false
  studio.setAiLimit.mockReset().mockResolvedValue({ ok: true, value: 0 })
  auth.switchState = true
  auth.base = 'https://mcp.test'
  auth.state.firebaseUser = null
  auth.state.user = null
  returnUrl.set.mockReset(); getIdToken.mockClear(); assign.mockReset(); authSvc.logout.mockClear()
  calls = []
  routes = {
    'GET /oauth/request': () => json(200, INFO),
    'POST /oauth/options': (b) => json(200, b && b.accountKey ? { ...OPTIONS, account: detail(b.accountKey === 'inm_x1' ? { accountKey: 'inm_x1', resources: { allKind: 'portfolio', listings: [{ id: 'c1', title: 'Casa · Los Ejidos', price: 'S/ 350,000', photoKey: null }], groups: [{ id: 'g1', name: 'Casas en venta' }], truncated: false } } : {}) } : OPTIONS),
    'POST /oauth/consent': (b) => json(200, { redirectTo: b && b.decision === 'deny' ? 'https://chatgpt.com/connector_platform_oauth_redirect?error=access_denied' : 'https://mcp.test/oauth/finish?req=r&t=ticket' }),
  }
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const u = new URL(url)
    const method = init?.method ?? 'GET'
    const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : null
    calls.push({ url: `${method} ${u.pathname}`, body, auth: (init?.headers as Record<string, string> | undefined)?.authorization ?? null })
    const h = routes[`${method} ${u.pathname}`]
    return h ? h(body) : json(500, {})
  }))
  vi.stubGlobal('location', { ...window.location, assign })
})
afterEach(() => vi.unstubAllGlobals())

function signedIn() {
  auth.state.firebaseUser = { uid: 'u1', email: 'jorge@example.com', emailVerified: true, getIdToken }
  auth.state.user = { name: 'Jorge Morales', isPhoneVerified: true }
}
function Where() { const l = useLocation(); return <p>{`en ${l.pathname}${l.search}`}</p> }
function renderPage(path = `/app/conectar-ia?req=${REQ}`) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/app/conectar-ia" element={<ConsentPage />} />
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  )
}
const posts = (kind: string) => calls.filter((c) => c.url === `POST /oauth/${kind}`)

/** Walks a signed-in person to the review step, with the chosen cells and the properties option. */
async function toReview(opts: { company?: boolean } = {}) {
  signedIn()
  renderPage()
  await screen.findByRole('heading', { name: /¿Con qué cuenta conectas a ChatGPT\?/ })
  if (opts.company) fireEvent.click(screen.getByRole('radio', { name: /Sol del Norte/ }))
  fireEvent.click(screen.getByRole('button', { name: 'CONTINUAR' }))
  await screen.findByRole('heading', { name: /Elige lo que ChatGPT puede hacer/ })
  fireEvent.click(screen.getByRole('button', { name: 'Publicaciones: Preparar' }))
  fireEvent.click(screen.getByRole('button', { name: 'Analítica e informes: Ver' }))
  fireEvent.click(screen.getByRole('button', { name: 'CONTINUAR' }))
  await screen.findByRole('heading', { name: /¿Sobre qué propiedades\?/ })
}

describe('the switch and the address', () => {
  it('switched off, or on a server with no AI service: Página no encontrada, nothing called', async () => {
    auth.switchState = false
    renderPage()
    expect(await screen.findByText('PÁGINA NO ENCONTRADA')).toBeTruthy()
    auth.switchState = true; auth.base = null
    renderPage()
    expect((await screen.findAllByText('PÁGINA NO ENCONTRADA')).length).toBe(2)
    expect(calls).toEqual([])
  })

  it('a malformed request id, or one the server no longer knows: «No pudimos conectar», support one tap away', async () => {
    renderPage('/app/conectar-ia?req=<script>')
    expect(await screen.findByRole('heading', { name: /No pudimos conectar/ })).toBeTruthy()
    expect(calls).toEqual([])
    routes['GET /oauth/request'] = () => json(404, { error: 'request_not_found' })
    renderPage()
    await waitFor(() => expect(screen.getAllByRole('heading', { name: /No pudimos conectar/ }).length).toBe(2))
    expect(screen.getAllByRole('link', { name: 'ESCRIBIR A SOPORTE' })[0]!.getAttribute('href')).toMatch(/^mailto:/)
  })
})

describe('step 1 — entrar', () => {
  it('names who is asking in text only (no logo image), says what an AI connection is, and offers the usual sign-in', async () => {
    renderPage()
    expect(await screen.findByRole('heading', { name: 'ChatGPT quiere conectarse a Oqupa' })).toBeTruthy()
    expect(screen.getByText('Tu inteligencia artificial, bajo tu control')).toBeTruthy()
    expect(screen.getAllByText('Paso 1 de 5').length).toBeGreaterThan(0)
    // The only picture is Oqupa's own logo: no ChatGPT or Claude mark (V-05).
    expect(screen.getAllByRole('img').map((i) => i.getAttribute('alt'))).toEqual(['Oqupa'])
    expect(calls.map((c) => c.url)).toEqual(['GET /oauth/request'])
    fireEvent.click(screen.getByRole('button', { name: 'Continuar con Google' }))
    expect(returnUrl.set).toHaveBeenCalledWith('/app/conectar-ia')
    expect(await screen.findByText(/en \/entrar\?volver=%2Fapp%2Fconectar-ia/)).toBeTruthy()
  })

  it('an app that is not Claude or ChatGPT is named as unverified, never as if it were true', async () => {
    routes['GET /oauth/request'] = () => json(200, { clientName: 'Claude Oficial', provider: 'other', redirectHost: 'localhost:6274' })
    renderPage()
    expect(await screen.findByText(/Aplicación no verificada/)).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Esta aplicación quiere conectarse a Oqupa' })).toBeTruthy()
  })

  it('signed in but unfinished: goes to verification and comes back here', async () => {
    auth.state.firebaseUser = { uid: 'u1', email: 'a@b.c', emailVerified: true, getIdToken }
    auth.state.user = { name: 'Ana', isPhoneVerified: false }
    renderPage()
    expect(await screen.findByText(/en \/app\/verify/)).toBeTruthy()
    expect(returnUrl.set).toHaveBeenCalledWith('/app/conectar-ia')
  })
})

describe('steps 2–5 — account, permissions, properties, read and accept', () => {
  it('everything starts off: Continuar stays grey until a permission is on, and a policy-limited cell cannot be turned on', async () => {
    signedIn()
    renderPage()
    expect(await screen.findByRole('heading', { name: '¿Con qué cuenta conectas a ChatGPT?' })).toBeTruthy()
    expect(screen.getByText('Estás entrando como jorge@example.com')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'CONTINUAR' }))
    await screen.findByRole('heading', { name: 'Elige lo que ChatGPT puede hacer' })
    expect((screen.getByRole('button', { name: 'CONTINUAR' }) as HTMLButtonElement).disabled).toBe(true)
    expect(screen.queryAllByRole('button', { pressed: true })).toEqual([])
    fireEvent.click(screen.getByRole('button', { name: 'Publicaciones: Preparar' }))
    // Preparar lights Ver too.
    expect(screen.getByRole('button', { name: 'Publicaciones: Ver' }).getAttribute('aria-pressed')).toBe('true')
    expect((screen.getByRole('button', { name: 'CONTINUAR' }) as HTMLButtonElement).disabled).toBe(false)
  })

  it('the company\'s grey rows say so and do not turn on', async () => {
    routes['POST /oauth/options'] = (b) => json(200, b && b.accountKey ? { ...OPTIONS, account: detail({ accountKey: 'inm_x1', modes: {
      explorar: { offered: ['ver', 'ejecutar'], allowed: ['ver', 'ejecutar'] },
      publicaciones: { offered: ['ver', 'preparar', 'ejecutar'], allowed: ['ver', 'preparar'] },
      negocio: { offered: ['ver', 'preparar', 'ejecutar'], allowed: [] },
    } }) } : OPTIONS)
    signedIn()
    renderPage()
    fireEvent.click(await screen.findByRole('radio', { name: /Sol del Norte/ }))
    fireEvent.click(screen.getByRole('button', { name: 'CONTINUAR' }))
    await screen.findByRole('heading', { name: 'Elige lo que ChatGPT puede hacer' })
    expect(screen.getByText('Ejecutar: tu inmobiliaria no lo permite')).toBeTruthy()
    expect(screen.getByText('Tu inmobiliaria no lo permite')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Publicaciones: Ejecutar/ }))
    fireEvent.click(screen.getByRole('button', { name: /Perfil y negocio: Ver/ }))
    expect(screen.queryAllByRole('button', { pressed: true })).toEqual([])
  })

  it('«Aceptación expresa» starts unticked, CONECTAR is grey, and not one byte goes to the server until it is ticked', async () => {
    await toReview()
    fireEvent.click(screen.getByRole('button', { name: 'CONTINUAR' }))
    expect(await screen.findByRole('heading', { name: 'Revisa y acepta' })).toBeTruthy()
    expect(screen.getByText('Publicaciones: ver y preparar')).toBeTruthy()
    expect(screen.getByText('Analítica e informes: ver')).toBeTruthy()
    expect(screen.getByText('TEXTO LEGAL PROVISIONAL')).toBeTruthy()
    const box = screen.getByRole('checkbox') as HTMLInputElement
    expect(box.checked).toBe(false)
    const connect = screen.getByRole('button', { name: 'CONECTAR CHATGPT' }) as HTMLButtonElement
    expect(connect.disabled).toBe(true)
    fireEvent.click(connect)
    expect(posts('consent')).toEqual([])
  })

  it('ticking it sends exactly what was chosen, with the fresh sign-in, then Listo returns to the AI through the server', async () => {
    await toReview()
    fireEvent.click(screen.getByRole('button', { name: 'CONTINUAR' }))
    await screen.findByRole('heading', { name: 'Revisa y acepta' })
    fireEvent.click(screen.getByRole('checkbox'))
    fireEvent.click(screen.getByRole('button', { name: 'CONECTAR CHATGPT' }))
    expect(await screen.findByRole('heading', { name: 'ChatGPT ya está conectado' })).toBeTruthy()
    const [c] = posts('consent')
    expect(c!.auth).toBe('Bearer fresh-id-token')
    expect(getIdToken).toHaveBeenLastCalledWith(true)
    expect(c!.body).toEqual({
      req: REQ, decision: 'allow', accountKey: 'u1', accepted: true,
      grant: { groups: { publicaciones: 'preparar', analitica: 'ver' }, resources: { scope: 'all', listingIds: [], groupIds: [] } },
    })
    expect(screen.getByRole('link', { name: 'VUELVE A CHATGPT' }).getAttribute('href')).toBe('https://mcp.test/oauth/finish?req=r&t=ticket')
    expect(screen.getByRole('link', { name: 'VER LA CONEXIÓN EN AJUSTES' }).getAttribute('href')).toBe('/ajustes/conexiones-ia')
  })

  it('a limited choice sends only the properties ticked', async () => {
    await toReview()
    fireEvent.click(screen.getByRole('radio', { name: /Las que yo elija/ }))
    expect((screen.getByRole('button', { name: 'CONTINUAR' }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(screen.getByRole('checkbox', { name: /Departamento · Piura/ }))
    fireEvent.click(screen.getByRole('button', { name: 'CONTINUAR' }))
    await screen.findByRole('heading', { name: 'Revisa y acepta' })
    expect(screen.getByText('1 propiedad que elegiste')).toBeTruthy()
    fireEvent.click(screen.getByRole('checkbox'))
    fireEvent.click(screen.getByRole('button', { name: 'CONECTAR CHATGPT' }))
    await screen.findByRole('heading', { name: 'ChatGPT ya está conectado' })
    expect((posts('consent')[0]!.body as { grant: { resources: unknown } }).grant.resources).toEqual({ scope: 'listings', listingIds: ['l2'], groupIds: [] })
  })

  it('an asesor\'s company account: «Mi cartera asignada», its list, «y las que te asignen después», and a group option', async () => {
    await toReview({ company: true })
    expect(screen.getByRole('radio', { name: /Mi cartera asignada/ })).toBeTruthy()
    expect(screen.getByText('y las que te asignen después')).toBeTruthy()
    expect(screen.getByText('Casa · Los Ejidos')).toBeTruthy()
    expect(screen.getByRole('radio', { name: /Un grupo/ })).toBeTruthy()
  })

  it('the server\'s yes pointing anywhere but its own finish address is not followed', async () => {
    routes['POST /oauth/consent'] = () => json(200, { redirectTo: 'https://evil.example/oauth/finish?req=r&t=x' })
    await toReview()
    fireEvent.click(screen.getByRole('button', { name: 'CONTINUAR' }))
    await screen.findByRole('heading', { name: 'Revisa y acepta' })
    fireEvent.click(screen.getByRole('checkbox'))
    fireEvent.click(screen.getByRole('button', { name: 'CONECTAR CHATGPT' }))
    expect(await screen.findByText('No pudimos conectar. Intenta de nuevo.')).toBeTruthy()
    expect(screen.queryByRole('heading', { name: /ya está conectado/ })).toBeNull()
  })

  it('an old sign-in signs out and comes back here; a request that expired ends in «No pudimos conectar»', async () => {
    routes['POST /oauth/consent'] = () => json(401, { error: 'reauth_required' })
    await toReview()
    fireEvent.click(screen.getByRole('button', { name: 'CONTINUAR' }))
    await screen.findByRole('heading', { name: 'Revisa y acepta' })
    fireEvent.click(screen.getByRole('checkbox'))
    fireEvent.click(screen.getByRole('button', { name: 'CONECTAR CHATGPT' }))
    await waitFor(() => expect(authSvc.logout).toHaveBeenCalled())
    expect(returnUrl.set).toHaveBeenCalledWith('/app/conectar-ia')
  })

  it('Atrás keeps the other choices (the permissions stay lit)', async () => {
    await toReview()
    fireEvent.click(screen.getByRole('button', { name: 'ATRÁS' }))
    await screen.findByRole('heading', { name: 'Elige lo que ChatGPT puede hacer' })
    expect(screen.getByRole('button', { name: 'Publicaciones: Preparar' }).getAttribute('aria-pressed')).toBe('true')
  })
})

describe('an admin\'s «Toda la inmobiliaria»', () => {
  it('is offered but never pre-chosen: nothing is picked until she picks', async () => {
    routes['POST /oauth/options'] = (b) => json(200, b && b.accountKey ? { ...OPTIONS, account: detail({ accountKey: 'inm_x1', resources: { allKind: 'company', listings: [{ id: 'c1', title: 'Casa · Castilla', price: null, photoKey: null }], groups: [], truncated: false } }) } : OPTIONS)
    signedIn()
    renderPage()
    fireEvent.click(await screen.findByRole('radio', { name: /Sol del Norte/ }))
    fireEvent.click(screen.getByRole('button', { name: 'CONTINUAR' }))
    await screen.findByRole('heading', { name: /Elige lo que ChatGPT puede hacer/ })
    fireEvent.click(screen.getByRole('button', { name: 'Publicaciones: Ver' }))
    fireEvent.click(screen.getByRole('button', { name: 'CONTINUAR' }))
    await screen.findByRole('heading', { name: /¿Sobre qué propiedades\?/ })
    expect(screen.getByRole('radio', { name: /Toda la inmobiliaria/ }).getAttribute('aria-checked')).toBe('false')
    expect((screen.getByRole('button', { name: 'CONTINUAR' }) as HTMLButtonElement).disabled).toBe(true)
  })
})

describe('cancelling, and no', () => {
  it('Cancelar tells the AI no (access_denied) and the page says nothing was shared', async () => {
    signedIn()
    renderPage()
    await screen.findByRole('heading', { name: '¿Con qué cuenta conectas a ChatGPT?' })
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(await screen.findByRole('heading', { name: 'No conectaste a ChatGPT' })).toBeTruthy()
    expect(posts('consent')[0]!.body).toEqual({ req: REQ, decision: 'deny' })
    expect(screen.getByText('No compartimos nada con ChatGPT. Ya puedes cerrar esta página.')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'VUELVE A CHATGPT' }).getAttribute('href')).toContain('error=access_denied')
  })

  it('a no whose address is not the callback shown sends the person to the provider\'s own home instead', async () => {
    routes['POST /oauth/consent'] = () => json(200, { redirectTo: 'https://evil.example/cb?error=access_denied' })
    signedIn()
    renderPage()
    await screen.findByRole('heading', { name: '¿Con qué cuenta conectas a ChatGPT?' })
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    await screen.findByRole('heading', { name: 'No conectaste a ChatGPT' })
    expect(screen.getByRole('link', { name: 'VUELVE A CHATGPT' }).getAttribute('href')).toBe('https://chatgpt.com')
  })

  it('signed out, the X says nothing was shared without asking the server anything', async () => {
    renderPage()
    await screen.findByRole('heading', { name: 'ChatGPT quiere conectarse a Oqupa' })
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar la conexión' }))
    expect(await screen.findByRole('heading', { name: 'No conectaste a ChatGPT' })).toBeTruthy()
    expect(posts('consent')).toEqual([])
  })
})

describe('Tu IA pide un permiso más', () => {
  const MORE = {
    ...OPTIONS,
    reconsent: {
      accountKey: 'inm_x1', accountName: 'Sol del Norte', since: Date.parse('2026-12-04T15:00:00Z'), connectionId: 'aic_1', grantVersion: 2,
      had: { groups: { publicaciones: 'preparar', analitica: 'ver' }, resources: { scope: 'all', listingIds: [], groupIds: [] } },
      wants: { groups: { publicaciones: 'preparar', analitica: 'ver', explorar: 'ver' }, resources: { scope: 'all', listingIds: [], groupIds: [] } },
    },
  }

  it('lists what it already has and what it asks besides, with a new unticked box; no step bar', async () => {
    routes['POST /oauth/options'] = () => json(200, MORE)
    signedIn()
    renderPage()
    expect(await screen.findByRole('heading', { name: 'ChatGPT pide un permiso más' })).toBeTruthy()
    expect(screen.getByText('Sol del Norte · conectada desde el 4 de diciembre')).toBeTruthy()
    expect(screen.getByText('Ya tiene')).toBeTruthy()
    expect(screen.getByText('Pide además')).toBeTruthy()
    expect(screen.getByText('ChatGPT quiere explorar y guardar: ver. Lo que ya le diste no cambia.')).toBeTruthy()
    expect(screen.queryByRole('progressbar')).toBeNull()
    expect((screen.getByRole('checkbox') as HTMLInputElement).checked).toBe(false)
    expect((screen.getByRole('button', { name: 'PERMITIR' }) as HTMLButtonElement).disabled).toBe(true)
    expect(posts('consent')).toEqual([])
  })

  it('ticking and PERMITIR send the box and no grant of its own (the server carries the one she set)', async () => {
    routes['POST /oauth/options'] = () => json(200, MORE)
    signedIn()
    renderPage()
    await screen.findByRole('heading', { name: 'ChatGPT pide un permiso más' })
    fireEvent.click(screen.getByRole('checkbox'))
    fireEvent.click(screen.getByRole('button', { name: 'PERMITIR' }))
    expect(await screen.findByRole('heading', { name: 'ChatGPT ya está conectado' })).toBeTruthy()
    expect(posts('consent')[0]!.body).toEqual({ req: REQ, decision: 'allow', accountKey: 'inm_x1', accepted: true, reconsentOf: { id: 'aic_1', grantVersion: 2 } })
  })

  it('if she changed the connection elsewhere meanwhile, the server says so and the page loads again', async () => {
    routes['POST /oauth/options'] = () => json(200, MORE)
    routes['POST /oauth/consent'] = () => json(409, { error: 'options_changed' })
    const reload = vi.fn()
    vi.stubGlobal('location', { ...window.location, assign, reload })
    signedIn()
    renderPage()
    await screen.findByRole('heading', { name: 'ChatGPT pide un permiso más' })
    fireEvent.click(screen.getByRole('checkbox'))
    fireEvent.click(screen.getByRole('button', { name: 'PERMITIR' }))
    await waitFor(() => expect(reload).toHaveBeenCalled())
    expect(screen.queryByRole('heading', { name: /ya está conectado/ })).toBeNull()
  })

  it('AHORA NO answers the AI with a no and goes straight back', async () => {
    routes['POST /oauth/options'] = () => json(200, MORE)
    signedIn()
    renderPage()
    await screen.findByRole('heading', { name: 'ChatGPT pide un permiso más' })
    fireEvent.click(screen.getByRole('button', { name: 'AHORA NO' }))
    await waitFor(() => expect(assign).toHaveBeenCalled())
    expect(String(assign.mock.calls[0]![0])).toContain('error=access_denied')
    expect(posts('consent')[0]!.body).toEqual({ req: REQ, decision: 'deny' })
  })
})

describe('STU-S1 — the monthly outside-AI limit, offered right after the grant is accepted', () => {
  async function toConnect() {
    await toReview()
    fireEvent.click(screen.getByRole('button', { name: 'CONTINUAR' }))
    await screen.findByRole('heading', { name: 'Revisa y acepta' })
    fireEvent.click(screen.getByRole('checkbox'))
    fireEvent.click(screen.getByRole('button', { name: 'CONECTAR CHATGPT' }))
  }

  it('switch off: CONECTAR goes straight to the server, no limit step, nothing saved', async () => {
    await toConnect()
    await screen.findByRole('heading', { name: 'ChatGPT ya está conectado' })
    expect(studio.setAiLimit).not.toHaveBeenCalled()
  })

  it('switch on: «¿Cuánto puede gastar tu IA cada mes?» starts at 0 and nothing reaches the consent endpoint yet', async () => {
    studio.on = true
    await toConnect()
    expect(await screen.findByRole('heading', { name: '¿Cuánto puede gastar tu IA cada mes?' })).toBeTruthy()
    expect((screen.getByLabelText('Créditos al mes') as HTMLInputElement).value).toBe('0')
    expect(posts('consent')).toEqual([])
  })

  it('GUARDAR LÍMITE Y CONTINUAR saves the limit first, then sends the yes with the same grant and the box', async () => {
    studio.on = true
    await toConnect()
    fireEvent.click(await screen.findByRole('button', { name: '60' }))
    fireEvent.click(screen.getByRole('button', { name: 'GUARDAR LÍMITE Y CONTINUAR' }))
    expect(await screen.findByRole('heading', { name: 'ChatGPT ya está conectado' })).toBeTruthy()
    expect(studio.setAiLimit).toHaveBeenCalledWith('u1', 'u1', 60)
    expect(posts('consent')[0]!.body).toMatchObject({ decision: 'allow', accepted: true, accountKey: 'u1' })
  })

  it('a limit that could not be saved stops here: no yes is sent, the reason is shown', async () => {
    studio.on = true
    studio.setAiLimit.mockResolvedValueOnce({ ok: false, message: 'No pudimos guardar el límite. Intenta de nuevo.' })
    await toConnect()
    fireEvent.click(await screen.findByRole('button', { name: 'GUARDAR LÍMITE Y CONTINUAR' }))
    expect((await screen.findByRole('alert')).textContent).toMatch(/No pudimos guardar el límite/)
    expect(posts('consent')).toEqual([])
  })

  it('ATRÁS returns to the review (box still ticked); Cancelar tells the AI no and saves nothing', async () => {
    studio.on = true
    await toConnect()
    fireEvent.click(await screen.findByRole('button', { name: 'ATRÁS' }))
    expect(await screen.findByRole('heading', { name: 'Revisa y acepta' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'CONECTAR CHATGPT' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Cancelar' }))
    expect(await screen.findByRole('heading', { name: 'No conectaste a ChatGPT' })).toBeTruthy()
    expect(posts('consent')[0]!.body).toEqual({ req: REQ, decision: 'deny' })
    expect(studio.setAiLimit).not.toHaveBeenCalled()
  })
})

describe('words', () => {
  it('no screen mentions a payment as something an AI can do, and the legal paragraph is quoted as in block D', async () => {
    await toReview()
    fireEvent.click(screen.getByRole('button', { name: 'CONTINUAR' }))
    await screen.findByRole('heading', { name: 'Revisa y acepta' })
    const text = document.body.textContent ?? ''
    expect(text).toContain('Nunca podrá pagar, contratar, borrar tu cuenta ni enviar mensajes a nadie.')
    expect(text).toContain('ChatGPT es de otra empresa (OpenAI).')
    expect(text).toContain('autorizo a Oqupa a darle a ChatGPT acceso a los datos de esta cuenta que elegí, incluso fuera del Perú.')
    expect(within(document.body).getByText('Aceptación expresa')).toBeTruthy()
  })
})
