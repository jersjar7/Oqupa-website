// @vitest-environment jsdom
// IA-32 — Actividad de tu IA: the list with its filters, one row (before and after, Deshacer, restored, blocked, refused), the company view.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, within, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ActivityEvent } from '@/app/features/activity/lib/activityDisplay'

const h = vi.hoisted(() => ({
  rows: vi.fn(), approvals: vi.fn(), undo: vi.fn(), conns: vi.fn(), teamRows: vi.fn(), team: vi.fn(),
  sw: { aiConnections: true as boolean | 'loading', activityList: true as boolean | 'loading', papelera: true },
  auth: { firebaseUser: { uid: 'me' } as unknown, isInitialized: true },
  ctx: { kind: 'independent' } as Record<string, unknown>,
}))
vi.mock('@/app/features/activity/services/activityService', () => ({ fetchMyActivity: h.rows }))
vi.mock('../aiActivityService', () => ({ fetchTeamRows: h.teamRows }))
vi.mock('@/app/features/aiApprovals/approvalsService', () => ({ fetchApprovals: h.approvals, fetchApproval: vi.fn(), decideApproval: vi.fn() }))
vi.mock('@/app/features/activity/services/undoService', () => ({ undoActivityEvent: h.undo, newIdempotencyKey: () => 'key-1234567890123456' }))
vi.mock('@/app/features/aiConnections/aiConnectionsService', () => ({ listConnections: h.conns }))
vi.mock('@/app/features/inmobiliaria/services/membershipService', () => ({ readTeam: h.team, readMine: vi.fn(), call: vi.fn(), newIdempotencyKey: () => 'k', FAILED: 'x' }))
vi.mock('@/app/features/aiTeam/aiTeamService', () => ({ readTeamConnections: vi.fn().mockResolvedValue({ ok: true, value: { rows: [{ connectionId: 't1', memberName: 'Diego Ramírez', providerName: 'ChatGPT' }], policy: { maxMode: 'preparar', groups: null }, inmName: 'Sol del Norte' } }) }))
vi.mock('@/lib/capabilitySwitches', () => ({
  useCapabilitySwitchState: (n: string) => h.sw[n as 'aiConnections'],
  useCapabilitySwitch: (n: string) => h.sw[n as 'aiConnections'] === true,
}))
vi.mock('@/stores/authStore', () => ({ useAuthStore: (sel?: (s: unknown) => unknown) => (sel ? sel(h.auth) : h.auth) }))
vi.mock('@/app/features/account/accountContext', () => ({ useAccountContext: () => ({ on: true, ctx: h.ctx, settled: true, ready: true }) }))
vi.mock('@/app/features/ajustes/AjustesShell', () => ({ default: ({ children }: { children: React.ReactNode }) => <div data-testid="shell">{children}</div> }))
vi.mock('@/pages/NotFoundPage', () => ({ default: () => <div>PÁGINA NO ENCONTRADA</div> }))
vi.mock('@/app/features/activity/hooks/useMyActivity', async () => {
  const { useQuery } = await import('@tanstack/react-query')
  return {
    useMyActivity: (uid: string | null, enabled: boolean) => useQuery({ queryKey: ['activity', 'mine', uid], queryFn: () => h.rows(uid), enabled: enabled && !!uid, retry: false }),
    useListingNames: () => ({ l1: { label: 'Casa en Los Tallanes', found: true } }),
  }
})
vi.mock('@/app/features/aiApprovals/listingFacts', () => ({
  useListingFacts: (id: string | null | undefined) => ({ isLoading: false, data: id ? { label: 'Casa en Los Tallanes', place: 'Castilla', specsText: '3 dormitorios · 140 m²', photos: [], photoCount: 0, typeLine: '', priceText: '', sizeText: '', address: '', description: '', operation: '', status: 'active', statusLabel: '' } : null }),
}))

import { parseApproval } from '@/app/features/aiApprovals/approvalsModel'
import AiActivityPage from '../AiActivityPage'
import AiActivityDetailPage from '../AiActivityDetailPage'

