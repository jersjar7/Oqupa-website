// @vitest-environment jsdom
//
// UI-03b status chip and notifications (board b-w-status-notif). The status
// words are the board's (ADR-071 is a concept: these are visual states only).
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import StatusChip, { statusLabel, statusDoneMessage, STATUS_DOT } from '../StatusChip'
import { NotificationRow, NotificationPanel, type NotificationItem } from '../Notifications'
import Menu from '../Menu'

afterEach(cleanup)

describe('status words', () => {
  it('feminine by default (la casa, la propiedad), masculine on request', () => {
    expect(['available', 'reserved', 'rented', 'sold', 'paused'].map((s) => statusLabel(s as never))).toEqual(
      ['Disponible', 'Reservada', 'Alquilada', 'Vendida', 'Pausada'])
    expect(statusLabel('reserved', 'm')).toBe('Reservado')
    expect(statusLabel('rented', 'm')).toBe('Alquilado')
  })
  it('the toast says what happened', () => {
    expect(statusDoneMessage('rented')).toBe('Marcada como alquilada')
    expect(statusDoneMessage('sold', 'm')).toBe('Marcado como vendido')
  })
  it('dots: green Disponible, yellow Reservada, grey closed or paused — never red', () => {
    expect(STATUS_DOT.available).toBe('bg-secondary')
    expect(STATUS_DOT.reserved).toBe('bg-accent')
    expect(STATUS_DOT.rented).toBe('bg-ink-secondary')
    expect(STATUS_DOT.sold).toBe('bg-ink-secondary')
    expect(STATUS_DOT.paused).toBe('bg-ink-secondary')
    expect(Object.values(STATUS_DOT).join(' ')).not.toMatch(/error|red/)
  })
})

describe('StatusChip', () => {
  it('a menu button: Gotham Medium uppercase label with its dot', () => {
    render(<StatusChip status="available" onChange={vi.fn()} />)
    const chip = screen.getByRole('button', { name: /Estado: Disponible/ })
    expect(chip.getAttribute('aria-haspopup')).toBe('menu')
    expect(chip.className).toMatch(/\bfont-medium\b/)
    expect(chip.className).toMatch(/\buppercase\b/)
    expect(chip.querySelector('[data-dot]')!.className).toMatch(/bg-secondary/)
  })

  it('opens on click; choosing acts at once — no confirm', () => {
    const onChange = vi.fn()
    render(<StatusChip status="available" onChange={onChange} />)
    fireEvent.click(screen.getByRole('button', { name: /Estado/ }))
    const rows = screen.getAllByRole('menuitemradio')
    expect(rows.map((r) => r.textContent)).toEqual([
      'DisponibleRecibe contactos', 'ReservadaSin contactos nuevos', 'AlquiladaDeja de recibir contactos',
      'VendidaDeja de recibir contactos', 'PausadaOculta por ahora',
    ])
    expect(rows[0]!.getAttribute('aria-checked')).toBe('true')
    fireEvent.click(screen.getByRole('menuitemradio', { name: /Alquilada/ }))
    expect(onChange).toHaveBeenCalledWith('rented')
    expect(screen.queryByRole('menu')).toBeNull()
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('the current row is outlined green on soft green, no tick', () => {
    render(<StatusChip status="available" onChange={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: /Estado/ }))
    const current = screen.getByRole('menuitemradio', { name: /Disponible/ })
    expect(current.className).toMatch(/bg-green-soft/)
    expect(current.className).toMatch(/inset-ring-secondary/)
    expect(current.querySelector('.lucide-check')).toBeNull()
  })

  it('choosing the current status does nothing', () => {
    const onChange = vi.fn()
    render(<StatusChip status="available" onChange={onChange} />)
    fireEvent.click(screen.getByRole('button', { name: /Estado/ }))
    fireEvent.click(screen.getByRole('menuitemradio', { name: /Disponible/ }))
    expect(onChange).not.toHaveBeenCalled()
  })

  it('saving: a spinner in place of the dot, busy, and it will not open', () => {
    render(<StatusChip status="rented" saving onChange={vi.fn()} />)
    const chip = screen.getByRole('button', { name: /Estado: Alquilada/ })
    expect(chip.getAttribute('aria-busy')).toBe('true')
    expect(chip.querySelector('[data-spinner]')).toBeTruthy()
    expect(chip.querySelector('[data-dot]')).toBeNull()
    fireEvent.click(chip)
    expect(screen.queryByRole('menu')).toBeNull()
  })

  it('only the options given are offered (a rental never says Vendida)', () => {
    render(<StatusChip status="available" options={['available', 'reserved', 'rented', 'paused']} onChange={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: /Estado/ }))
    expect(screen.queryByRole('menuitemradio', { name: /Vendida/ })).toBeNull()
  })
})

