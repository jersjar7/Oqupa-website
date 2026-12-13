// @vitest-environment jsdom
//
// DISC-19 — the UI-03b notification row and panel, grown for real records:
// the record's body under its title, an icon circle for a notice from Oqupa
// (the app's list), the listing photo on the right, day groups (Hoy, Esta
// semana, Anteriores) and a footer ("Ver todas").
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, within } from '@testing-library/react'
import { NotificationRow, NotificationPanel, type NotificationItem } from '../Notifications'

afterEach(cleanup)

const item = (over: Partial<NotificationItem> = {}): NotificationItem => ({
  id: '1', text: 'Tu propiedad está publicada', time: 'Hace 3 h', unread: true, avatarName: '', ...over,
})

describe('NotificationRow, real records', () => {
  it('the body is a second line; clamped to two lines when asked (the panel)', () => {
    const { rerender } = render(<NotificationRow item={item({ detail: 'Ya aparece en el mapa.' })} onOpen={vi.fn()} clampDetail />)
    expect(screen.getByText('Ya aparece en el mapa.').className).toMatch(/line-clamp-2/)
    rerender(<NotificationRow item={item({ detail: 'Ya aparece en el mapa.' })} onOpen={vi.fn()} />)
    expect(screen.getByText('Ya aparece en el mapa.').className).not.toMatch(/line-clamp/)
  })
  it('an icon draws a soft green circle in place of the avatar', () => {
    render(<NotificationRow item={item({ icon: <svg data-testid="ic" /> })} onOpen={vi.fn()} />)
    const circle = document.querySelector('[data-icon-circle]')!
    expect(circle.className).toMatch(/\bbg-green-soft\b/)
    expect(within(circle as HTMLElement).getByTestId('ic')).toBeTruthy()
  })
  it('the listing photo sits on the right, decorative', () => {
    render(<NotificationRow item={item({ thumbUrl: 'https://img/x.webp' })} onOpen={vi.fn()} />)
    const img = document.querySelector('img[data-thumb]') as HTMLImageElement
    expect(img.getAttribute('src')).toBe('https://img/x.webp')
    expect(img.getAttribute('alt')).toBe('')
  })
})

describe('NotificationPanel, grouped', () => {
  const groups = [
    { label: 'Hoy', items: [item({ id: 'a', text: 'Uno' })] },
    { label: 'Esta semana', items: [item({ id: 'b', text: 'Dos', unread: false })] },
  ]
  it('each group under its label, in order', () => {
    render(<NotificationPanel groups={groups} onOpen={vi.fn()} onMarkAllRead={vi.fn()} />)
    const heads = screen.getAllByRole('heading', { level: 4 }).map((h) => h.textContent)
    expect(heads).toEqual(['Hoy', 'Esta semana'])
    expect(screen.getAllByRole('heading', { level: 4 })[0]!.className).toMatch(/uppercase/)
    expect(screen.getByRole('button', { name: /Uno/ })).toBeTruthy()
    expect(screen.getByRole('button', { name: /Dos/ })).toBeTruthy()
  })
  it('the footer is drawn under the rows', () => {
    render(<NotificationPanel groups={groups} onOpen={vi.fn()} onMarkAllRead={vi.fn()} footer={<a href="/x">Ver todas</a>} />)
    expect(screen.getByRole('link', { name: 'Ver todas' })).toBeTruthy()
  })
  it('"Marcar todo como leído" is a 44 px tap target', () => {
    render(<NotificationPanel groups={groups} onOpen={vi.fn()} onMarkAllRead={vi.fn()} />)
    expect(screen.getByRole('button', { name: 'Marcar todo como leído' }).className).toMatch(/\bmin-h-11\b/)
  })
  it('loading and error say so in one line', () => {
    const { rerender } = render(<NotificationPanel groups={[]} status="loading" onOpen={vi.fn()} onMarkAllRead={vi.fn()} />)
    expect(screen.getByText('Cargando…')).toBeTruthy()
    rerender(<NotificationPanel groups={[]} status="error" onOpen={vi.fn()} onMarkAllRead={vi.fn()} />)
    expect(screen.getByText('No pudimos cargar tus notificaciones.')).toBeTruthy()
  })
  it('"Marcar todo como leído" only while one in any group is unread', () => {
    render(<NotificationPanel groups={groups} onOpen={vi.fn()} onMarkAllRead={vi.fn()} />)
    expect(screen.getByRole('button', { name: 'Marcar todo como leído' })).toBeTruthy()
    cleanup()
    render(<NotificationPanel groups={[{ label: 'Hoy', items: [item({ unread: false })] }]} onOpen={vi.fn()} onMarkAllRead={vi.fn()} />)
    expect(screen.queryByRole('button', { name: 'Marcar todo como leído' })).toBeNull()
  })
})
