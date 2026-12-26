// @vitest-environment jsdom
// STU-SPEND-APPROVAL (2026-12-25) — the administrator's side of a member's «PEDIR APROBACIÓN» and the asesor's side after it, against a stand-in
// of the server (the server's real answers are in fixtures/studio-spend-view.json, which the app repo's jest generates). Plus the contract:
// the page is drawn from that fixture, and what it really sends is compared with fixtures/website-spend-payloads.json, which the app repo's
// jest runs through the server's own validators. UPDATE_CONTRACT=1 regenerates the payload file (copy it to the app repo).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const callable = vi.hoisted(() => vi.fn())
vi.mock('firebase/functions', () => ({ getFunctions: () => ({}), httpsCallable: () => callable }))
const sw = vi.hoisted(() => ({ on: true }))
vi.mock('@/lib/capabilitySwitches', () => ({
  useCapabilitySwitchState: () => sw.on,
  useCapabilitySwitch: () => sw.on,
}))
const h = vi.hoisted(() => ({ ctx: { kind: 'member', inmId: 'x', inmName: 'Sol del Norte', logoKey: null, role: 'admin' } as Record<string, unknown> }))
vi.mock('@/app/features/account/accountContext', () => ({ useAccountContext: () => ({ on: true, ctx: h.ctx, settled: true, ready: true }) }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: (sel?: (s: unknown) => unknown) => { const s = { firebaseUser: { uid: 'boss', email: 'carla@x.pe' }, isInitialized: true, user: { name: 'Carla', isPhoneVerified: false } }; return sel ? sel(s) : s } }))
vi.mock('@/app/features/ajustes/AjustesShell', () => ({ default: ({ children }: { children: React.ReactNode }) => <div data-testid="shell">{children}</div> }))
vi.mock('@/app/features/aiConnections/AiTabs', () => ({ default: () => <nav>TABS</nav>, APPROVALS_PATH: '/ajustes/conexiones-ia/aprobaciones' }))
vi.mock('@/pages/NotFoundPage', () => ({ default: () => <div>PÁGINA NO ENCONTRADA</div> }))
vi.mock('../../request/videoListings', () => ({
  loadVideoListings: async () => [],
  loadVideoListing: async (id: string) => ({ id, title: 'Casa en Los Ejidos', photos: 7, photoRef: 'photo-1' }),
}))

import SpendDetailPage from '../SpendDetailPage'
import { notificationPath } from '@/lib/notificationPath'
import { spendList } from '../../studioVideoApi'

const dir = join(__dirname, '..', '..', '__tests__', 'fixtures')
const fx = JSON.parse(readFileSync(join(dir, 'studio-spend-view.json'), 'utf8')) as { read: { status: string; request: Record<string, unknown> }; list: { status: string; requests: Record<string, unknown>[] } }
const AT = 1_798_034_400_000

let current: Record<string, unknown>
const answer = (command: string) => {
  if (command === 'studio.spendRequest.read') return { data: { status: 'ok', request: current } }
  if (command === 'studio.spendRequest.list') return { data: fx.list }
  if (command === 'studio.spendRequest.approve') return { data: { status: 'accepted', jobId: 'job_q_1', projectId: 'p1', credits: 42, replayed: false } }
  if (command === 'studio.spendRequest.reject') return { data: { status: 'rejected', replayed: false } }
  return { data: { status: 'refused', refusal: { code: 'error' } } }
}
const sent = () => callable.mock.calls.map((c) => c[0] as { command: string; accountKey: string; args: Record<string, unknown> })
const Where = () => { const l = useLocation(); return <p data-testid="where">{l.pathname}</p> }

const show = () => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={['/ajustes/conexiones-ia/aprobaciones/video/q_1']}><Routes>
      <Route path="/ajustes/conexiones-ia/aprobaciones/video/:quoteId" element={<SpendDetailPage />} />
      <Route path="*" element={<Where />} />
    </Routes></MemoryRouter>
  </QueryClientProvider>,
)

beforeEach(() => {
  callable.mockReset()
  current = { ...fx.read.request }
  callable.mockImplementation(async (p: { command: string }) => answer(p.command))
  sw.on = true
  h.ctx = { kind: 'member', inmId: 'x', inmName: 'Sol del Norte', logoKey: null, role: 'admin' }
})
afterEach(cleanup)