describe('Menu checked look (shared, UI-03 menus)', () => {
  it('default is unchanged: a checked row shows the tick, no fill', () => {
    render(<Menu label="m" defaultOpen inline renderTrigger={(p) => <button {...p}>t</button>} entries={[{ id: 'a', label: 'A', checked: true, onSelect: () => {} }]} />)
    const row = screen.getByRole('menuitemradio')
    expect(row.querySelector('.lucide-check')).toBeTruthy()
    expect(row.className).not.toMatch(/bg-green-soft/)
  })
})

describe('notifications', () => {
  const items: NotificationItem[] = [
    { id: '1', text: 'Sol del Norte publicó una casa en Los Ejidos', time: 'hace 2 h', unread: true, avatarName: 'Sol del Norte' },
    { id: '2', text: 'Carmen te eligió', time: 'ayer', unread: false, avatarName: 'Carmen' },
  ]

  it('unread: medium weight, green dot, and says "No leída" to screen readers', () => {
    render(<NotificationRow item={items[0]!} onOpen={vi.fn()} />)
    const row = screen.getByRole('button', { name: /Sol del Norte publicó/ })
    expect(row.textContent).toMatch(/No leída/)
    expect(screen.getByText(items[0]!.text).className).toMatch(/font-medium/)
    expect(row.querySelector('[data-unread-dot]')!.className).toMatch(/bg-secondary/)
  })

  it('read: regular weight, no dot', () => {
    render(<NotificationRow item={items[1]!} onOpen={vi.fn()} />)
    expect(screen.getByText('Carmen te eligió').className).not.toMatch(/font-medium/)
    expect(document.querySelector('[data-unread-dot]')).toBeNull()
  })

  it('clicking a notification opens it (the caller marks it read)', () => {
    const onOpen = vi.fn()
    render(<NotificationRow item={items[0]!} onOpen={onOpen} />)
    fireEvent.click(screen.getByRole('button', { name: /Sol del Norte publicó/ }))
    expect(onOpen).toHaveBeenCalledWith('1')
  })

  it('the panel has "Marcar todo como leído" at the top while any is unread', () => {
    const onMarkAllRead = vi.fn()
    const { rerender } = render(<NotificationPanel items={items} onOpen={vi.fn()} onMarkAllRead={onMarkAllRead} />)
    fireEvent.click(screen.getByRole('button', { name: 'Marcar todo como leído' }))
    expect(onMarkAllRead).toHaveBeenCalled()
    rerender(<NotificationPanel items={items.map((i) => ({ ...i, unread: false }))} onOpen={vi.fn()} onMarkAllRead={onMarkAllRead} />)
    expect(screen.queryByRole('button', { name: 'Marcar todo como leído' })).toBeNull()
  })

  it('an empty panel says so in one line', () => {
    render(<NotificationPanel items={[]} onOpen={vi.fn()} onMarkAllRead={vi.fn()} />)
    expect(screen.getByText('No tienes notificaciones')).toBeTruthy()
  })
})
