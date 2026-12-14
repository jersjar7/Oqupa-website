// @vitest-environment jsdom
//
// NEG-13 / UI-03 board b-w-sidebar (ADR-086): the top of the Negocio side
// menu names the inmobiliaria (or the independent asesor) and the role. It is
// not a button, has no chevron and opens nothing — there is no other account
// to change to.
import { describe, it, expect, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import AccountHeader from '../AccountHeader'

afterEach(cleanup)

describe('AccountHeader', () => {
  it('names the inmobiliaria and the role', () => {
    render(<AccountHeader name="Sol del Norte" role="Administrador" />)
    expect(screen.getByText('Sol del Norte')).toBeTruthy()
    expect(screen.getByText('Administrador')).toBeTruthy()
  })

  it('is not a button, not a link, has no popup and opens nothing on click', () => {
    const { container } = render(<AccountHeader name="Sol del Norte" role="Asesor" />)
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.queryByRole('link')).toBeNull()
    expect(container.querySelector('[aria-haspopup],[aria-expanded],[tabindex]')).toBeNull()
    fireEvent.click(screen.getByText('Sol del Norte'))
    expect(screen.queryByRole('menu')).toBeNull()
    expect(screen.queryByText(/Trabajas como|Cambiar de cuenta|Crear otra inmobiliaria/)).toBeNull()
  })

  it('has no chevron (no svg icon beside the name)', () => {
    const { container } = render(<AccountHeader name="Sol del Norte" role="Asesor" />)
    expect(container.querySelector('svg')).toBeNull()
  })

  it('an inmobiliaria logo is square; an independent asesor photo is round', () => {
    const { container, rerender } = render(<AccountHeader name="Sol del Norte" role="Asesor" logoUrl="https://x/l.webp" />)
    expect(container.querySelector('img')?.className).toContain('!rounded-[6px]')
    rerender(<AccountHeader name="Carla Zapata" role="Asesor independiente" logoUrl="https://x/c.webp" personal />)
    expect(container.querySelector('img')?.className).toContain('rounded-full')
  })

  it('a long name wraps to two lines at most, the whole name kept for a screen reader and the tooltip', () => {
    const long = 'Inmobiliaria Los Algarrobos del Norte de Piura y Sullana S.A.C.'
    render(<AccountHeader name={long} role="Administrador" />)
    const el = screen.getByText(long)
    expect(el.className).toContain('line-clamp-2')
    expect(el.getAttribute('title')).toBe(long)
  })
})
