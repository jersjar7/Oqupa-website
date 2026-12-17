// @vitest-environment jsdom
// PLN-03 — «Cerraste Tangarará» over Mis propiedades (F71 w-close-done), with Reabrir.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

vi.mock('@/stores/authStore', () => ({
  useAuthStore: (sel: (s: unknown) => unknown) => sel({ firebaseUser: { uid: 'raul' } }),
}))
const svc = vi.hoisted(() => ({ reopen: vi.fn() }))
vi.mock('../closeService', async (orig) => ({
  ...(await orig<typeof import('../closeService')>()),
  reopenInmobiliaria: (...a: unknown[]) => svc.reopen(...a),
}))
import CerradaDialog from '../CerradaDialog'

HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) { this.setAttribute('open', '') }
HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) { this.removeAttribute('open') }

const closed = { inmId: 'inmT', name: 'Tangarará', returned: 6, reopenUntilWords: '16 de enero' }
const r = (st: unknown = { pln03Closed: closed }) => render(
  <MemoryRouter initialEntries={[{ pathname: '/app/listings', state: st }]}><CerradaDialog /></MemoryRouter>,
)

const assign = vi.fn()
beforeEach(() => {
  svc.reopen.mockReset(); assign.mockReset()
  vi.stubGlobal('location', { ...window.location, assign })
})
afterEach(() => { vi.unstubAllGlobals() })

describe('CerradaDialog', () => {
  it('nothing without a close just made', () => {
    r(null)
    expect(screen.queryByText(/Cerraste/)).toBeNull()
  })

  it('a bad state is ignored', () => {
    r({ pln03Closed: { inmId: 'a/b', name: 3 } })
    expect(screen.queryByText(/Cerraste/)).toBeNull()
  })

  it('says where the listings are and until when (F71)', () => {
    r()
    expect(screen.getByText('Cerraste Tangarará')).toBeTruthy()
    expect(screen.getByText('Tus 6 propiedades ya están en Mis propiedades, a tu nombre. Puedes reabrir Tangarará hasta el 16 de enero.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Entendido' }))
    expect(screen.queryByText('Cerraste Tangarará')).toBeNull()
    expect(svc.reopen).not.toHaveBeenCalled()
  })

  it('Reabrir: the server reopens it in his own account; the site is read again', async () => {
    svc.reopen.mockResolvedValue({ ok: true, name: 'Tangarará' })
    r()
    fireEvent.click(screen.getByRole('button', { name: 'Reabrir Tangarará' }))
    await waitFor(() => expect(svc.reopen).toHaveBeenCalledTimes(1))
    expect(svc.reopen.mock.calls[0]!.slice(0, 2)).toEqual(['raul', 'inmT'])
    await waitFor(() => expect(assign).toHaveBeenCalledWith('/app'))
  })

  it('Reabrir refused: the server\'s sentence, the window stays', async () => {
    svc.reopen.mockResolvedValue({ ok: false, thrown: false, code: 'forbidden', reason: 'reopen_member', message: 'Primero sal de Casa Piura.', extra: {} })
    r()
    fireEvent.click(screen.getByRole('button', { name: 'Reabrir Tangarará' }))
    await screen.findByText('Primero sal de Casa Piura.')
    expect(screen.getByText('Cerraste Tangarará')).toBeTruthy()
    expect(assign).not.toHaveBeenCalled()
  })

  it('a lost answer to Reabrir: Entendido reads the whole site again', async () => {
    svc.reopen.mockResolvedValue({ ok: false, thrown: true, code: 'error', reason: null, message: 'No pudimos completar esto. Vuelve a intentarlo.', extra: {} })
    r()
    fireEvent.click(screen.getByRole('button', { name: 'Reabrir Tangarará' }))
    await screen.findByText('No pudimos completar esto. Vuelve a intentarlo.')
    fireEvent.click(screen.getByRole('button', { name: 'Entendido' }))
    expect(assign).toHaveBeenCalledWith('/app')
  })

  it('the state is forgotten as soon as it opens', () => {
    const spy = vi.spyOn(window.history, 'replaceState')
    r()
    expect(spy).toHaveBeenCalled()
    expect((spy.mock.calls[0]![0] as { usr: unknown }).usr).toBeNull()
    spy.mockRestore()
  })
})
