// @vitest-environment jsdom
//
// UI-03, third review (clean; minors only). Each test failed on the code as
// reviewed. Safari's Tab mode is also checked in WebKit by e2e/components.e2e.ts.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react'
import SearchBox from '../SearchBox'
import { MenuChip } from '../Chip'
import { codeFromPaste } from '../CodeField'
import { ToastProvider, useToast } from '../Toast'
import BarChart from '../BarChart'
import ConfirmDialog from '../ConfirmDialog'
import ChoiceGroup from '../ChoiceGroup'

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { cleanup(); vi.useRealTimers() })
const advance = async (ms: number) => { await act(async () => { await vi.advanceTimersByTimeAsync(ms) }) }

describe('SearchBox (round 3)', () => {
  async function failed() {
    render(<><SearchBox recents={[]} search={async () => { throw new Error('x') }} onOpen={vi.fn()} onOpenAll={vi.fn()} /><button>fuera</button></>)
    const input = screen.getByRole('combobox', { name: 'Buscar' }) as HTMLInputElement
    input.focus()
    fireEvent.change(input, { target: { value: 'cast' } })
    await advance(250)
    return { input, retry: screen.getByRole('button', { name: 'Reintentar' }) }
  }

  it('Reintentar from the keyboard puts focus back in the box', async () => {
    const { input, retry } = await failed()
    retry.focus()
    fireEvent.click(retry)
    expect(document.activeElement).toBe(input)
  })

  it('Tab from Reintentar out of the search closes the panel', async () => {
    const { input, retry } = await failed()
    retry.focus()
    fireEvent.blur(retry, { relatedTarget: screen.getByText('fuera') })
    expect(input.getAttribute('aria-expanded')).toBe('false')
  })
})

describe('MenuChip (round 3)', () => {
  it('focus leaving from the chip itself (panel open) closes it', () => {
    render(<><MenuChip label="Precio" renderPanel={() => <p>panel</p>} /><button>fuera</button></>)
    const chip = screen.getByRole('button', { name: 'Precio' })
    chip.focus()
    fireEvent.click(chip)
    expect(screen.getByRole('dialog', { name: 'Precio' })).toBeTruthy()
    fireEvent.blur(chip, { relatedTarget: screen.getByText('fuera') })
    expect(screen.queryByRole('dialog', { name: 'Precio' })).toBeNull()
  })
})

describe('codeFromPaste (round 3)', () => {
  it.each([
    '+51 987 654 321',
    '987-654-321',
    '987 654 321',
    'Código 482910 o 123456',
  ])('«%s» is no code', (text) => {
    expect(codeFromPaste(text)).toBeNull()
  })

  it.each([
    ['Tu código de 6 dígitos es 482910', '482910'],
    ['482 910', '482910'],
    ['Código: 482-910. Vence en 10 min', '482910'],
  ])('«%s» → %s', (text, code) => {
    expect(codeFromPaste(text)).toBe(code)
  })
})

describe('Toast (round 3)', () => {
  function Shower() {
    const { show } = useToast()
    return <button onClick={() => show({ kind: 'done', message: 'Listo', action: { label: 'Deshacer', onClick: vi.fn() } })}>show</button>
  }

  it('a touch does not count as hover: the toast still leaves', async () => {
    render(<ToastProvider><Shower /></ToastProvider>)
    fireEvent.click(screen.getByText('show'))
    const toast = screen.getByTestId('toast')
    fireEvent.pointerEnter(toast, { pointerType: 'touch' })
    fireEvent.mouseEnter(toast) // the compatibility mouse event a tap also sends
    await advance(6000)
    expect(screen.queryByTestId('toast')).toBeNull()
  })

  it('a real mouse hover keeps it', async () => {
    render(<ToastProvider><Shower /></ToastProvider>)
    fireEvent.click(screen.getByText('show'))
    fireEvent.pointerEnter(screen.getByTestId('toast'), { pointerType: 'mouse' })
    await advance(10_000)
    expect(screen.queryByTestId('toast')).not.toBeNull()
  })
})

describe('BarChart (round 3)', () => {
  it('a press that did not focus the chart does not make the next keyboard focus look like a click', () => {
    const data = [3, 2, 6].map((n, i) => ({ label: `${22 + i} nov`, value: n }))
    render(<BarChart label="Veces" data={data} />)
    const g = screen.getByRole('group', { name: 'Veces' })
    fireEvent.pointerDown(g)
    fireEvent.mouseDown(g)
    fireEvent.pointerUp(g)
    fireEvent.mouseUp(g)
    fireEvent.focus(g) // later, from Tab
    expect(screen.getByRole('tooltip')).toBeTruthy()
  })
})

describe('ConfirmDialog (round 3)', () => {
  it('Tab is always handled inside the window (Safari leaks otherwise)', () => {
    render(<ConfirmDialog open title="¿Quitar?" confirmLabel="Quitar" onConfirm={vi.fn()} onCancel={vi.fn()} />)
    const cancel = screen.getByRole('button', { name: 'Cancelar' })
    const confirm = screen.getByRole('button', { name: 'Quitar' })
    cancel.focus()
    expect(fireEvent.keyDown(cancel, { key: 'Tab' })).toBe(false)
    expect(document.activeElement).toBe(confirm)
    expect(fireEvent.keyDown(confirm, { key: 'Tab' })).toBe(false)
    expect(document.activeElement).toBe(cancel)
    expect(fireEvent.keyDown(cancel, { key: 'Tab', shiftKey: true })).toBe(false)
    expect(document.activeElement).toBe(confirm)
  })
})

describe('ChoiceGroup (round 3)', () => {
  it('new options put the tab stop back on the chosen card', () => {
    const a = [{ value: 'a', title: 'A' }, { value: 'b', title: 'B' }]
    const { rerender } = render(<ChoiceGroup label="Estado" options={a} value="a" onChange={vi.fn()} />)
    const [first] = screen.getAllByRole('radio')
    first!.focus()
    fireEvent.keyDown(first!, { key: 'ArrowDown' })
    const c = [{ value: 'x', title: 'X' }, { value: 'y', title: 'Y' }, { value: 'z', title: 'Z' }]
    rerender(<ChoiceGroup label="Estado" options={c} value="z" onChange={vi.fn()} />)
    const stops = screen.getAllByRole('radio').filter((r) => r.getAttribute('tabindex') === '0')
    expect(stops.map((s) => s.textContent)).toEqual(['Z'])
  })
})
