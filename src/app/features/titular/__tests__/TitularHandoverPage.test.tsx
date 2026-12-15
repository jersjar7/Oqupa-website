// @vitest-environment jsdom
// ACC-12 — the heir accepts on oqupa.com: what she was chosen for, the RUC,
// ACEPTAR; a wrong RUC is said; nothing pending is said.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

const h = vi.hoisted(() => ({ preview: vi.fn(), accept: vi.fn() }))
vi.mock('../titularHandoverService', () => ({ previewHandover: h.preview, acceptHandover: h.accept }))
const { default: TitularHandoverPage } = await import('../TitularHandoverPage')

const show = () => render(<MemoryRouter><TitularHandoverPage /></MemoryRouter>)

beforeEach(() => {
  h.preview.mockReset().mockResolvedValue({
    status: 'ok', inmName: 'Sol del Norte', fromName: 'Ada Ríos', deleteAt: Date.parse('2026-12-18T05:00:00Z'), needsRuc: true,
  })
  h.accept.mockReset()
})
afterEach(cleanup)

describe('the heir', () => {
  it('reads who chose her and until when; ACEPTAR waits for the 11 digits', async () => {
    show()
    expect(await screen.findByText('Ada Ríos te eligió como titular de Sol del Norte. Al aceptar, serás titular.')).toBeTruthy()
    expect(screen.getByText('Puedes aceptar hasta el 18 de diciembre.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Aceptar' }).getAttribute('aria-disabled')).toBe('true')
  })

  it('a wrong RUC is said; the right one makes her titular', async () => {
    h.accept.mockResolvedValueOnce({ status: 'refused', message: 'Ese RUC no es el de la inmobiliaria.' })
      .mockResolvedValueOnce({ status: 'accepted', inmName: 'Sol del Norte' })
    show()
    const input = await screen.findByRole('textbox')
    fireEvent.change(input, { target: { value: '20000000001' } })
    fireEvent.click(screen.getByRole('button', { name: 'Aceptar' }))
    expect((await screen.findByRole('alert')).textContent).toBe('Ese RUC no es el de la inmobiliaria.')
    fireEvent.change(input, { target: { value: '20123456786' } })
    fireEvent.click(screen.getByRole('button', { name: 'Aceptar' }))
    expect(await screen.findByText('Ahora eres titular de Sol del Norte.')).toBeTruthy()
    expect(h.accept).toHaveBeenLastCalledWith('20123456786')
  })

  it('nothing pending: the server sentence', async () => {
    h.preview.mockResolvedValue({ status: 'refused', message: 'No tienes ninguna entrega pendiente.' })
    show()
    expect(await screen.findByText('No tienes ninguna entrega pendiente.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Aceptar' })).toBeNull()
  })
})