const NOW = Date.now()
const row = (id: string, over: Partial<ActivityEvent> = {}): ActivityEvent => ({
  id, at: new Date(NOW - 60_000), actor: { kind: 'ai', uid: 'me', client: 'chatgpt' }, via: 'mcp', accountKey: 'me', command: 'listing.update',
  target: { kind: 'listing', id: 'l1' }, before: { description: 'Casa de dos pisos con tres dormitorios.', version: 2 }, after: { description: 'Casa de dos pisos en una urbanización tranquila.', version: 3 },
  result: 'applied', refusal: null, undo: { possible: true, until: new Date(NOW + 86_400_000) }, ...over,
})
const conn = { connectionId: 'c1', provider: 'chatgpt', providerName: 'ChatGPT', status: 'active', label: 'Activa', line: '', statusReason: null, statusUrl: null, account: 'personal', inmId: null, pausedBy: null, createdAtMs: 1, lastUsedAtMs: null, expiresAtMs: null, statusAtMs: null, finishByMs: null }

const at = (path: string, state?: unknown) => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, retryDelay: 0 } } })}>
    <MemoryRouter initialEntries={[{ pathname: path, state }]}>
      <Routes>
        <Route path="/ajustes/conexiones-ia/actividad" element={<AiActivityPage />} />
        <Route path="/ajustes/conexiones-ia/actividad/:id" element={<AiActivityDetailPage />} />
        <Route path="/ajustes/conexiones-ia/aprobaciones/:id" element={<div>APROBACIÓN</div>} />
        <Route path="/app/login" element={<div>ENTRAR</div>} />
      </Routes>
    </MemoryRouter>
  </QueryClientProvider>,
)

beforeEach(() => {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true }
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false }
  for (const f of [h.rows, h.approvals, h.undo, h.conns, h.teamRows, h.team]) f.mockReset()
  h.rows.mockResolvedValue([])
  h.approvals.mockResolvedValue([])
  h.conns.mockResolvedValue({ ok: true, value: [conn] })
  h.undo.mockResolvedValue({ ok: true })
  h.teamRows.mockResolvedValue([])
  h.team.mockResolvedValue({ ok: true, team: { members: [{ uid: 'u2', name: 'Diego Ramírez' }, { uid: 'me', name: 'Carla Zapata' }] } })
  h.sw = { aiConnections: true, activityList: true, papelera: true }
  h.auth = { firebaseUser: { uid: 'me' }, isInitialized: true }
  h.ctx = { kind: 'independent' }
})
afterEach(cleanup)

describe('who gets in', () => {
  it('either switch off: Página no encontrada', () => {
    h.sw.activityList = false
    at('/ajustes/conexiones-ia/actividad')
    expect(screen.getByText('PÁGINA NO ENCONTRADA')).toBeTruthy()
    expect(h.rows).not.toHaveBeenCalled()
  })
  it('signed out: to sign-in', () => {
    h.auth = { firebaseUser: null, isInitialized: true }
    at('/ajustes/conexiones-ia/actividad')
    expect(screen.getByText('ENTRAR')).toBeTruthy()
  })
})

