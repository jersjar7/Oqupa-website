// @vitest-environment jsdom
// F-03b — the plain Actividad list. Behind the website switch `activityList`
// (off on production: missing = off). Shows the person's own rows: who,
// through what, which listing, what changed, when, result. Deshacer (F-05)
// (F-05) is a DESHACER button on rows that can be undone.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import type { ActivityEvent } from '../../lib/activityDisplay'

const state = vi.hoisted(() => ({
  switchState: true as boolean | 'loading',
  meta: null as unknown,
  query: { data: undefined as unknown, isLoading: false, error: null as unknown, refetch: vi.fn() },
  names: {} as Record<string, { label: string; found: boolean }>,
  account: { on: false, ctx: null as unknown, settled: true, ready: true },
}))
vi.mock('@/lib/capabilitySwitches', () => ({ useCapabilitySwitchState: () => state.switchState }))
vi.mock('@/app/components/shell/pageMetaContext', () => ({ useSetPageMeta: (m: unknown) => { state.meta = m } }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: (sel: (s: unknown) => unknown) => sel({ firebaseUser: { uid: 'me' } }) }))
const undo = vi.hoisted(() => ({ fn: vi.fn(), keys: 0 }))
vi.mock('../../services/undoService', () => ({
  undoActivityEvent: (...a: unknown[]) => undo.fn(...a),
  newIdempotencyKey: () => `key-0000000000000${++undo.keys}`,
}))
vi.mock('@/app/features/account/accountContext', () => ({ useAccountContext: () => state.account }))
vi.mock('../../company/CompanyActivity', () => ({ default: (p: { inmName: string; role: string }) => <div>EMPRESA {p.inmName} {p.role}</div> }))
vi.mock('@/hooks/useMediaQuery', () => ({ useIsDesktop: () => false }))
vi.mock('../../hooks/useMyActivity', () => ({
  useMyActivity: () => state.query,
  useListingNames: () => state.names,
}))

import ActivityPage from '../ActivityPage'

const event = (over: Partial<ActivityEvent> = {}): ActivityEvent => ({
  id: 'ev1',
  at: new Date('2026-12-11T20:45:00Z'),
  actor: { kind: 'person', uid: 'me', client: null },
  via: 'web',
  command: 'listing.update',
  target: { kind: 'listing', id: 'L1' },
  before: { version: 3, description: 'Casa amplia' },
  after: { version: 4, description: 'Casa amplia con jardín' },
  result: 'applied',
  accountKey: 'me',
  refusal: null,
  undo: { possible: false },
  ...over,
})

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={['/app/actividad']}>
      <Routes>
        <Route path="/app/actividad" element={<ActivityPage />} />
        <Route path="/app" element={<div>PANEL</div>} />
      </Routes>
    </MemoryRouter>,
  )

beforeEach(() => {
  state.switchState = true
  state.account = { on: false, ctx: null, settled: true, ready: true }
  state.query = { data: [], isLoading: false, error: null, refetch: vi.fn() }
  state.names = {}
  undo.fn.mockReset()
})

