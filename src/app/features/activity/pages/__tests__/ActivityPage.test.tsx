// @vitest-environment jsdom
// F-03b — the plain Actividad list. Behind the website switch `activityList`
// (off on production: missing = off). Shows the person's own rows: who,
// through what, which listing, what changed, when, result. Deshacer (F-05)
// has a marked slot and no button yet.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import type { ActivityEvent } from '../../lib/activityDisplay'

const state = vi.hoisted(() => ({
  switchState: true as boolean | 'loading',
  meta: null as unknown,
  query: { data: undefined as unknown, isLoading: false, error: null as unknown, refetch: vi.fn() },
  names: {} as Record<string, { label: string; found: boolean }>,
}))
vi.mock('@/lib/capabilitySwitches', () => ({ useCapabilitySwitchState: () => state.switchState }))
vi.mock('@/app/components/shell/pageMetaContext', () => ({ useSetPageMeta: (m: unknown) => { state.meta = m } }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: (sel: (s: unknown) => unknown) => sel({ firebaseUser: { uid: 'me' } }) }))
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
  state.query = { data: [], isLoading: false, error: null, refetch: vi.fn() }
  state.names = {}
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

  it('every row carries the Deshacer slot (F-05), with no button yet', () => {
    state.query.data = [event(), event({ id: 'ev2' })]
    renderPage()
    expect(document.querySelectorAll('[data-undo-slot]').length).toBe(2)
    expect(screen.queryByRole('button', { name: /deshacer/i })).toBeNull()
  })
})
