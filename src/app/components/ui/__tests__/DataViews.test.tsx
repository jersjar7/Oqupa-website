// @vitest-environment jsdom
//
// UI-03 boards b-w-chart (bar chart + info tooltip), b-w-table (table rows)
// and b-w-empty-loading (page loading, empty and failed).
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react'
import BarChart from '../BarChart'
import Tooltip from '../Tooltip'
import { DataTable, DataRow, TableLoadingRows } from '../DataTable'
import EmptyState, { PageSkeleton } from '../EmptyState'

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { cleanup(); vi.useRealTimers() })

const days = [3, 2, 6].map((n, i) => ({ label: `${22 + i} nov`, value: n }))

describe('BarChart', () => {
  it('hover on a bar shows the day and the plain count, and darkens that bar', () => {
    render(<BarChart label="Veces que se mostró" data={days} />)
    const bars = screen.getAllByRole('listitem')
    fireEvent.mouseEnter(bars[2]!)
    expect(screen.getByRole('tooltip').textContent).toBe('24 nov · 6 veces')
    expect(bars[2]!.getAttribute('data-active')).toBe('true')
    expect(bars[0]!.getAttribute('data-active')).toBe('false')
    fireEvent.mouseLeave(bars[2]!)
    expect(screen.queryByRole('tooltip')).toBeNull()
  })

  it('says "1 vez" for one', () => {
    render(<BarChart label="x" data={[{ label: '1 dic', value: 1 }]} />)
    fireEvent.mouseEnter(screen.getAllByRole('listitem')[0]!)
    expect(screen.getByRole('tooltip').textContent).toBe('1 dic · 1 vez')
  })

  it('keyboard focus shows the tooltip; ← → move day by day', () => {
    render(<BarChart label="Veces que se mostró" data={days} />)
    const chart = screen.getByRole('group', { name: 'Veces que se mostró' })
    fireEvent.focus(chart)
    expect(screen.getByRole('tooltip').textContent).toBe('24 nov · 6 veces')
    fireEvent.keyDown(chart, { key: 'ArrowLeft' })
    expect(screen.getByRole('tooltip').textContent).toBe('23 nov · 2 veces')
    fireEvent.keyDown(chart, { key: 'ArrowRight' })
    fireEvent.keyDown(chart, { key: 'ArrowRight' })
    expect(screen.getByRole('tooltip').textContent).toBe('24 nov · 6 veces')
  })

  it('never shows a tooltip on a timer', () => {
    render(<BarChart label="x" data={days} />)
    act(() => { vi.advanceTimersByTime(10_000) })
    expect(screen.queryByRole('tooltip')).toBeNull()
  })

  it('every bar has a readable label', () => {
    render(<BarChart label="x" data={days} />)
    expect(screen.getAllByRole('listitem')[1]!.getAttribute('aria-label')).toBe('23 nov · 2 veces')
  })

  it('loading draws grey bars', () => {
    render(<BarChart label="x" data={[]} loading />)
    expect(document.querySelector('[data-skeleton]')).not.toBeNull()
  })

  it('not enough data says so (ADR-058)', () => {
    render(<BarChart label="x" data={[]} notEnoughData />)
    expect(screen.getByText('Necesitamos más datos')).toBeTruthy()
    expect(screen.getByText('Lo mostramos cuando haya suficiente.')).toBeTruthy()
  })

  it('changing the period keeps the old bars, faded, with "Actualizando" — never blank', () => {
    render(<BarChart label="x" data={days} updating />)
    expect(screen.getAllByRole('listitem')).toHaveLength(3)
    expect(screen.getByText('Actualizando')).toBeTruthy()
    expect(document.querySelector('[data-bars]')!.className).toMatch(/opacity-70/)
  })
})

describe('Tooltip', () => {
  it('shows on hover and on keyboard focus, and is linked to its trigger', () => {
    render(<Tooltip text="Cada vez que tu propiedad apareció en la pantalla de alguien"><span>Se mostró</span></Tooltip>)
    const trigger = screen.getByRole('button', { name: /Se mostró/ })
    expect(screen.queryByRole('tooltip')).toBeNull()
    fireEvent.focus(trigger)
    const tip = screen.getByRole('tooltip')
    expect(trigger.getAttribute('aria-describedby')).toBe(tip.id)
    fireEvent.blur(trigger)
    expect(screen.queryByRole('tooltip')).toBeNull()
    fireEvent.mouseEnter(trigger)
    expect(screen.getByRole('tooltip')).toBeTruthy()
  })

  it('Esc hides it', () => {
    render(<Tooltip text="Ayuda"><span>Se mostró</span></Tooltip>)
    const trigger = screen.getByRole('button', { name: /Se mostró/ })
    fireEvent.focus(trigger)
    fireEvent.keyDown(trigger, { key: 'Escape' })
    expect(screen.queryByRole('tooltip')).toBeNull()
  })
})

