// @vitest-environment jsdom
// IA-30 — Aprobaciones: the list (waiting first, then what was decided), and one approval in each drawn state.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, within, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

const h = vi.hoisted(() => ({
  spend: vi.fn(), list: vi.fn(), one: vi.fn(), decide: vi.fn(), many: vi.fn(), undo: vi.fn(), conns: vi.fn(),
  sw: { aiConnections: true as boolean | 'loading', activityList: true, papelera: true } as Record<string, boolean | 'loading'>,
  listingStatus: 'active',
  ctx: { kind: 'independent' } as Record<string, unknown>,
  auth: { firebaseUser: { uid: 'me' } as unknown, isInitialized: true },
}))
vi.mock('@/app/features/studioVideo/studioVideoApi', async (orig) => ({ ...(await orig<typeof import('@/app/features/studioVideo/studioVideoApi')>()), spendList: (...a: unknown[]) => h.spend(...a) }))
vi.mock('../approvalsService', () => ({ fetchApprovals: h.list, fetchApproval: h.one, decideApproval: h.decide, approveMany: h.many, newIdempotencyKey: () => 'key-1234567890123456' }))
vi.mock('@/app/features/activity/services/undoService', () => ({ undoActivityEvent: h.undo, newIdempotencyKey: () => 'key-1234567890123456' }))
vi.mock('@/app/features/aiConnections/aiConnectionsService', () => ({ listConnections: h.conns }))
vi.mock('@/lib/capabilitySwitches', () => ({
  useCapabilitySwitchState: (n: string) => h.sw[n as 'aiConnections'],
  useCapabilitySwitch: (n: string) => h.sw[n as 'aiConnections'] === true,
}))
vi.mock('@/stores/authStore', () => ({ useAuthStore: (sel?: (s: unknown) => unknown) => (sel ? sel(h.auth) : h.auth) }))
vi.mock('@/app/features/account/accountContext', () => ({ useAccountContext: () => ({ on: true, ctx: h.ctx, settled: true, ready: true }) }))
vi.mock('@/app/features/ajustes/AjustesShell', () => ({ default: ({ children }: { children: React.ReactNode }) => <div data-testid="shell">{children}</div> }))
vi.mock('@/pages/NotFoundPage', () => ({ default: () => <div>PÁGINA NO ENCONTRADA</div> }))
vi.mock('@/app/features/activity/hooks/useMyActivity', () => ({ useListingNames: () => ({ l1: { label: 'Casa en Castilla', found: true }, l2: { label: 'Departamento en Piura', found: true } }) }))
vi.mock('../listingFacts', () => ({
  useListingFacts: (id: string | null | undefined) => ({ isLoading: false, data: id ? {
    label: 'Casa en Castilla', typeLine: 'Casa en venta', priceText: 'US$ 120,000', sizeText: '3 dormitorios · 2 baños · 150 m²', specsText: '3 dormitorios · 2 baños · 150 m²',
    address: 'Calle Los Cedros 214, Castilla', place: 'Castilla', photoCount: 6, photos: ['a'], description: 'Casa de dos pisos.', operation: 'Venta', status: h.listingStatus, statusLabel: '',
  } : null }),
}))

import ApprovalsPage from '../ApprovalsPage'
import ApprovalDetailPage from '../ApprovalDetailPage'
import ApprovalBulkPage from '../ApprovalBulkPage'
import { parseApproval } from '../approvalsModel'

const NOW = Date.now()
const ts = (ms: number) => ({ toMillis: () => ms })
const mk = (id: string, over: Record<string, unknown> = {}) => parseApproval(id, {
  status: 'pending', accountKey: 'me', listingId: 'l1', requestedBy: { kind: 'ai', uid: 'me', connectionId: 'c1' },
  command: { command: 'listing.setStatus', args: { status: 'active' }, target: { kind: 'listing', id: 'l1' }, expectedVersion: 3 },
  preview: { fields: ['status'], before: { status: 'draft' }, after: { status: 'active' } },
  createdAt: ts(NOW - 3_600_000), expiresAt: ts(NOW + 23 * 3_600_000), decidedAt: null, resultEventId: null, ...over,
})!
const conn = (over: Record<string, unknown> = {}) => ({
  connectionId: 'c1', provider: 'chatgpt', providerName: 'ChatGPT', status: 'active', label: 'Activa', line: '', statusReason: null, statusUrl: null,
  account: 'personal', inmId: null, pausedBy: null, createdAtMs: 1, lastUsedAtMs: null, expiresAtMs: null, statusAtMs: null, finishByMs: null, ...over,
})

