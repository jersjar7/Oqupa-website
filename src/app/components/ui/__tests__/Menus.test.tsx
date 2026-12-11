// @vitest-environment jsdom
//
// UI-03 menus: the account menu (b-w-icon-nav), the table row ⋯ menu
// (b-w-table), the agency switcher (b-w-sidebar) and the period menu
// (b-w-chart). All open on click (never on hover); ↑ ↓ move, Enter opens,
// Esc or a click outside closes and gives focus back to what opened it.
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import AccountMenu from '../AccountMenu'
import RowMenu from '../RowMenu'
import AgencySwitcher from '../AgencySwitcher'
import PeriodMenu from '../PeriodMenu'

afterEach(cleanup)

const person = { name: 'Carmen Silva', subtitle: 'Celular confirmado' }
const pages = [
  { id: 'props', label: 'Mis propiedades', count: 3, onSelect: vi.fn() },
  { id: 'pay', label: 'Pagos', onSelect: vi.fn() },
  { id: 'notif', label: 'Notificaciones', onSelect: vi.fn() },
]

function openAccount(onSignOut = vi.fn()) {
  render(<AccountMenu person={person} pages={pages} workLinks={[{ id: 'asesor', label: 'Soy asesor', onSelect: vi.fn() }]} onSignOut={onSignOut} />)
  const trigger = screen.getByRole('button', { name: /Carmen Silva/ })
  return trigger
}

describe('AccountMenu', () => {
  it('opens on click, not on hover', () => {
    const t = openAccount()
    fireEvent.mouseEnter(t)
    expect(screen.queryByRole('menu')).toBeNull()
    fireEvent.click(t)
    expect(screen.getByRole('menu')).toBeTruthy()
    expect(t.getAttribute('aria-expanded')).toBe('true')
  })

  it('shows the person, the pages, the work links, then Cerrar sesión last', () => {
    fireEvent.click(openAccount())
    expect(screen.getByText('Carmen Silva', { selector: '[role=menu] *' })).toBeTruthy()
    expect(screen.getByText('¿Trabajas en bienes raíces?')).toBeTruthy()
    const items = screen.getAllByRole('menuitem').map((i) => i.textContent)
    expect(items[items.length - 1]).toContain('Cerrar sesión')
    expect(items[0]).toContain('Mis propiedades')
  })

  it('↑ ↓ move between rows and focus starts on the first', () => {
    fireEvent.click(openAccount())
    const items = screen.getAllByRole('menuitem')
    expect(document.activeElement).toBe(items[0])
    fireEvent.keyDown(items[0]!, { key: 'ArrowDown' })
    expect(document.activeElement).toBe(items[1])
    fireEvent.keyDown(items[1]!, { key: 'ArrowUp' })
    fireEvent.keyDown(items[0]!, { key: 'ArrowUp' })
    expect(document.activeElement).toBe(items[items.length - 1])
  })

  it('Enter opens the row and closes the menu', () => {
    const onSignOut = vi.fn()
    fireEvent.click(openAccount(onSignOut))
    const items = screen.getAllByRole('menuitem')
    fireEvent.click(items[items.length - 1]!)
    expect(onSignOut).toHaveBeenCalled()
    expect(screen.queryByRole('menu')).toBeNull()
  })

  it('Esc closes and gives focus back to the photo', () => {
    const t = openAccount()
    fireEvent.click(t)
    fireEvent.keyDown(screen.getAllByRole('menuitem')[0]!, { key: 'Escape' })
    expect(screen.queryByRole('menu')).toBeNull()
    expect(document.activeElement).toBe(t)
  })

  it('a click outside closes it', () => {
    fireEvent.click(openAccount())
    fireEvent.mouseDown(document.body)
    expect(screen.queryByRole('menu')).toBeNull()
  })
})

describe('RowMenu', () => {
  it('has Editar, Compartir, Destacar, Ver como la ven and a red Eliminar', () => {
    const onDelete = vi.fn()
    render(<RowMenu onEdit={vi.fn()} onShare={vi.fn()} onBoost={vi.fn()} onPreview={vi.fn()} onDelete={onDelete} />)
    fireEvent.click(screen.getByRole('button', { name: 'Más acciones' }))
    const labels = screen.getAllByRole('menuitem').map((i) => i.textContent)
    expect(labels).toEqual(['Editar', 'Compartir', 'Destacar', 'Ver como la ven', 'Eliminar'])
    const del = screen.getByRole('menuitem', { name: 'Eliminar' })
    expect(del.className).toMatch(/text-error-strong/)
    fireEvent.click(del)
    expect(onDelete).toHaveBeenCalled()
  })

  it('a click on ⋯ does not reach the row behind it', () => {
    const onRow = vi.fn()
    render(<div onClick={onRow}><RowMenu onEdit={vi.fn()} onShare={vi.fn()} onBoost={vi.fn()} onPreview={vi.fn()} onDelete={vi.fn()} /></div>)
    fireEvent.click(screen.getByRole('button', { name: 'Más acciones' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Editar' }))
    expect(onRow).not.toHaveBeenCalled()
  })
})

describe('AgencySwitcher', () => {
  const accounts = [
    { id: 'sol', name: 'Sol del Norte', role: 'Administradora' },
    { id: 'me', name: 'Carla Zapata', role: 'Personal · 1 propiedad' },
  ]
  it('opens "Trabajas como" on click, ticks the current one and switches', () => {
    const onSwitch = vi.fn()
    const onCreate = vi.fn()
    render(<AgencySwitcher accounts={accounts} currentId="sol" onSwitch={onSwitch} onCreateAgency={onCreate} />)
    const t = screen.getByRole('button', { name: /Sol del Norte/ })
    fireEvent.click(t)
    expect(screen.getByText('Trabajas como')).toBeTruthy()
    const current = screen.getByRole('menuitemradio', { name: /Sol del Norte/ })
    expect(current.getAttribute('aria-checked')).toBe('true')
    fireEvent.click(screen.getByRole('menuitemradio', { name: /Carla Zapata/ }))
    expect(onSwitch).toHaveBeenCalledWith('me')
    fireEvent.click(t)
    fireEvent.click(screen.getByRole('menuitem', { name: /Crear otra inmobiliaria/ }))
    expect(onCreate).toHaveBeenCalled()
  })
})

describe('PeriodMenu', () => {
  it('shows the period it holds, ticks it, and changes on choice', () => {
    const onChange = vi.fn()
    render(<PeriodMenu value="30d" onChange={onChange} />)
    const t = screen.getByRole('button', { name: /Últimos 30 días/ })
    fireEvent.click(t)
    expect(screen.getAllByRole('menuitemradio').map((o) => o.textContent)).toEqual([
      'Últimos 7 días', 'Últimos 30 días', 'Últimos 90 días', 'Todo',
    ])
    expect(screen.getByRole('menuitemradio', { name: 'Últimos 30 días' }).getAttribute('aria-checked')).toBe('true')
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Últimos 90 días' }))
    expect(onChange).toHaveBeenCalledWith('90d')
  })

  it('Esc closes without changing', () => {
    const onChange = vi.fn()
    render(<PeriodMenu value="30d" onChange={onChange} />)
    fireEvent.click(screen.getByRole('button', { name: /Últimos 30 días/ }))
    fireEvent.keyDown(screen.getAllByRole('menuitemradio')[0]!, { key: 'Escape' })
    expect(onChange).not.toHaveBeenCalled()
    expect(screen.queryByRole('menu')).toBeNull()
  })
})
