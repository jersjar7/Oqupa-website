// @vitest-environment jsdom
//
// UI-03 navigation pieces: top bar links and the bell (b-w-icon-nav), the
// Negocio side menu items and back link (b-w-sidebar).
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { Map } from 'lucide-react'
import NavItem from '../NavItem'
import IconButton from '../IconButton'
import BackLink from '../BackLink'

afterEach(cleanup)
const wrap = (ui: React.ReactNode) => render(<MemoryRouter>{ui}</MemoryRouter>)

describe('NavItem — top bar link', () => {
  it('the current page is green on soft green and says so to screen readers', () => {
    wrap(<NavItem kind="top" to="/" icon={<Map />} label="Mapa" current />)
    const a = screen.getByRole('link', { name: 'Mapa' })
    expect(a.getAttribute('aria-current')).toBe('page')
    expect(a.className).toMatch(/\bbg-green-soft\b/)
    expect(a.className).toMatch(/\btext-secondary\b/)
  })

  it('hover only adds a soft background', () => {
    wrap(<NavItem kind="top" to="/" icon={<Map />} label="Mapa" />)
    const a = screen.getByRole('link', { name: 'Mapa' })
    expect(a.getAttribute('aria-current')).toBeNull()
    expect(a.className).toMatch(/hover:bg-surface-muted/)
  })

  it('a count sits inside the link and is read with it', () => {
    wrap(<NavItem kind="top" to="/negocio" label="Negocio" count={3} />)
    expect(screen.getByRole('link', { name: 'Negocio, 3 nuevas' })).toBeTruthy()
  })

  it('no count badge at 0', () => {
    wrap(<NavItem kind="top" to="/negocio" label="Negocio" count={0} />)
    expect(screen.getByRole('link', { name: 'Negocio' })).toBeTruthy()
  })
})

describe('NavItem — side menu', () => {
  it('current page is soft green with the deep green text', () => {
    wrap(<NavItem kind="side" to="/op" label="Oportunidades" current />)
    const a = screen.getByRole('link', { name: 'Oportunidades' })
    expect(a.className).toMatch(/bg-green-soft/)
    expect(a.className).toMatch(/text-green-d/)
  })

  it('locked by the plan: stays visible, grey with a lock, and the click shows what the plan adds', () => {
    const onLocked = vi.fn()
    wrap(<NavItem kind="side" to="/equipo" label="Equipo" locked onLockedClick={onLocked} />)
    const b = screen.getByRole('button', { name: 'Equipo, incluido en Oqupa Negocio' })
    expect(b.className).toMatch(/text-ink-tertiary/)
    fireEvent.click(b)
    expect(onLocked).toHaveBeenCalled()
    expect(screen.queryByRole('link')).toBeNull()
  })
})

describe('IconButton — the bell', () => {
  it('has a name, and the dot (never a number) says something is new', () => {
    render(<IconButton label="Notificaciones" icon={<Map />} hasNew />)
    const b = screen.getByRole('button', { name: 'Notificaciones, hay novedades' })
    const dot = b.querySelector('[data-dot]')!
    expect(dot).not.toBeNull()
    expect(dot.textContent).toBe('')
  })

  it('hover, keyboard focus and pressed have their fills', () => {
    render(<IconButton label="Notificaciones" icon={<Map />} />)
    const b = screen.getByRole('button', { name: 'Notificaciones' })
    expect(b.className).toMatch(/hover:bg-surface-muted/)
    expect(b.className).toMatch(/active:bg-surface-strong/)
    expect(b.className).toMatch(/focus-visible:ring-2/)
    expect(b.className).toMatch(/size-12/)
  })
})

describe('BackLink', () => {
  it('is a green link with an arrow that underlines on hover', () => {
    wrap(<BackLink to="/app/listings">Mis propiedades</BackLink>)
    const a = screen.getByRole('link', { name: 'Mis propiedades' })
    expect(a.className).toMatch(/text-secondary/)
    expect(a.className).toMatch(/hover:underline/)
  })

  it('inside a window it is a button that goes back a step (IA-02 "← Compartir")', () => {
    const onClick = vi.fn()
    render(<BackLink onClick={onClick}>Compartir</BackLink>)
    const b = screen.getByRole('button', { name: 'Compartir' })
    expect(b.getAttribute('type')).toBe('button')
    expect(b.className).toMatch(/text-secondary/)
    fireEvent.click(b)
    expect(onClick).toHaveBeenCalledTimes(1)
  })
})