const at = (path: string) => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, retryDelay: 0 } } })}>
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/ajustes/conexiones-ia/aprobaciones" element={<ApprovalsPage />} />
        <Route path="/ajustes/conexiones-ia/aprobaciones/juntos" element={<ApprovalBulkPage />} />
        <Route path="/ajustes/conexiones-ia/aprobaciones/:id" element={<ApprovalDetailPage />} />
        <Route path="/app/login" element={<div>ENTRAR</div>} />
      </Routes>
    </MemoryRouter>
  </QueryClientProvider>,
)

beforeEach(() => {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true }
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false }
  for (const f of [h.spend, h.list, h.one, h.decide, h.many, h.undo, h.conns]) f.mockReset()
  h.many.mockResolvedValue({ ok: true })
  h.conns.mockResolvedValue({ ok: true, value: [conn()] })
  h.list.mockResolvedValue([])
  h.decide.mockResolvedValue({ ok: true })
  h.undo.mockResolvedValue({ ok: true })
  h.sw = { aiConnections: true, activityList: true, papelera: true }
  h.listingStatus = 'active'
  h.ctx = { kind: 'independent' }
  h.auth = { firebaseUser: { uid: 'me' }, isInitialized: true }
})
afterEach(cleanup)

describe('who gets in', () => {
  it('switch off: Página no encontrada and nothing is read', () => {
    h.sw.aiConnections = false
    at('/ajustes/conexiones-ia/aprobaciones')
    expect(screen.getByText('PÁGINA NO ENCONTRADA')).toBeTruthy()
    expect(h.list).not.toHaveBeenCalled()
  })
  it('signed out: to sign-in', () => {
    h.auth = { firebaseUser: null, isInitialized: true }
    at('/ajustes/conexiones-ia/aprobaciones')
    expect(screen.getByText('ENTRAR')).toBeTruthy()
  })
})