describe('DataTable rows', () => {
  it('a click on the row opens it; Enter on a focused row does too', () => {
    const onOpen = vi.fn()
    render(
      <DataTable columns={['Propiedad', 'Estado']}>
        <DataRow label="Casa en Castilla" onOpen={onOpen}><td>Casa</td><td>Disponible</td></DataRow>
      </DataTable>,
    )
    const row = screen.getByRole('row', { name: 'Casa en Castilla' })
    fireEvent.click(row)
    expect(onOpen).toHaveBeenCalledTimes(1)
    expect(row.getAttribute('tabindex')).toBe('0')
    fireEvent.keyDown(row, { key: 'Enter' })
    expect(onOpen).toHaveBeenCalledTimes(2)
  })

  it('buttons inside the row do their own thing, not open the row', () => {
    const onOpen = vi.fn()
    const onChip = vi.fn()
    render(
      <DataTable columns={['Propiedad']}>
        <DataRow label="Casa" onOpen={onOpen}><td><button onClick={onChip}>Disponible</button></td></DataRow>
      </DataTable>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Disponible' }))
    fireEvent.keyDown(screen.getByRole('button', { name: 'Disponible' }), { key: 'Enter' })
    expect(onChip).toHaveBeenCalled()
    expect(onOpen).not.toHaveBeenCalled()
  })

  it('hover tints the whole row; Tab focus has the green ring', () => {
    render(<DataTable columns={['P']}><DataRow label="Casa" onOpen={vi.fn()}><td>Casa</td></DataRow></DataTable>)
    const row = screen.getByRole('row', { name: 'Casa' })
    expect(row.className).toMatch(/hover:bg-surface-muted/)
    expect(row.className).toMatch(/focus-visible:inset-ring-2/)
  })

  it('headers are uppercase labels', () => {
    render(<DataTable columns={['Se mostró']}><tr><td>1</td></tr></DataTable>)
    const th = screen.getByRole('columnheader', { name: 'Se mostró' })
    expect(th.className).toMatch(/uppercase/)
  })

  it('loading shows four grey rows shaped like real ones', () => {
    render(<DataTable columns={['P']}><TableLoadingRows columns={1} /></DataTable>)
    expect(document.querySelectorAll('[data-skeleton-row]')).toHaveLength(4)
  })
})

describe('EmptyState and PageSkeleton', () => {
  it('one title, at most one short line, one action', () => {
    const onClick = vi.fn()
    render(<EmptyState icon="heart" title="Aún no guardas propiedades" line="Guarda una propiedad con el corazón y la verás aquí." action={{ label: 'Ver el mapa', onClick }} />)
    expect(screen.getByRole('heading', { name: 'Aún no guardas propiedades' }).className).toMatch(/font-serif/)
    fireEvent.click(screen.getByRole('button', { name: 'Ver el mapa' }))
    expect(onClick).toHaveBeenCalled()
    expect(screen.getAllByRole('button')).toHaveLength(1)
  })

  it('a failed page uses the outline Reintentar', () => {
    render(<EmptyState icon="offline" tone="muted" title="No pudimos cargar esto" action={{ label: 'Reintentar', onClick: vi.fn(), variant: 'outline' }} />)
    expect(screen.getByRole('button', { name: 'Reintentar' }).getAttribute('data-variant')).toBe('outline')
  })

  it('the skeleton appears only after 300 ms — none if it loads sooner, never a spinner', () => {
    render(<PageSkeleton />)
    expect(document.querySelector('[data-skeleton]')).toBeNull()
    act(() => { vi.advanceTimersByTime(300) })
    expect(document.querySelector('[data-skeleton]')).not.toBeNull()
    expect(document.querySelector('[data-spinner]')).toBeNull()
    expect(screen.getByRole('status').getAttribute('aria-busy')).toBe('true')
  })
})

describe('BarChart gap (PUB-10)', () => {
  it('takes a gap when given, else narrows with the number of bars', () => {
    const days = Array.from({ length: 30 }, (_, i) => ({ label: `${i + 1} nov`, value: i }))
    const { container, rerender } = render(<BarChart label="x" data={days} gap={3} />)
    expect((container.querySelector('[data-bars]') as HTMLElement).style.gap).toBe('3px')
    rerender(<BarChart label="x" data={days} />)
    expect((container.querySelector('[data-bars]') as HTMLElement).style.gap).toBe('8px')
  })
})