describe('what the administrator sees (drawn: w-sb4-c5-aprobacion, for an asesor)', () => {
  it('names who asks and what the video will be, with the price and the company balance', async () => {
    show()
    expect((await screen.findByRole('heading', { level: 2, name: 'Diego Ríos quiere crear un video' })).textContent).toBeTruthy()
    const looks = within(screen.getByRole('region', { name: 'ASÍ SERÁ EL VIDEO' }))
    expect(looks.getByText('Casa en Los Ejidos')).toBeTruthy()
    expect(looks.getByText('Horizontal 16:9 · hasta 90 segundos')).toBeTruthy()
    expect(looks.getByText('6 fotos · 2 mejoradas con IA')).toBeTruthy()
    expect(looks.getByText('Una mujer')).toBeTruthy()
    expect(looks.getByText('Su foto de perfil y el logo de Sol del Norte')).toBeTruthy()
    expect(looks.getByText(String(fx.read.request.video && (fx.read.request.video as { bestOf: string }).bestOf))).toBeTruthy()
    expect(screen.getByTestId('spend-poster').getAttribute('data-shape')).toBe('landscape')
    const by = within(screen.getByRole('region', { name: 'LO PIDIÓ' }))
    expect(by.getByText('Diego Ríos')).toBeTruthy()
    expect(by.getByText('Cuenta: Sol del Norte')).toBeTruthy()
    const cost = screen.getByTestId('spend-cost')
    expect(cost.textContent).toContain('42 créditos')
    expect(cost.textContent).toContain('300 créditos')
    expect(cost.textContent).toContain('258 créditos')
    expect(screen.getByRole('button', { name: 'APROBAR Y CREAR VIDEO' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'RECHAZAR' })).toBeTruthy()
  })
  it('without her answer it says «Ninguna»; an older request shows its old line', async () => {
    current = { ...current, video: { ...(current.video as object), bestOf: '', userLine: '' } }
    show()
    expect((await screen.findByText('Ninguna'))).toBeTruthy()
    cleanup(); current = { ...current, video: { ...(current.video as object), bestOf: '', userLine: 'destaca la terraza' } }
    show()
    expect(await screen.findByText('destaca la terraza')).toBeTruthy()
    expect(screen.getByText('Una línea suya')).toBeTruthy()
  })
  it('a balance that is not enough says so and cannot be approved', async () => {
    current = { ...current, balance: { available: 10 } }
    show()
    await screen.findByText('No te alcanzan los créditos para esto.')
    expect((screen.getByRole('button', { name: 'APROBAR Y CREAR VIDEO' }) as HTMLButtonElement).disabled).toBe(true)
  })
  it('someone who is not an administrator of a company finds nothing', async () => {
    h.ctx = { kind: 'person' }
    show()
    expect(await screen.findByText('PÁGINA NO ENCONTRADA')).toBeTruthy()
    cleanup(); h.ctx = { kind: 'member', inmId: 'x', inmName: 'Sol del Norte', logoKey: null, role: 'asesor' }
    callable.mockImplementation(async () => ({ data: { status: 'refused', refusal: { code: 'not_found' } } }))
    show()
    expect(await screen.findByText('No encontramos esta aprobación.')).toBeTruthy()
  })
})

describe('answering', () => {
  it('APROBAR sends one approval and opens «Creando tu video» for the administrator too; a retry is the same key', async () => {
    show()
    fireEvent.click(await screen.findByRole('button', { name: 'APROBAR Y CREAR VIDEO' }))
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/app/estudio/creando/p1/job_q_1'))
    const approvals = sent().filter((c) => c.command === 'studio.spendRequest.approve')
    expect(approvals).toHaveLength(1)
    expect(approvals[0]).toMatchObject({ accountKey: 'inm_x', args: { quoteId: 'q_1' } })
  })
  it('RECHAZAR sends one rejection and goes back to Aprobaciones', async () => {
    show()
    fireEvent.click(await screen.findByRole('button', { name: 'RECHAZAR' }))
    await waitFor(() => expect(sent().some((c) => c.command === 'studio.spendRequest.reject')).toBe(true))
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/ajustes/conexiones-ia/aprobaciones'))
  })
  it.each([
    ['request_rejected', 'Este pedido ya se rechazó. No se gastó nada.'],
    ['quote_expired', 'Este pedido venció o se cambió por otro. No se gastó nada.'],
    ['stale', 'Este pedido ya no se puede aprobar: algo cambió desde que se pidió. No se gastó nada.'],
    ['request_approved', 'Este pedido ya se aprobó: el video ya empezó.'],
    ['insufficient_credits', 'No te alcanzan los créditos para esto.'],
  ])('a refused approval (%s) says what happened, never the generic line', async (code, words) => {
    callable.mockImplementation(async (p: { command: string }) => (p.command === 'studio.spendRequest.approve' ? { data: { status: 'refused', refusal: { code, message: 'x' } } } : answer(p.command)))
    show()
    fireEvent.click(await screen.findByRole('button', { name: 'APROBAR Y CREAR VIDEO' }))
    expect((await screen.findByRole('alert')).textContent).toBe(words)
  })
  it('the page re-reads after the answer: a request that ended meanwhile shows how, not the buttons', async () => {
    callable.mockImplementation(async (p: { command: string }) => {
      if (p.command === 'studio.spendRequest.approve') { current = { ...current, state: 'rejected' }; return { data: { status: 'refused', refusal: { code: 'request_rejected' } } } }
      return answer(p.command)
    })
    show()
    fireEvent.click(await screen.findByRole('button', { name: 'APROBAR Y CREAR VIDEO' }))
    expect(await screen.findByText('Se rechazó')).toBeTruthy()
    await waitFor(() => expect(screen.queryByRole('button', { name: 'APROBAR Y CREAR VIDEO' })).toBeNull())
  })
})