describe('the list (w-ia-ap-list)', () => {
  it('waiting ones first with REVISAR and when they expire; the count on the tab; what was decided under «Antes»', async () => {
    h.list.mockResolvedValue([
      mk('a1'),
      mk('a2', { command: { command: 'listing.update', args: { price: { amount: 340000, currency: 'PEN' } }, target: { kind: 'listing', id: 'l2' } }, listingId: 'l2', preview: { before: { price: { amount: 350000, currency: 'PEN' } }, after: { price: { amount: 340000, currency: 'PEN' } } } }),
      mk('a3', { status: 'approved', decidedAt: ts(NOW - 1_800_000), command: { command: 'listing.update', args: { description: 'x' }, target: { kind: 'listing', id: 'l1' } } }),
      mk('a4', { status: 'expired', expiresAt: ts(NOW - 600_000) }),
    ])
    at('/ajustes/conexiones-ia/aprobaciones')
    expect((await screen.findAllByText('Publicar casa en Castilla')).length).toBeGreaterThan(0)
    expect(screen.getByText('ESPERAN TU APROBACIÓN · 2')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Aprobaciones · 2' })).toBeTruthy()
    expect(screen.getAllByRole('link', { name: 'REVISAR' })).toHaveLength(2)
    expect(screen.getByText('Cambiar el precio de departamento en Piura')).toBeTruthy()
    expect(screen.getAllByText('Espera tu sí:')).toHaveLength(2)
    expect(screen.getByText('Lo que apruebas queda en Actividad, con Deshacer.')).toBeTruthy()
    expect(screen.getByText('ANTES')).toBeTruthy()
    expect(screen.getByText('APROBADA')).toBeTruthy()
    expect(screen.getByText('VENCIÓ')).toBeTruthy()
    expect(screen.getAllByRole('link', { name: 'REVISAR' })[0]!.getAttribute('href')).toBe('/ajustes/conexiones-ia/aprobaciones/a1')
  })
  it('a request whose connection is paused or gone is not «waiting for you»: it goes to Antes as En pausa / Permiso retirado', async () => {
    h.conns.mockResolvedValue({ ok: true, value: [conn({ status: 'paused', label: 'En pausa' })] })
    h.list.mockResolvedValue([mk('a1'), mk('a2', { requestedBy: { kind: 'ai', connectionId: 'gone' } })])
    at('/ajustes/conexiones-ia/aprobaciones')
    expect(await screen.findByText('EN PAUSA')).toBeTruthy()
    expect(screen.getByText('PERMISO RETIRADO')).toBeTruthy()
    expect(screen.getByText('ESPERAN TU APROBACIÓN · 0')).toBeTruthy()
    expect(screen.queryByRole('link', { name: 'REVISAR' })).toBeNull()
    expect(screen.getByText('No hay nada esperando tu aprobación.')).toBeTruthy()
  })
  it('a failed read says so and offers to try again; the rules not on yet say it is not available yet', async () => {
    h.list.mockRejectedValue(Object.assign(new Error('x'), { code: 'unavailable' }))
    at('/ajustes/conexiones-ia/aprobaciones')
    expect(await screen.findByText('No pudimos cargar tus aprobaciones.')).toBeTruthy()
    cleanup()
    h.list.mockRejectedValue(Object.assign(new Error('x'), { code: 'permission-denied' }))
    at('/ajustes/conexiones-ia/aprobaciones')
    expect(await screen.findByText('Las aprobaciones todavía no están disponibles.')).toBeTruthy()
  })
  it('no paid thing, no money word, anywhere', async () => {
    h.list.mockResolvedValue([mk('a1')])
    const { container } = at('/ajustes/conexiones-ia/aprobaciones')
    await screen.findByText('Publicar casa en Castilla')
    expect(container.textContent).not.toMatch(/Destacar|Stripe|pagar|cobr|plan\b/i)
  })
})

describe('one approval to publish (w-ia-ap-publish)', () => {
  it('shows exactly what will be published, who asked, why it waits, and APROBAR Y PUBLICAR / RECHAZAR', async () => {
    h.one.mockResolvedValue(mk('a1'))
    at('/ajustes/conexiones-ia/aprobaciones/a1')
    expect(await screen.findByText('ChatGPT quiere publicar una casa')).toBeTruthy()
    expect(screen.getByText('ASÍ SE VERÁ EN OQUPA')).toBeTruthy()
    expect(screen.getAllByText('US$ 120,000').length).toBeGreaterThan(0)
    expect(screen.getByText('Calle Los Cedros 214, Castilla')).toBeTruthy()
    expect(screen.getByText('6 fotos')).toBeTruthy()
    expect(screen.getByText('Publica algo que todos verán')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'APROBAR Y PUBLICAR' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'RECHAZAR' })).toBeTruthy()
    expect(screen.getByText(/Se publica tal como lo ves; si algo cambia, tendrá que pedirlo de nuevo/)).toBeTruthy()
  })
  it('APROBAR sends approval.approve for that approval, once, with one key; the page re-reads', async () => {
    h.one.mockResolvedValue(mk('a1'))
    at('/ajustes/conexiones-ia/aprobaciones/a1')
    fireEvent.click(await screen.findByRole('button', { name: 'APROBAR Y PUBLICAR' }))
    fireEvent.click(screen.getByRole('button', { name: 'APROBANDO…' }))
    await waitFor(() => expect(h.decide).toHaveBeenCalledTimes(1))
    expect(h.decide).toHaveBeenCalledWith('me', 'a1', 'approve', 'key-1234567890123456')
    await waitFor(() => expect(h.one.mock.calls.length).toBeGreaterThan(1))
  })
  it('a server refusal is shown as its own line and the buttons stay for the server\'s answer', async () => {
    h.one.mockResolvedValue(mk('a1'))
    h.decide.mockResolvedValue({ ok: false, code: 'stale', message: 'Esto cambió desde que se pidió. Ya no se puede aprobar.' })
    at('/ajustes/conexiones-ia/aprobaciones/a1')
    fireEvent.click(await screen.findByRole('button', { name: 'APROBAR Y PUBLICAR' }))
    expect(await screen.findByText('Esto cambió desde que se pidió. Ya no se puede aprobar.')).toBeTruthy()
  })
  it('RECHAZAR sends approval.reject', async () => {
    h.one.mockResolvedValue(mk('a1'))
    at('/ajustes/conexiones-ia/aprobaciones/a1')
    fireEvent.click(await screen.findByRole('button', { name: 'RECHAZAR' }))
    await waitFor(() => expect(h.decide).toHaveBeenCalledWith('me', 'a1', 'reject', 'key-1234567890123456'))
  })
  it('someone else\'s or a missing approval is «No encontramos esa aprobación»', async () => {
    h.one.mockResolvedValue(null)
    at('/ajustes/conexiones-ia/aprobaciones/zz')
    expect(await screen.findByText('No encontramos esa aprobación.')).toBeTruthy()
  })
})

