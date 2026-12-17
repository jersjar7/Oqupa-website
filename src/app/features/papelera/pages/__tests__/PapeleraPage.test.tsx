// @vitest-environment jsdom
// F-06 on the website — Papelera (concept w-ia-act-trash, w-ia-act-trash-restore).
// The person's own entries, newest first, each with Restaurar, which asks
// "¿Restaurar …?" / "Vuelve a Mis propiedades desactivada; …" and sends
// listing.restore. Behind the `papelera` switch (off on production).
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import type { TrashEntry } from '../../lib/trashDisplay'

const state = vi.hoisted(() => ({
  switchState: true as boolean | 'loading',
  meta: null as unknown,
  query: { data: undefined as unknown, isLoading: false, error: null as unknown, refetch: vi.fn() },
}))
vi.mock('@/lib/capabilitySwitches', () => ({ useCapabilitySwitchState: () => state.switchState }))
vi.mock('@/app/components/shell/pageMetaContext', () => ({ useSetPageMeta: (m: unknown) => { state.meta = m } }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: (sel: (s: unknown) => unknown) => sel({ firebaseUser: { uid: 'me' } }) }))
vi.mock('@/hooks/useMediaQuery', () => ({ useIsDesktop: () => true }))
const qc = vi.hoisted(() => ({ invalidateQueries: vi.fn(() => Promise.resolve()) }))
vi.mock('@tanstack/react-query', () => ({ useQueryClient: () => qc }))
vi.mock('../../hooks/useMyTrash', () => ({ useMyTrash: () => state.query }))
const svc = vi.hoisted(() => ({ restore: vi.fn(), keys: 0 }))
vi.mock('../../services/papeleraService', () => ({
  restoreTrashEntry: (...a: unknown[]) => svc.restore(...a),
  newIdempotencyKey: () => `key-00000000000000${++svc.keys}`,
}))
vi.mock('@/lib/imageUrl', () => ({ thumbnail: (k: string) => `https://img/${k}` }))

import PapeleraPage from '../PapeleraPage'

const FUTURE = new Date(Date.now() + 20 * 86400000)
const entry = (over: Partial<TrashEntry> = {}): TrashEntry => ({
  id: 'listing_1793645641209_rtg8c8i_1',
  state: 'kept',
  restorable: true,
  deletedAt: new Date(Date.now() - 86400000),
  purgeAt: FUTURE,
  removedByMe: true,
  requestedBy: null,
  propertyType: 'casa',
  distrito: 'Castilla',
  photo: 'k1',
  price: { amount: 96000, currency: 'USD' },
  ...over,
})

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={['/app/papelera']}>
      <Routes>
        <Route path="/app/papelera" element={<PapeleraPage />} />
        <Route path="/app/listings" element={<div>MIS PROPIEDADES</div>} />
      </Routes>
    </MemoryRouter>,
  )

beforeEach(() => {
  state.switchState = true
  state.query = { data: [], isLoading: false, error: null, refetch: vi.fn() }
  svc.restore.mockReset()
  qc.invalidateQueries.mockClear()
})

