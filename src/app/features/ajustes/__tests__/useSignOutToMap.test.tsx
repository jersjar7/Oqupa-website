// @vitest-environment jsdom
// DISC-11, hostile review round 1, L9: the phone menu closes only after the
// sign-out, so the confirmation it holds is not taken away mid-way.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

const h = vi.hoisted(() => ({ order: [] as string[], logout: vi.fn() }))
vi.mock('@/services/authService', () => ({ authService: { logout: h.logout } }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const { useSignOutToMap } = await import('../useSignOutToMap')

function Harness({ before }: { before: () => void }) {
  const s = useSignOutToMap(before)
  return <><button type="button" onClick={s.ask}>salir</button>{s.dialog}</>
}

beforeEach(() => {
  h.order = []
  h.logout.mockReset().mockImplementation(async () => { h.order.push('logout') })
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) { this.setAttribute('open', '') }
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) { this.removeAttribute('open') }
})
afterEach(cleanup)

describe('useSignOutToMap', () => {
  it('closes the menu after signing out, not before', async () => {
    render(<MemoryRouter><Harness before={() => h.order.push('close')} /></MemoryRouter>)
    fireEvent.click(screen.getByRole('button', { name: 'salir' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Sí, cerrar sesión' }))
    await waitFor(() => expect(h.order).toEqual(['logout', 'close']))
  })
})