describe('ActivityPage', () => {
  it('switch off: the page does not exist — back to the panel', () => {
    state.switchState = false
    renderPage()
    expect(screen.getByText('PANEL')).toBeTruthy()
  })

  it('switch still loading: neither the list nor a redirect', () => {
    state.switchState = 'loading'
    renderPage()
    expect(screen.queryByText('PANEL')).toBeNull()
    expect(screen.getByRole('status', { name: 'Cargando' })).toBeTruthy()
  })

  it('titles itself "Actividad" in the panel', () => {
    renderPage()
    expect(state.meta).toMatchObject({ title: 'Actividad' })
  })

  it('empty: says what will appear here', () => {
    renderPage()
    expect(screen.getByRole('heading', { name: 'Aún no hay actividad' })).toBeTruthy()
  })

  it('rules refuse (flag off): says it is not available yet, not "check your internet"', () => {
    state.query = { data: undefined, isLoading: false, error: Object.assign(new Error('x'), { code: 'permission-denied' }), refetch: vi.fn() }
    renderPage()
    expect(screen.getByRole('heading', { name: 'Tu actividad todavía no está disponible' })).toBeTruthy()
  })

  it('a missing index (failed-precondition) also says not available yet, not "check your internet"', () => {
    state.query = { data: undefined, isLoading: false, error: Object.assign(new Error('x'), { code: 'failed-precondition' }), refetch: vi.fn() }
    renderPage()
    expect(screen.getByRole('heading', { name: 'Tu actividad todavía no está disponible' })).toBeTruthy()
  })

  it('a hidden description says it changed without showing it', () => {
    state.query.data = [event({ before: { version: 1, description: '[oculto]' }, after: { version: 2, description: '[oculto]' } })]
    renderPage()
    expect(screen.getByText('Cambió. No se muestra porque la ubicación de esta publicación está oculta.')).toBeTruthy()
    expect(screen.queryByText('[oculto]')).toBeNull()
  })

  it('a website edit that re-copied the contact block shows no "Otro dato" and no location reason', () => {
    state.query.data = [event({
      via: 'legacy_app',
      before: { version: 10, contactInfo: '[oculto]', description: 'Casa real' },
      after: { version: 11, contactInfo: '[oculto]', description: 'Casa falsa' },
    })]
    renderPage()
    expect(screen.queryByText('Otro dato')).toBeNull()
    expect(screen.queryByText(/ubicación de esta publicación está oculta/)).toBeNull()
    expect(screen.getByText('Casa falsa')).toBeTruthy()
  })

  it('a hidden phone says it is hidden to protect the contact details', () => {
    state.query.data = [event({ before: { version: 1, whatsappPhoneNumber: '[oculto]' }, after: { version: 2, whatsappPhoneNumber: '[oculto]' } })]
    renderPage()
    expect(screen.getByText('Cambió. No se muestra para proteger los datos de contacto.')).toBeTruthy()
    expect(screen.queryByText(/ubicación/)).toBeNull()
  })

  it('a refused row is titled as an attempt', () => {
    state.query.data = [event({ result: 'refused', refusal: { code: 'stale', message: 'x' }, before: null, after: null })]
    renderPage()
    expect(screen.getByRole('heading', { name: 'Intento de editar la publicación' })).toBeTruthy()
  })

  it('a failed read offers REINTENTAR', () => {
    state.query = { data: undefined, isLoading: false, error: new Error('offline'), refetch: vi.fn() }
    renderPage()
    screen.getByRole('button', { name: /reintentar/i }).click()
    expect(state.query.refetch).toHaveBeenCalled()
  })

  it('a row says who, through what, which listing, what changed, when and the result', () => {
    state.query.data = [event()]
    state.names = { L1: { label: 'Casa en Castilla', found: true } }
    renderPage()
    expect(screen.getByText('Publicación editada')).toBeTruthy()
    expect(screen.getByText('Tú · desde la web')).toBeTruthy()
    const link = screen.getByRole('link', { name: 'Casa en Castilla' })
    expect(link.getAttribute('href')).toBe('/property/L1')
    expect(screen.getByText('Descripción')).toBeTruthy()
    expect(screen.getByText('Casa amplia')).toBeTruthy()
    expect(screen.getByText('Casa amplia con jardín')).toBeTruthy()
    expect(screen.getByText(/11 de diciembre de 2026/)).toBeTruthy()
    expect(screen.getByText('Hecho')).toBeTruthy()
  })

  it('a refused row shows its reason', () => {
    state.query.data = [event({ result: 'refused', refusal: { code: 'stale', message: 'Alguien cambió esto mientras lo editabas. Vuelve a abrirlo.' }, before: null, after: null })]
    renderPage()
    expect(screen.getByText('No se hizo')).toBeTruthy()
    expect(screen.getByText('Alguien cambió esto mientras lo editabas. Vuelve a abrirlo.')).toBeTruthy()
  })

  it('a listing that no longer exists is named, not linked', () => {
    state.query.data = [event()]
    state.names = { L1: { label: 'Publicación que ya no existe', found: false } }
    renderPage()
    expect(screen.getByText('Publicación que ya no existe')).toBeTruthy()
    expect(screen.queryByRole('link', { name: 'Publicación que ya no existe' })).toBeNull()
  })

  it('DESHACER only on rows that can be undone: not on refused, already-undone, expired or other kinds', () => {
    const until = new Date('2099-01-01T00:00:00Z')
    state.query.data = [
      event({ id: 'ok', undo: { possible: true, until } }),
      event({ id: 'refused', result: 'refused', refusal: { code: 'stale', message: 'x' }, undo: { possible: true, until } }),
      event({ id: 'undone', undo: { possible: false, until, undoneByEventId: 'ev9' } }),
      event({ id: 'expired', undo: { possible: true, until: new Date('2020-01-01T00:00:00Z') } }),
      event({ id: 'status', command: 'listing.setStatus', undo: { possible: true, until } }),
      event({ id: 'never', undo: { possible: false } }),
    ]
    renderPage()
    expect(screen.getAllByRole('button', { name: /deshacer/i })).toHaveLength(1)
    expect(document.querySelectorAll('[data-undo-slot]').length).toBe(6)
    expect(within(document.querySelector('[data-undo-slot="ok"]') as HTMLElement).getByRole('button', { name: /deshacer/i })).toBeTruthy()
    expect(screen.getByText('Deshecho')).toBeTruthy()
  })

  const undoable = () => event({ id: 'ev1', undo: { possible: true, until: new Date('2099-01-01T00:00:00Z') } })
  const openDialog = () => {
    fireEvent.click(screen.getByRole('button', { name: /deshacer/i }))
    return screen.getByRole('alertdialog')
  }

  it('DESHACER asks first, in the site\'s confirm window; Cancelar changes nothing', () => {
    state.query.data = [undoable()]
    renderPage()
    const dialog = openDialog()
    expect(within(dialog).getByRole('heading', { name: '¿Deshacer este cambio?' })).toBeTruthy()
    expect(within(dialog).getByText('La descripción vuelve a como estaba antes de este cambio.')).toBeTruthy()
    fireEvent.click(within(dialog).getByRole('button', { name: /cancelar/i }))
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(undo.fn).not.toHaveBeenCalled()
  })

  it('confirmed: calls undo for that row as me, says it is done and refreshes the list', async () => {
    undo.fn.mockResolvedValue({ ok: true })
    state.query.data = [undoable()]
    renderPage()
    const dialog = openDialog()
    fireEvent.click(within(dialog).getByRole('button', { name: /deshacer/i }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(undo.fn).toHaveBeenCalledWith(expect.objectContaining({ eventId: 'ev1', uid: 'me' }))
    expect(screen.getByText('Cambio deshecho.')).toBeTruthy()
    expect(state.query.refetch).toHaveBeenCalled()
  })

  it('refused: the window stays open with the server\'s Spanish reason; closing it refreshes and the button goes', async () => {
    undo.fn.mockResolvedValue({ ok: false, code: 'stale', message: 'No se puede deshacer: se editó después desde otro dispositivo.' })
    state.query.data = [undoable()]
    renderPage()
    const dialog = openDialog()
    fireEvent.click(within(dialog).getByRole('button', { name: /deshacer/i }))
    expect(await within(dialog).findByText('No se puede deshacer: se editó después desde otro dispositivo.')).toBeTruthy()
    fireEvent.click(within(dialog).getByRole('button', { name: /cancelar/i }))
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(state.query.refetch).toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: /deshacer/i })).toBeNull()
  })

  it('a failure that may pass (network) keeps the button, and a second try reuses the same request key', async () => {
    undo.fn.mockResolvedValueOnce({ ok: false, code: 'error', message: 'No pudimos deshacer el cambio. Vuelve a intentarlo.' })
    undo.fn.mockResolvedValueOnce({ ok: true })
    state.query.data = [undoable()]
    renderPage()
    const dialog = openDialog()
    fireEvent.click(within(dialog).getByRole('button', { name: /deshacer/i }))
    expect(await within(dialog).findByText('No pudimos deshacer el cambio. Vuelve a intentarlo.')).toBeTruthy()
    fireEvent.click(within(dialog).getByRole('button', { name: /deshacer/i }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    const [first, second] = undo.fn.mock.calls.map((c) => (c[0] as { idempotencyKey: string }).idempotencyKey)
    expect(first).toBe(second)
  })

  it('a failure that may have reached the server: closing the window still reads the list again', async () => {
    undo.fn.mockResolvedValue({ ok: false, code: 'error', message: 'No pudimos deshacer el cambio. Vuelve a intentarlo.' })
    state.query.data = [undoable()]
    renderPage()
    const dialog = openDialog()
    fireEvent.click(within(dialog).getByRole('button', { name: /deshacer/i }))
    await within(dialog).findByText('No pudimos deshacer el cambio. Vuelve a intentarlo.')
    fireEvent.click(within(dialog).getByRole('button', { name: /cancelar/i }))
    expect(state.query.refetch).toHaveBeenCalled()
  })

  it('a double tap sends one request', async () => {
    let finish: (v: unknown) => void = () => {}
    undo.fn.mockReturnValue(new Promise((r) => { finish = r }))
    state.query.data = [undoable()]
    renderPage()
    const dialog = openDialog()
    const confirm = within(dialog).getByRole('button', { name: /deshacer/i })
    fireEvent.click(confirm)
    fireEvent.click(confirm)
    finish({ ok: true })
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(undo.fn).toHaveBeenCalledTimes(1)
  })

  it("the owner's change seen by the asesor has no DESHACER (the server would refuse it)", () => {
    state.query.data = [event({ accountKey: 'owner', actor: { kind: 'person', uid: 'owner', client: null }, undo: { possible: true, until: new Date('2099-01-01T00:00:00Z') } })]
    renderPage()
    expect(screen.queryByRole('button', { name: /deshacer/i })).toBeNull()
  })

  it('the command door switched off (not_available): the button goes for this visit, it will not pass on a retry', async () => {
    undo.fn.mockResolvedValue({ ok: false, code: 'not_available', message: 'Esto todavía no está disponible.' })
    state.query.data = [undoable()]
    renderPage()
    const dialog = openDialog()
    fireEvent.click(within(dialog).getByRole('button', { name: /deshacer/i }))
    await within(dialog).findByText('Esto todavía no está disponible.')
    fireEvent.click(within(dialog).getByRole('button', { name: /cancelar/i }))
    expect(screen.queryByRole('button', { name: /deshacer/i })).toBeNull()
  })
})

describe('ACT-CO — a member of an inmobiliaria', () => {
  it('sees the company Actividad, not the personal list', () => {
    state.account = { on: true, ctx: { kind: 'member', inmId: 'inmA', inmName: 'Sol del Norte', logoKey: null, role: 'asesor' }, settled: true, ready: true }
    renderPage()
    expect(screen.getByText('EMPRESA Sol del Norte asesor')).toBeTruthy()
    expect(screen.queryByText('Aún no hay actividad')).toBeNull()
  })
  it('a person who is not a member, or whose membership could not be read, keeps the personal list', () => {
    state.account = { on: true, ctx: { kind: 'person' }, settled: true, ready: true }
    renderPage()
    expect(screen.getByText('Aún no hay actividad')).toBeTruthy()
  })
  it('waits for the answer rather than flashing the wrong list', () => {
    state.account = { on: true, ctx: null, settled: false, ready: false }
    renderPage()
    expect(screen.queryByText('Aún no hay actividad')).toBeNull()
    expect(screen.queryByText(/EMPRESA/)).toBeNull()
  })
})