describe('PapeleraPage', () => {
  it('switch off: no page — back to Mis propiedades', () => {
    state.switchState = false
    renderPage()
    expect(screen.getByText('MIS PROPIEDADES')).toBeTruthy()
  })

  it('switch loading: neither the list nor a redirect', () => {
    state.switchState = 'loading'
    renderPage()
    expect(screen.queryByText('MIS PROPIEDADES')).toBeNull()
    expect(screen.getByRole('status', { name: 'Cargando' })).toBeTruthy()
  })

  it('titles itself Papelera; the concept\'s line sits above the list', () => {
    state.query.data = [entry()]
    renderPage()
    expect(state.meta).toEqual({ title: 'Papelera' })
    expect(screen.getByText('Lo que se quitó se puede recuperar durante 30 días.')).toBeTruthy()
  })

  it('empty: says so, with the way back', () => {
    renderPage()
    expect(screen.getByText('Tu papelera está vacía')).toBeTruthy()
    expect(screen.getByRole('link', { name: /Mis propiedades/ })).toBeTruthy()
  })

  // ALN-05 (w-papelera-empty): the page's line stays on top, and the empty
  // state says what Papelera is for, in the drawn words.
  it('ALN-05: empty keeps the page\'s line, and says where removed listings come from', () => {
    renderPage()
    expect(screen.getByText('Lo que se quitó se puede recuperar durante 30 días.')).toBeTruthy()
    expect(screen.getByText('Lo que quites de Mis propiedades se puede recuperar aquí durante 30 días.')).toBeTruthy()
  })

  it('rules flag off or index missing: "todavía no está disponible"', () => {
    state.query = { data: undefined, isLoading: false, error: { code: 'permission-denied' }, refetch: vi.fn() }
    renderPage()
    expect(screen.getByText('Tu papelera todavía no está disponible')).toBeTruthy()
  })

  it('another failure: offers Reintentar', () => {
    state.query.error = { code: 'unavailable' }
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(state.query.refetch).toHaveBeenCalled()
  })

  it('lists restorable entries in the order the server gave (newest first), hiding restored and expired ones', () => {
    state.query.data = [
      entry({ id: 'a_1', distrito: 'Castilla' }),
      entry({ id: 'b_1', state: 'restored', distrito: 'Veintiséis de Octubre' }),
      entry({ id: 'c_1', purgeAt: new Date(Date.now() - 1000), distrito: 'Catacaos' }),
      entry({ id: 'd_1', propertyType: 'terreno', distrito: 'Piura' }),
    ]
    renderPage()
    const rows = within(screen.getByRole('list', { name: 'Papelera' })).getAllByRole('listitem')
    expect(rows.map((r) => r.querySelector('[data-title]')?.textContent)).toEqual(['Casa en Castilla', 'Terreno en Piura'])
    expect(rows[0]!.textContent).toContain('Quitada por ti')
    expect(rows[1]!.textContent).toContain('Quitado por ti')
    expect(rows[0]!.textContent).toMatch(/Hasta el \d{1,2} \w+/)
    expect(within(rows[0]!).getByRole('button', { name: 'Restaurar' })).toBeTruthy()
  })

  it('IA-28: an AI\'s Quitar that he approved says who asked', () => {
    state.query.data = [entry({ requestedBy: { kind: 'ai', provider: 'chatgpt' } })]
    renderPage()
    const row = within(screen.getByRole('list', { name: 'Papelera' })).getAllByRole('listitem')[0]!
    expect(row.textContent).toContain('Quitada por ChatGPT · lo aprobaste tú')
    expect(row.textContent).toMatch(/Hasta el \d{1,2} \w+/)
  })

  it('only restored or expired entries: the empty state', () => {
    state.query.data = [entry({ state: 'restored' })]
    renderPage()
    expect(screen.getByText('Tu papelera está vacía')).toBeTruthy()
  })

  it('Restaurar asks first, in the concept\'s words, and sends listing.restore with the Papelera id', async () => {
    state.query.data = [entry()]
    svc.restore.mockResolvedValue({ ok: true, listingId: 'L1' })
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Restaurar' }))
    const d = screen.getByRole('alertdialog')
    expect(within(d).getByRole('heading', { name: '¿Restaurar la casa en Castilla?' })).toBeTruthy()
    expect(d.textContent).toContain('Vuelve a Mis propiedades desactivada; tú decides cuándo publicarla de nuevo.')
    expect(svc.restore).not.toHaveBeenCalled()
    fireEvent.click(within(d).getByRole('button', { name: 'Restaurar' }))
    await waitFor(() => expect(svc.restore).toHaveBeenCalledWith({
      trashId: 'listing_1793645641209_rtg8c8i_1', uid: 'me', idempotencyKey: expect.stringMatching(/^key-/),
    }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(screen.getByTestId('toast').textContent).toContain('Volvió a Mis propiedades, desactivada.')
    expect(state.query.refetch).toHaveBeenCalled()
    expect(qc.invalidateQueries).toHaveBeenCalled()
  })

  it('IA-29: a departamento comes back «desactivado», in the window and the toast', async () => {
    state.query.data = [entry({ propertyType: 'departamento', distrito: 'Piura' })]
    svc.restore.mockResolvedValue({ ok: true, listingId: 'L1' })
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Restaurar' }))
    const d = screen.getByRole('alertdialog')
    expect(within(d).getByRole('heading', { name: '¿Restaurar el departamento en Piura?' })).toBeTruthy()
    expect(d.textContent).toContain('Vuelve a Mis propiedades desactivado; tú decides cuándo publicarlo de nuevo.')
    fireEvent.click(within(d).getByRole('button', { name: 'Restaurar' }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(screen.getByTestId('toast').textContent).toContain('Volvió a Mis propiedades, desactivado.')
  })

  it('refused: the window stays with the server\'s sentence', async () => {
    state.query.data = [entry()]
    svc.restore.mockResolvedValue({ ok: false, code: 'invalid', message: 'Esta publicación ya no se puede recuperar.' })
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Restaurar' }))
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Restaurar' }))
    expect(await within(screen.getByRole('alertdialog')).findByRole('alert')).toBeTruthy()
    expect(screen.getByRole('alertdialog').textContent).toContain('Esta publicación ya no se puede recuperar.')
  })
})
