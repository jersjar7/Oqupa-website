// @vitest-environment jsdom
//
// UI-03, board b-w-chips-seg: filter chips, menu chips with their panel,
// removable tags and the segmented period switch.
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import { useState } from 'react'
import { FilterChip, MenuChip, TagChip } from '../Chip'
import SegmentedControl from '../SegmentedControl'

afterEach(cleanup)

describe('FilterChip', () => {
  it('toggles on click; selected is green with a check', () => {
    function H() {
      const [on, setOn] = useState(false)
      return <FilterChip selected={on} onToggle={() => setOn(!on)}>Casas</FilterChip>
    }
    render(<H />)
    const c = screen.getByRole('button', { name: 'Casas' })
    expect(c.getAttribute('aria-pressed')).toBe('false')
    fireEvent.click(c)
    expect(c.getAttribute('aria-pressed')).toBe('true')
    expect(c.className).toMatch(/\bbg-secondary\b/)
    expect(c.querySelector('svg')).not.toBeNull()
  })

  it('a chip with no results is muted and says why', () => {
    const onToggle = vi.fn()
    render(<FilterChip selected={false} onToggle={onToggle} unavailableReason="No hay locales aquí">Locales</FilterChip>)
    const c = screen.getByRole('button', { name: 'Locales' }) as HTMLButtonElement
    // Focusable (aria-disabled, not disabled), so the reason is announced.
    expect(c.disabled).toBe(false)
    expect(c.getAttribute('aria-disabled')).toBe('true')
    c.focus()
    expect(document.activeElement).toBe(c)
    fireEvent.click(c)
    expect(onToggle).not.toHaveBeenCalled()
    expect(c.getAttribute('aria-describedby')).toBe(screen.getByText('No hay locales aquí').id)
  })
})

describe('MenuChip', () => {
  function H({ onApply = vi.fn() }) {
    const [value, setValue] = useState<string | null>(null)
    return (
      <MenuChip
        label="Precio"
        valueLabel={value}
        renderPanel={(close) => (
          <button onClick={() => { onApply(); setValue('US$ 80k – 150k'); close() }}>Aplicar</button>
        )}
      />
    )
  }

  it('opens a panel under it and, once applied, shows the value it holds', () => {
    const onApply = vi.fn()
    render(<H onApply={onApply} />)
    const chip = screen.getByRole('button', { name: 'Precio' })
    expect(chip.getAttribute('aria-expanded')).toBe('false')
    fireEvent.click(chip)
    expect(chip.getAttribute('aria-expanded')).toBe('true')
    fireEvent.click(screen.getByRole('button', { name: 'Aplicar' }))
    expect(onApply).toHaveBeenCalled()
    const applied = screen.getByRole('button', { name: 'Precio: US$ 80k – 150k' })
    expect(applied.className).toMatch(/\bbg-secondary\b/)
  })

  it('Esc closes without applying and gives focus back to the chip', () => {
    const onApply = vi.fn()
    render(<H onApply={onApply} />)
    const chip = screen.getByRole('button', { name: 'Precio' })
    fireEvent.click(chip)
    fireEvent.keyDown(screen.getByRole('button', { name: 'Aplicar' }), { key: 'Escape' })
    expect(screen.queryByRole('button', { name: 'Aplicar' })).toBeNull()
    expect(onApply).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(chip)
  })
})

describe('TagChip', () => {
  it('removes on click of × with no confirm', () => {
    const onRemove = vi.fn()
    render(<TagChip onRemove={onRemove}>Castilla</TagChip>)
    fireEvent.click(screen.getByRole('button', { name: 'Quitar Castilla' }))
    expect(onRemove).toHaveBeenCalledTimes(1)
  })
})

describe('SegmentedControl', () => {
  const options = [
    { value: '7', label: '7 días' },
    { value: '30', label: '30 días' },
    { value: 'all', label: 'Todo' },
  ]
  function H() {
    const [v, setV] = useState('30')
    return <SegmentedControl label="Periodo" options={options} value={v} onChange={setV} />
  }

  it('is a radio group with the choice checked', () => {
    render(<H />)
    expect(screen.getByRole('radiogroup', { name: 'Periodo' })).toBeTruthy()
    expect(screen.getByRole('radio', { name: '30 días' }).getAttribute('aria-checked')).toBe('true')
  })

  it('click chooses', () => {
    render(<H />)
    fireEvent.click(screen.getByRole('radio', { name: 'Todo' }))
    expect(screen.getByRole('radio', { name: 'Todo' }).getAttribute('aria-checked')).toBe('true')
  })

  it('← → move the choice; only the chosen one is in the Tab order', () => {
    render(<H />)
    const r30 = screen.getByRole('radio', { name: '30 días' })
    expect(r30.getAttribute('tabindex')).toBe('0')
    expect(screen.getByRole('radio', { name: '7 días' }).getAttribute('tabindex')).toBe('-1')
    fireEvent.keyDown(r30, { key: 'ArrowRight' })
    const all = screen.getByRole('radio', { name: 'Todo' })
    expect(all.getAttribute('aria-checked')).toBe('true')
    expect(document.activeElement).toBe(all)
    fireEvent.keyDown(all, { key: 'ArrowRight' })
    expect(screen.getByRole('radio', { name: '7 días' }).getAttribute('aria-checked')).toBe('true')
  })

  it('the thumb slides in 200 ms', () => {
    render(<H />)
    const thumb = document.querySelector('[data-thumb]') as HTMLElement
    expect(thumb.className).toMatch(/duration-200/)
    expect(thumb.style.transform).toBe('translateX(100%)')
  })
})