describe('the other drawn states', () => {
  it('Cambió (w-ia-ap-stale): the banner says nothing was applied and APROBAR is off; Rechazar stays', async () => {
    h.one.mockResolvedValue(mk('a1', { status: 'stale', staleReason: 'changed' }))
    at('/ajustes/conexiones-ia/aprobaciones/a1')
    expect(await screen.findByText('La publicación cambió desde que tu IA lo pidió')).toBeTruthy()
    expect(screen.getByText('No se aplicó ningún cambio.')).toBeTruthy()
    expect((screen.getByRole('button', { name: 'APROBAR Y PUBLICAR' }) as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByRole('button', { name: 'RECHAZAR' })).toBeTruthy()
    expect(screen.getByText('ChatGPT quería publicar una casa')).toBeTruthy()
  })
  it('a price edited by hand: Hoy → Después table is not shown as approvable; the stale price request cannot be approved', async () => {
    h.one.mockResolvedValue(mk('p1', {
      status: 'stale', command: { command: 'listing.update', args: { price: { amount: 340000, currency: 'PEN' } }, target: { kind: 'listing', id: 'l1' } },
      preview: { before: { price: { amount: 350000, currency: 'PEN' } }, after: { price: { amount: 340000, currency: 'PEN' } } },
    }))
    at('/ajustes/conexiones-ia/aprobaciones/p1')
    expect(await screen.findByText('S/. 350,000')).toBeTruthy()
    expect(screen.getByText('S/. 340,000')).toBeTruthy()
    expect((screen.getByRole('button', { name: 'APROBAR' }) as HTMLButtonElement).disabled).toBe(true)
  })
  it('Venció (w-ia-ap-expired): nothing was done, CERRAR, no approve button at all', async () => {
    h.one.mockResolvedValue(mk('a1', { status: 'expired', expiresAt: ts(NOW - 600_000) }))
    at('/ajustes/conexiones-ia/aprobaciones/a1')
    expect(await screen.findByText('Esta solicitud venció')).toBeTruthy()
    expect(screen.getByText('Pasó el tiempo para aprobarla, así que no se hizo nada.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'CERRAR' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: /APROBAR/ })).toBeNull()
    expect(screen.getByText('Tu IA puede volver a pedirla. Mientras tanto no se hizo nada.')).toBeTruthy()
  })
  it('a waiting request past its time reads Venció and cannot be approved even before the sweep marks it', async () => {
    h.one.mockResolvedValue(mk('a1', { expiresAt: ts(NOW - 1000) }))
    at('/ajustes/conexiones-ia/aprobaciones/a1')
    expect(await screen.findByText('Esta solicitud venció')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /APROBAR/ })).toBeNull()
  })
  it('En pausa and Permiso retirado cannot be decided', async () => {
    h.conns.mockResolvedValue({ ok: true, value: [conn({ status: 'paused', label: 'En pausa' })] })
    h.one.mockResolvedValue(mk('a1'))
    at('/ajustes/conexiones-ia/aprobaciones/a1')
    expect(await screen.findByText('La conexión está en pausa')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /APROBAR/ })).toBeNull()
  })
  it('a request kind the page cannot show in full (a visit, a report) is never approved blind: APROBAR is off, RECHAZAR stays', async () => {
    h.one.mockResolvedValue(mk('v1', { command: { command: 'visit.book', args: { slot: 1 }, target: { kind: 'visit', id: 'x' } }, listingId: null, preview: {} }))
    at('/ajustes/conexiones-ia/aprobaciones/v1')
    expect(await screen.findByText('Esto todavía no se puede revisar desde la web. Puedes rechazarlo.')).toBeTruthy()
    expect((screen.getByRole('button', { name: 'APROBAR' }) as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByRole('button', { name: 'RECHAZAR' })).toBeTruthy()
  })
  it('after Deshacer the listing is no longer on the air: the page does not keep saying Publicada', async () => {
    h.listingStatus = 'draft'
    h.one.mockResolvedValue(mk('a1', { status: 'approved', decidedAt: ts(NOW - 600_000), resultEventId: 'ev9' }))
    at('/ajustes/conexiones-ia/aprobaciones/a1')
    expect(await screen.findByText('Deshecho')).toBeTruthy()
    expect(screen.queryByText('Publicada')).toBeNull()
    expect(screen.queryByRole('button', { name: 'DESHACER' })).toBeNull()
  })
  it('Publicada (w-ia-ap-done): the banner, VER LA PUBLICACIÓN and DESHACER, which sends undo on the change\'s own row after asking', async () => {
    h.one.mockResolvedValue(mk('a1', { status: 'approved', decidedAt: ts(NOW - 600_000), resultEventId: 'ev9' }))
    at('/ajustes/conexiones-ia/aprobaciones/a1')
    expect(await screen.findByText('ChatGPT publicó una casa')).toBeTruthy()
    expect(screen.getByText('Publicada')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'VER LA PUBLICACIÓN' }).getAttribute('href')).toBe('/property/l1')
    fireEvent.click(screen.getByRole('button', { name: 'DESHACER' }))
    const dlg = await screen.findByRole('alertdialog')
    expect(h.undo).not.toHaveBeenCalled()
    fireEvent.click(within(dlg).getByRole('button', { name: 'DESHACER' }))
    await waitFor(() => expect(h.undo).toHaveBeenCalledWith({ eventId: 'ev9', uid: 'me', idempotencyKey: 'key-1234567890123456' }))
  })
})