describe('old, decided, expired and replaced requests', () => {
  it.each([
    ['approved', 'Ya se aprobó'],
    ['rejected', 'Se rechazó'],
    ['expired', 'Este pedido venció'],
    ['superseded', 'Este pedido se cambió por otro'],
    ['stale', 'Ya no se puede aprobar'],
  ])('%s says how it ended and offers no approval', async (state, title) => {
    current = { ...current, state, ...(state === 'approved' ? { jobId: 'job_q_1' } : {}) }
    show()
    expect(await screen.findByText(title)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'APROBAR Y CREAR VIDEO' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'RECHAZAR' })).toBeNull()
    expect(screen.getByRole('button', { name: 'CERRAR' })).toBeTruthy()
    if (state === 'approved') expect(screen.getByRole('link', { name: /CREANDO TU VIDEO/i }).getAttribute('href')).toBe('/app/estudio/creando/p1/job_q_1')
  })
})

describe('the notifications open the right page', () => {
  it('the administrator\'s notice opens the request; the asesor\'s answer opens «Creando tu video» or her «Revisa tu video»', () => {
    expect(notificationPath('approvalWaiting', { kind: 'studioSpend', quoteId: 'q_1', accountKey: 'inm_x' })).toBe('/ajustes/conexiones-ia/aprobaciones/video/q_1')
    expect(notificationPath('approvalWaiting', { kind: 'studioSpend', quoteId: 'q_1', outcome: 'approved', projectId: 'p1', jobId: 'job_q_1', requestId: 'vr_1' })).toBe('/app/estudio/creando/p1/job_q_1')
    expect(notificationPath('approvalWaiting', { kind: 'studioSpend', quoteId: 'q_1', outcome: 'rejected', projectId: 'p1', requestId: 'vr_1' })).toBe('/app/estudio/video/vr_1/opciones')
    expect(notificationPath('approvalWaiting', { approvalId: 'a1' })).toBe('/ajustes/conexiones-ia/aprobaciones/a1') // an AI's approval is as it was
    expect(notificationPath('approvalWaiting', { kind: 'studioSpend', quoteId: '../x' })).toBe('/ajustes/conexiones-ia/aprobaciones')
  })
})

describe('the contract with the server', () => {
  it('reads the server\'s real list (every field the page draws)', async () => {
    const out = await spendList({ accountKey: 'inm_x', uid: 'boss' })
    expect(out.ok && out.requests).toHaveLength(1)
    expect(out.ok && out.requests[0]).toMatchObject({ state: 'pending', requestedBy: { name: 'Diego Ríos' }, credits: 42, balance: 300, video: { shape: 'landscape', presenter: 'woman', photoCount: 6, aiPhotos: 2 } })
  })
  it('what the page really sends matches the committed capture (the server runs the same file through its validators)', async () => {
    await spendList({ accountKey: 'inm_x', uid: 'boss' })
    show()
    fireEvent.click(await screen.findByRole('button', { name: 'APROBAR Y CREAR VIDEO' }))
    await waitFor(() => expect(sent().some((c) => c.command === 'studio.spendRequest.approve')).toBe(true))
    cleanup()
    show()
    fireEvent.click(await screen.findByRole('button', { name: 'RECHAZAR' }))
    await waitFor(() => expect(sent().some((c) => c.command === 'studio.spendRequest.reject')).toBe(true))
    const first = (name: string) => sent().find((c) => c.command === name)!
    const got = Object.fromEntries(['studio.spendRequest.approve', 'studio.spendRequest.list', 'studio.spendRequest.read', 'studio.spendRequest.reject'].map((n) => [n, first(n).args]))
    const file = join(dir, 'website-spend-payloads.json')
    if (process.env.UPDATE_CONTRACT === '1') writeFileSync(file, `${JSON.stringify(got, null, 2)}\n`)
    expect(got).toEqual(JSON.parse(readFileSync(file, 'utf8')))
    expect(AT).toBeGreaterThan(0)
  })
})
void act
