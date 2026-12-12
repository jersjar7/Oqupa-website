// @vitest-environment jsdom
//
// UI-03, board b-w-controls: switches that save by themselves, checkboxes,
// and one-of-many choice cards.
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react'
import { useState } from 'react'
import Switch from '../Switch'
import Checkbox from '../Checkbox'
import ChoiceGroup from '../ChoiceGroup'

afterEach(cleanup)

describe('Switch', () => {
  it('an off switch has a track of 3:1 or more on white (ink-tertiary, never the beige separator)', () => {
    render(<Switch label="Avisos" checked={false} onChange={vi.fn()} />)
    const track = screen.getByRole('switch').querySelector('span[aria-hidden="true"]') as HTMLElement
    expect(track.className).toContain('bg-ink-tertiary')
    expect(track.className).not.toContain('bg-separator')
  })

  it('is a switch with its label in the click area; Space toggles', async () => {
    const onChange = vi.fn()
    render(<Switch label="Avisarme de nuevas en Castilla" checked={false} onChange={onChange} />)
    const s = screen.getByRole('switch', { name: 'Avisarme de nuevas en Castilla' })
    expect(s.getAttribute('aria-checked')).toBe('false')
    // The label is part of the button, so a click on the words toggles it.
    await act(async () => { fireEvent.click(screen.getByText('Avisarme de nuevas en Castilla')) })
    expect(onChange).toHaveBeenCalledWith(true)
    expect(s.tagName).toBe('BUTTON') // native button: Space and Enter click it
  })

  it('acts at once — it shows the new position while it saves', async () => {
    let finish: () => void = () => {}
    const onChange = vi.fn(() => new Promise<void>((r) => { finish = r }))
    render(<Switch label="Avisos" checked={false} onChange={onChange} />)
    const s = screen.getByRole('switch')
    await act(async () => { fireEvent.click(s) })
    expect(s.getAttribute('aria-checked')).toBe('true')
    await act(async () => { finish() })
  })

  it('a failed save slides back and says "No se pudo guardar", linked to the switch', async () => {
    const onError = vi.fn()
    render(<Switch label="Avisos" checked={false} onChange={() => Promise.reject(new Error('x'))} onError={onError} />)
    const s = screen.getByRole('switch')
    await act(async () => { fireEvent.click(s) })
    expect(s.getAttribute('aria-checked')).toBe('false')
    const err = screen.getByText('No se pudo guardar')
    expect(s.getAttribute('aria-describedby')).toContain(err.closest('[id]')!.id)
    expect(onError).toHaveBeenCalled()
  })

  it('disabled is muted, stays focusable so the reason is read, and does nothing', () => {
    const onChange = vi.fn()
    render(<Switch label="Avisos en el navegador" checked={false} onChange={onChange} disabledReason="Actívalos en tu navegador" />)
    const s = screen.getByRole('switch') as HTMLButtonElement
    expect(s.disabled).toBe(false)
    expect(s.getAttribute('aria-disabled')).toBe('true')
    s.focus()
    expect(document.activeElement).toBe(s)
    fireEvent.click(s)
    expect(onChange).not.toHaveBeenCalled()
    expect(s.getAttribute('aria-checked')).toBe('false')
    expect(s.getAttribute('aria-describedby')).toBe(screen.getByText('Actívalos en tu navegador').id)
  })

  it('the thumb slides in 150 ms', () => {
    render(<Switch label="Avisos" checked onChange={vi.fn()} />)
    expect((document.querySelector('[data-thumb]') as HTMLElement).className).toMatch(/duration-150/)
  })
})

describe('Checkbox', () => {
  it('ticks and unticks; the label is part of the click area', () => {
    function H() {
      const [c, setC] = useState(false)
      return <Checkbox label="Casa en Castilla" checked={c} onChange={setC} />
    }
    render(<H />)
    const c = screen.getByRole('checkbox', { name: 'Casa en Castilla' })
    fireEvent.click(screen.getByText('Casa en Castilla'))
    expect(c.getAttribute('aria-checked')).toBe('true')
    fireEvent.click(c)
    expect(c.getAttribute('aria-checked')).toBe('false')
  })

  it('"Todas" with some ticked is mixed; a click ticks all', () => {
    const onChange = vi.fn()
    render(<Checkbox label="Todas" checked="mixed" onChange={onChange} />)
    const c = screen.getByRole('checkbox', { name: 'Todas' })
    expect(c.getAttribute('aria-checked')).toBe('mixed')
    fireEvent.click(c)
    expect(onChange).toHaveBeenCalledWith(true)
  })

  it('disabled stays focusable so the reason is read, and does nothing', () => {
    const onChange = vi.fn()
    render(<Checkbox label="Casa en Castilla" checked={false} onChange={onChange} disabledReason="Ya está en el grupo" />)
    const c = screen.getByRole('checkbox') as HTMLButtonElement
    expect(c.disabled).toBe(false)
    expect(c.getAttribute('aria-disabled')).toBe('true')
    c.focus()
    expect(document.activeElement).toBe(c)
    fireEvent.click(c)
    expect(onChange).not.toHaveBeenCalled()
    expect(c.getAttribute('aria-describedby')).toBe(screen.getByText('Ya está en el grupo').id)
  })
})

describe('ChoiceGroup', () => {
  const options = [
    { value: 'available', title: 'Disponible', description: 'Recibe contactos', dot: 'green' as const },
    { value: 'reserved', title: 'Reservada', description: 'Sin contactos nuevos', dot: 'yellow' as const },
  ]
  function H({ onChange = vi.fn() }) {
    const [v, setV] = useState('available')
    return <ChoiceGroup label="Estado" options={options} value={v} onChange={(x) => { onChange(x); setV(x) }} />
  }

  it('is a radio group; the chosen card is marked', () => {
    render(<H />)
    expect(screen.getByRole('radiogroup', { name: 'Estado' })).toBeTruthy()
    const on = screen.getByRole('radio', { name: /Disponible/ })
    expect(on.getAttribute('aria-checked')).toBe('true')
    expect(on.className).toMatch(/bg-green-soft/)
  })

  it('↑ ↓ move, Space chooses', () => {
    const onChange = vi.fn()
    render(<H onChange={onChange} />)
    const first = screen.getByRole('radio', { name: /Disponible/ })
    first.focus()
    fireEvent.keyDown(first, { key: 'ArrowDown' })
    const second = screen.getByRole('radio', { name: /Reservada/ })
    expect(document.activeElement).toBe(second)
    expect(onChange).not.toHaveBeenCalled()
    fireEvent.keyDown(second, { key: ' ' })
    expect(onChange).toHaveBeenCalledWith('reserved')
  })

  it('a click chooses', () => {
    const onChange = vi.fn()
    render(<H onChange={onChange} />)
    fireEvent.click(screen.getByRole('radio', { name: /Reservada/ }))
    expect(onChange).toHaveBeenCalledWith('reserved')
  })

  it('with nothing chosen no card is checked, and the first one is the Tab stop', () => {
    render(<ChoiceGroup label="Estado" options={options} value={'none' as 'available'} onChange={vi.fn()} />)
    const radios = screen.getAllByRole('radio')
    expect(radios.map((r) => r.getAttribute('aria-checked'))).toEqual(['false', 'false'])
    expect(radios[0]!.getAttribute('tabindex')).toBe('0')
  })
})