describe('an asesor of an inmobiliaria (IA-30b)', () => {
  it('her list asks for the approvals on the company listings she handles too, and one of them is decided on the company account', async () => {
    h.ctx = { kind: 'member', inmId: 'inm1', inmName: 'Sol del Norte', logoKey: null, role: 'asesor' }
    h.list.mockResolvedValue([mk('c1', { accountKey: 'inm_inm1', inmId: 'inm1', uid: 'me' })])
    h.one.mockResolvedValue(mk('c1', { accountKey: 'inm_inm1', inmId: 'inm1', uid: 'me' }))
    at('/ajustes/conexiones-ia/aprobaciones')
    expect(await screen.findAllByText('Publicar casa en Castilla')).toBeTruthy()
    expect(h.list).toHaveBeenCalledWith('me', 'inm1')
    cleanup()
    at('/ajustes/conexiones-ia/aprobaciones/c1')
    fireEvent.click(await screen.findByRole('button', { name: 'RECHAZAR' }))
    await waitFor(() => expect(h.decide).toHaveBeenCalledWith('me', 'c1', 'reject', 'key-1234567890123456', 'inm_inm1'))
  })
  it('a person with no inmobiliaria asks only for her own', async () => {
    h.list.mockResolvedValue([])
    at('/ajustes/conexiones-ia/aprobaciones')
    await screen.findByText('No hay nada esperando tu aprobación.')
    expect(h.list).toHaveBeenCalledWith('me')
  })
})