describe('the list (w-ia-act-list, w-ia-act-filter)', () => {
  const rows = () => [
    row('e1'),
    row('e2', { at: new Date(NOW - 120_000), result: 'refused', refusal: { code: 'not_found', message: 'No encontramos esa propiedad en esta cuenta.' }, undo: null }),
    row('e3', { at: new Date(NOW - 180_000), command: 'listing.setStatus', after: { status: 'active', version: 4 }, before: { status: 'draft', version: 3 }, result: 'refused', refusal: { code: 'not_available', message: 'Esto no está disponible para esta cuenta.' }, undo: null }),
    row('e4', { at: new Date(NOW - 86_400_000 * 1.2), command: 'listing.setStatus', after: { status: 'sold', version: 5 }, before: { status: 'active', version: 4 }, undo: { possible: true, until: new Date(NOW + 1000), undoneByEventId: 'u9' } }),
    row('x1', { actor: { kind: 'person', uid: 'me', client: null }, command: 'listing.update' }),
  ]
  it('newest first, grouped by day, only what an AI did or asked; Deshacer where the server can; chips for the outcome', async () => {
    h.rows.mockResolvedValue(rows())
    at('/ajustes/conexiones-ia/actividad')
    expect(await screen.findByText('ChatGPT cambió la descripción')).toBeTruthy()
    expect(screen.getByText('Hecho por tu IA')).toBeTruthy()
    expect(screen.getByText('ChatGPT pidió una edición que no se hizo')).toBeTruthy()
    expect(screen.getByText('ChatGPT pidió algo que no se hizo')).toBeTruthy()
    expect(screen.getByText('RECHAZADA')).toBeTruthy()
    expect(screen.getByText('NO DISPONIBLE')).toBeTruthy()
    expect(screen.getByText('DESHECHO')).toBeTruthy()
    expect(screen.getAllByText(/^HOY · /)).toHaveLength(1)
    expect(screen.getAllByText(/ · \d+ DE /)).toHaveLength(2)
    expect(screen.getByRole('link', { name: 'Deshacer' }).getAttribute('href')).toBe('/ajustes/conexiones-ia/actividad/e1')
    expect(screen.queryByText(/x1/)).toBeNull()
  })
  it('a refused row says what the server said, never anything about another listing', async () => {
    h.rows.mockResolvedValue(rows())
    const { container } = at('/ajustes/conexiones-ia/actividad')
    await screen.findByText('ChatGPT cambió la descripción')
    expect(container.textContent).toContain('No encontramos esa propiedad en esta cuenta.')
    expect(container.textContent).not.toMatch(/otra inmobiliaria/i)
  })
  it('the filters: Cambios, Rechazadas, Esperan tu respuesta, and by connection', async () => {
    h.rows.mockResolvedValue([...rows(), row('w1', { result: 'pending_approval', undo: null, command: 'listing.setStatus', after: { status: 'active' } })])
    at('/ajustes/conexiones-ia/actividad')
    await screen.findByText('ChatGPT cambió la descripción')
    fireEvent.click(screen.getByRole('button', { name: 'Rechazadas' }))
    expect(screen.queryByText('ChatGPT cambió la descripción')).toBeNull()
    expect(screen.getByText('ChatGPT pidió una edición que no se hizo')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Esperan tu respuesta' }))
    expect(screen.getByText('ChatGPT pidió publicar una casa')).toBeTruthy()
    expect(screen.queryByText('ChatGPT pidió una edición que no se hizo')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Cambios' }))
    expect(screen.getByText('ChatGPT cambió la descripción')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Conexión'), { target: { value: 'Claude' } })
    expect(screen.getByText('No hay nada con este filtro.')).toBeTruthy()
  })
  it('empty, and a failed read with a way to try again', async () => {
    at('/ajustes/conexiones-ia/actividad')
    expect(await screen.findByText('Todavía no hay nada.')).toBeTruthy()
    cleanup()
    h.rows.mockRejectedValue(Object.assign(new Error('x'), { code: 'unavailable' }))
    at('/ajustes/conexiones-ia/actividad')
    expect(await screen.findByText('No pudimos cargar la actividad de tu IA.')).toBeTruthy()
  })
  it('the four tabs, with the count on Aprobaciones', async () => {
    h.approvals.mockResolvedValue([])
    at('/ajustes/conexiones-ia/actividad')
    await screen.findByText('Todavía no hay nada.')
    const nav = screen.getByRole('navigation', { name: 'Conexiones de IA' })
    expect(within(nav).getAllByRole('link').map((l) => l.textContent)).toEqual(['Conexiones', 'Aprobaciones', 'Actividad de tu IA', 'Papelera'])
    expect(within(nav).getByRole('link', { name: 'Actividad de tu IA' }).getAttribute('aria-current')).toBe('page')
  })
})

describe('one row (w-ia-act-detail, w-ia-act-undo, w-ia-act-undone, w-ia-act-undo-blocked)', () => {
  it('Antes → Ahora, who and how, and DESHACER asks first, then sends undo on this row', async () => {
    h.rows.mockResolvedValue([row('e1')])
    at('/ajustes/conexiones-ia/actividad/e1')
    expect(await screen.findByText('ChatGPT cambió la descripción')).toBeTruthy()
    expect(screen.getByText('Casa de dos pisos con tres dormitorios.')).toBeTruthy()
    expect(screen.getByText('Casa de dos pisos en una urbanización tranquila.')).toBeTruthy()
    expect(screen.getByText('ChatGPT, con tu conexión')).toBeTruthy()
    expect(screen.getByText('Publicaciones · Ejecutar')).toBeTruthy()
    expect(screen.getByText('Tu IA no puede borrar este registro.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'DESHACER' }))
    const dlg = await screen.findByRole('alertdialog')
    expect(h.undo).not.toHaveBeenCalled()
    expect(within(dlg).getByText('La descripción vuelve a como estaba antes de este cambio.')).toBeTruthy()
    fireEvent.click(within(dlg).getByRole('button', { name: 'DESHACER' }))
    await waitFor(() => expect(h.undo).toHaveBeenCalledWith({ eventId: 'e1', uid: 'me', idempotencyKey: 'key-1234567890123456' }))
  })
  it('the list\'s Deshacer opens the row with its confirm already asked', async () => {
    h.rows.mockResolvedValue([row('e1')])
    at('/ajustes/conexiones-ia/actividad/e1', { confirm: true })
    expect(await screen.findByRole('alertdialog')).toBeTruthy()
  })
  it('someone edited it afterwards: the server refuses with stale, and the page says «Ya no se puede deshacer» and keeps the button off', async () => {
    h.rows.mockResolvedValue([row('e1')])
    h.undo.mockResolvedValue({ ok: false, code: 'stale', message: 'No se puede deshacer: se editó después desde otro dispositivo.' })
    at('/ajustes/conexiones-ia/actividad/e1')
    fireEvent.click(await screen.findByRole('button', { name: 'DESHACER' }))
    const dlg = await screen.findByRole('alertdialog')
    fireEvent.click(within(dlg).getByRole('button', { name: 'DESHACER' }))
    expect(await screen.findByText('Ya no se puede deshacer')).toBeTruthy()
    expect(screen.getByText('No se puede deshacer: se editó después desde otro dispositivo.')).toBeTruthy()
    expect((screen.getByRole('button', { name: 'DESHACER' }) as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByRole('link', { name: 'EDITAR LA PUBLICACIÓN YO' }).getAttribute('href')).toBe('/app/listings/l1/edit')
  })
  it('a refusal that is not about the edit keeps the window open with the server\'s line', async () => {
    h.rows.mockResolvedValue([row('e1')])
    h.undo.mockResolvedValue({ ok: false, code: 'error', message: 'No pudimos deshacer el cambio. Vuelve a intentarlo.' })
    at('/ajustes/conexiones-ia/actividad/e1', { confirm: true })
    const dlg = await screen.findByRole('alertdialog')
    fireEvent.click(within(dlg).getByRole('button', { name: 'DESHACER' }))
    expect(await within(dlg).findByText('No pudimos deshacer el cambio. Vuelve a intentarlo.')).toBeTruthy()
  })
  it('already undone: «Cambio deshecho», «Ya deshecho» and nothing to press', async () => {
    h.rows.mockResolvedValue([
      row('e1', { undo: { possible: true, until: new Date(NOW + 1000), undoneByEventId: 'u1' } }),
      row('u1', { actor: { kind: 'person', uid: 'me', client: null }, command: 'undo', at: new Date(NOW - 600_000), undo: { possible: false, undoOfEventId: 'e1' } }),
    ])
    at('/ajustes/conexiones-ia/actividad/e1')
    expect(await screen.findByText('Cambio deshecho')).toBeTruthy()
    expect((screen.getByRole('button', { name: 'YA DESHECHO' }) as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByText('Deshacer fue una acción nueva. Tu IA puede volver a proponer un cambio.')).toBeTruthy()
  })
  it('a change she approved says who prepared it and when she approved', async () => {
    h.rows.mockResolvedValue([row('e2', { actor: { kind: 'person', uid: 'me', client: null }, via: 'web' })])
    const ts = (ms: number) => ({ toMillis: () => ms })
    h.approvals.mockResolvedValue([parseApproval('ap1', { status: 'approved', accountKey: 'me', requestedBy: { kind: 'ai', connectionId: 'c1' }, command: { command: 'listing.update', args: { description: 'x' } }, resultEventId: 'e2', createdAt: ts(NOW - 7_200_000), decidedAt: ts(NOW - 3_600_000) })])
    at('/ajustes/conexiones-ia/actividad/e2')
    expect(await screen.findByText('ChatGPT cambió la descripción')).toBeTruthy()
    expect(screen.getByText(/ChatGPT lo preparó a las .* y tú lo aprobaste a las /)).toBeTruthy()
    expect(screen.getByText('Publicaciones · Preparar')).toBeTruthy()
  })
  it('a refused request (w-ia-act-denied): the neutral line and «NO DISPONIBLE», nothing about another listing, nothing to undo', async () => {
    h.rows.mockResolvedValue([row('e3', { command: 'listing.setStatus', result: 'refused', refusal: { code: 'not_available', message: 'Esto no está disponible para esta cuenta.' }, undo: null, after: null })])
    at('/ajustes/conexiones-ia/actividad/e3')
    expect(await screen.findByText('Esto no está disponible para esta cuenta')).toBeTruthy()
    expect(screen.getByText('Eso le respondió Oqupa a ChatGPT. No se hizo nada y no se cobró nada.')).toBeTruthy()
    expect(screen.getByText('NO DISPONIBLE')).toBeTruthy()
    expect(screen.getByText('Una IA conectada no puede comprar ni pagar nada en Oqupa.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /DESHACER/ })).toBeNull()
  })
  it('a row that is not hers or does not exist is «No encontramos esa actividad»', async () => {
    h.rows.mockResolvedValue([row('e1')])
    at('/ajustes/conexiones-ia/actividad/nope')
    expect(await screen.findByText('No encontramos esa actividad.')).toBeTruthy()
  })
})

describe('the administradora\'s view (w-ia-act-admin)', () => {
  it('only an administradora has the toggle; the team view shows what she did to connections and what the team\'s AIs did, never a personal row', async () => {
    h.ctx = { kind: 'member', inmId: 'i1', inmName: 'Sol del Norte', role: 'admin' }
    h.teamRows.mockResolvedValue([
      row('t1', { at: new Date(NOW - 600_000), actor: { kind: 'person', uid: 'me', client: null }, command: 'aiConnection.teamPause', target: { kind: 'aiConnection', id: 't1' }, before: null, after: null }),
      row('t2', { at: new Date(NOW - 1_200_000), actor: { kind: 'ai', uid: 'u2', client: 'claude' }, result: 'refused', refusal: { code: 'not_found', message: 'No encontramos esa propiedad en esta cuenta.' }, undo: null }),
    ])
    at('/ajustes/conexiones-ia/actividad')
    await screen.findByText('Todavía no hay nada.')
    fireEvent.click(screen.getByRole('button', { name: 'Sol del Norte' }))
    expect(await screen.findByText('Pausaste la conexión de Diego Ramírez')).toBeTruthy()
    expect(screen.getByText('Hecho por la IA de tu equipo')).toBeTruthy()
    expect(screen.getByText('Ves lo que hicieron en Sol del Norte. No ves la actividad personal de nadie.')).toBeTruthy()
    expect(screen.getByText('Claude pidió una edición que no se hizo')).toBeTruthy()
    expect(screen.getByText('Aprobaciones no aparece aquí con número: cada persona aprueba solo lo que pidió su propia IA.')).toBeTruthy()
  })
  it('an asesor or an independent has no toggle', async () => {
    h.ctx = { kind: 'member', inmId: 'i1', inmName: 'Sol del Norte', role: 'asesor' }
    at('/ajustes/conexiones-ia/actividad')
    await screen.findByText('Todavía no hay nada.')
    expect(screen.queryByRole('button', { name: 'Sol del Norte' })).toBeNull()
  })
})