describe('several changes asked together (IA-30b, w-ia-ap-bulk)', () => {
  const price = (id: string, listing: string, from: number, to: number, over: Record<string, unknown> = {}) => mk(id, {
    listingId: listing,
    command: { command: 'listing.update', args: { price: { amount: to, currency: 'PEN' } }, target: { kind: 'listing', id: listing }, expectedVersion: 3 },
    preview: { before: { price: { amount: from, currency: 'PEN' } }, after: { price: { amount: to, currency: 'PEN' } } },
    createdAt: ts(NOW - 3_600_000 + Number(id.slice(1)) * 10_000), ...over,
  })
  const four = () => [price('p1', 'l1', 350000, 339500), price('p2', 'l2', 300000, 291000), price('p3', 'l3', 280000, 271600), price('p4', 'l4', 250000, 242500)]
  const ADDR = '/ajustes/conexiones-ia/aprobaciones/juntos?ids=p1,p2,p3,p4'

  it('the list shows one row for the four, with one REVISAR to the page that holds them together', async () => {
    h.list.mockResolvedValue(four())
    at('/ajustes/conexiones-ia/aprobaciones')
    expect(await screen.findByText('Cambiar 4 precios')).toBeTruthy()
    expect(screen.getByText('Se aplican todos juntos o ninguno')).toBeTruthy()
    const links = screen.getAllByRole('link', { name: 'REVISAR' })
    expect(links).toHaveLength(1)
    expect(links[0]!.getAttribute('href')).toBe(ADDR)
    expect(screen.queryByText(/Cambiar el precio de/)).toBeNull()
  })
  it('the page lists each change as Hoy → Después and APROBAR LOS 4 CAMBIOS sends ONE command with the four ids and one key', async () => {
    h.list.mockResolvedValue(four())
    at(ADDR)
    expect(await screen.findByText('ChatGPT quiere cambiar 4 precios')).toBeTruthy()
    expect(screen.getByText('Se aplican todos juntos o ninguno.')).toBeTruthy()
    expect(screen.getByText('S/. 350,000')).toBeTruthy()
    expect(screen.getByText('S/. 242,500')).toBeTruthy()
    expect(screen.getByText('Cada cambio quedará en Actividad, con Deshacer.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'APROBAR LOS 4 CAMBIOS' }))
    fireEvent.click(screen.queryByRole('button', { name: 'APROBANDO…' }) ?? document.body)
    await waitFor(() => expect(h.many).toHaveBeenCalledTimes(1))
    expect(h.many.mock.calls[0]![1]).toEqual(['p1', 'p2', 'p3', 'p4'])
    expect(h.decide).not.toHaveBeenCalled()
  })
  it('a refusal from the server is shown in its words and nothing is claimed as done', async () => {
    h.list.mockResolvedValue(four())
    h.many.mockResolvedValue({ ok: false, code: 'stale', message: 'Esto cambió desde que se pidió. Ya no se puede aprobar.' })
    at(ADDR)
    fireEvent.click(await screen.findByRole('button', { name: 'APROBAR LOS 4 CAMBIOS' }))
    expect(await screen.findByText('Esto cambió desde que se pidió. Ya no se puede aprobar.')).toBeTruthy()
    expect(screen.queryByText('4 cambios aprobados.')).toBeNull()
  })
  it('if one of the four changed, APROBAR is off for all, the row is marked and nothing is sent (w-ia-ap-stale)', async () => {
    h.list.mockResolvedValue([...four().slice(0, 2), price('p3', 'l3', 280000, 271600, { status: 'stale', staleReason: 'changed' }), four()[3]!])
    at(ADDR)
    expect(await screen.findByText('Una de las publicaciones cambió desde que tu IA lo pidió')).toBeTruthy()
    cleanup()
    // When the listing that changed has a name, the notice says which one.
    h.list.mockResolvedValue([price('p1', 'l1', 350000, 339500, { status: 'stale', staleReason: 'changed' }), ...four().slice(1)])
    at(ADDR)
    expect(await screen.findByText('Casa en Castilla cambió desde que tu IA lo pidió')).toBeTruthy()
    cleanup()
    h.list.mockResolvedValue([...four().slice(0, 2), price('p3', 'l3', 280000, 271600, { status: 'stale', staleReason: 'changed' }), four()[3]!])
    at(ADDR)
    await screen.findByText('Una de las publicaciones cambió desde que tu IA lo pidió')
    expect(screen.getByText('No se aplicó ningún cambio.')).toBeTruthy()
    expect((screen.getByRole('button', { name: 'APROBAR LOS 4 CAMBIOS' }) as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByText('No se puede aprobar. Tu IA puede volver a pedirlo.')).toBeTruthy()
    expect(h.many).not.toHaveBeenCalled()
  })
  it('RECHAZAR TODOS rejects each one', async () => {
    h.list.mockResolvedValue(four())
    at(ADDR)
    fireEvent.click(await screen.findByRole('button', { name: 'RECHAZAR TODOS' }))
    await waitFor(() => expect(h.decide).toHaveBeenCalledTimes(4))
    expect(h.decide.mock.calls.map((c) => c[1])).toEqual(['p1', 'p2', 'p3', 'p4'])
    expect(h.decide.mock.calls.every((c) => c[2] === 'reject')).toBe(true)
  })
  it('a publication asked at the same time never joins the group: it keeps its own page', async () => {
    h.list.mockResolvedValue([...four(), mk('pub', { createdAt: ts(NOW - 3_600_000 + 5_000) })])
    at('/ajustes/conexiones-ia/aprobaciones')
    expect(await screen.findByText('Cambiar 4 precios')).toBeTruthy()
    expect(screen.getByText('Publicar casa en Castilla')).toBeTruthy()
    expect(screen.getAllByRole('link', { name: 'REVISAR' })).toHaveLength(2)
  })
  it('an address that names a request with a second change inside is refused: it is never approved blind', async () => {
    const two = price('p2', 'l2', 300000, 291000, { preview: { before: { price: { amount: 300000, currency: 'PEN' }, description: 'a' }, after: { price: { amount: 291000, currency: 'PEN' }, description: 'b' } } })
    h.list.mockResolvedValue([price('p1', 'l1', 350000, 339500), two])
    at('/ajustes/conexiones-ia/aprobaciones/juntos?ids=p1,p2')
    expect(await screen.findByText('No encontramos estos cambios.')).toBeTruthy()
    expect(h.many).not.toHaveBeenCalled()
  })
  it('a bad address, a missing change or one id alone is «No encontramos estos cambios», and nothing is sent', async () => {
    h.list.mockResolvedValue(four())
    for (const ids of ['p1', 'p1,p1', 'p1,../x', 'p1,zz']) {
      at(`/ajustes/conexiones-ia/aprobaciones/juntos?ids=${ids}`)
      expect(await screen.findByText('No encontramos estos cambios.')).toBeTruthy()
      cleanup()
    }
    expect(h.many).not.toHaveBeenCalled()
  })
})


// STU-SPEND-APPROVAL (2026-12-25): an asesor's request to create a video waits in the administrator's Aprobaciones.
describe('Aprobaciones: a member\'s video request (STU-SPEND-APPROVAL)', () => {
  const view = { quoteId: 'q_1', state: 'pending', projectId: 'p1', requestedBy: { uid: 'ana', name: 'Diego Ríos' }, credits: 42, balance: 300, expiresAt: NOW + 60 * 3_600_000, createdAt: NOW - 3_600_000, decidedAt: null, jobId: null, video: null }
  const admin = () => { h.sw = { ...h.sw, estudioIA: true, estudioAutoVideo: true, estudioCredits: true }; h.ctx = { kind: 'member', inmId: 'x', inmName: 'Sol del Norte', logoKey: null, role: 'admin' } }
  it('the request is a row of the waiting list, with the count, and REVISAR opens it', async () => {
    admin()
    h.spend.mockResolvedValue({ ok: true, requests: [view] })
    at('/ajustes/conexiones-ia/aprobaciones')
    expect(await screen.findByText('Diego Ríos quiere crear un video')).toBeTruthy()
    expect(screen.getByText('ESPERA TU APROBACIÓN · 1')).toBeTruthy()
    expect(screen.queryByText('No hay nada esperando tu aprobación.')).toBeNull()
    expect(screen.getByRole('link', { name: 'REVISAR' }).getAttribute('href')).toBe('/ajustes/conexiones-ia/aprobaciones/video/q_1')
    expect(h.spend).toHaveBeenCalledWith({ accountKey: 'inm_x', uid: 'me' })
  })
  it('an asesor (not an administrator) never asks for it, and with none waiting the page is as before', async () => {
    admin()
    h.ctx = { kind: 'member', inmId: 'x', inmName: 'Sol del Norte', logoKey: null, role: 'asesor' }
    at('/ajustes/conexiones-ia/aprobaciones')
    expect(await screen.findByText('No hay nada esperando tu aprobación.')).toBeTruthy()
    expect(h.spend).not.toHaveBeenCalled()
  })
})
