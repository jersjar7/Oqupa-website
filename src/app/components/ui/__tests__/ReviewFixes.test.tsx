// @vitest-environment jsdom
//
// UI-03: the defects an independent review found in the component library.
// Each test failed on the code as reviewed. Browser-only behaviour (paste
// truncation by maxLength, caret position, widths) is checked in real Chrome
// by e2e/components.e2e.ts.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react'
import { useState } from 'react'
import SearchBox, { type SearchResult } from '../SearchBox'
import TextField from '../TextField'
import NumberField from '../NumberField'
import { phoneAsTyped } from '../PhoneField'
import Button from '../Button'
import ChoiceGroup from '../ChoiceGroup'
import CodeField, { RESEND_AFTER_MS } from '../CodeField'
import Switch from '../Switch'
import ConfirmDialog from '../ConfirmDialog'
import { ToastProvider, useToast, useToastLift } from '../Toast'
import BarChart from '../BarChart'
import StepHeader from '../StepHeader'
import EmptyState from '../EmptyState'
import AgencySwitcher from '../AgencySwitcher'

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { cleanup(); vi.useRealTimers() })
const advance = async (ms: number) => { await act(async () => { await vi.advanceTimersByTimeAsync(ms) }) }

const zone = (id: string, title: string): SearchResult => ({ id, kind: 'zone', title })

describe('SearchBox (review)', () => {
  function setup(search: (q: string) => Promise<SearchResult[]>, recents: SearchResult[] = [zone('r1', 'Los Ejidos')]) {
    const onOpen = vi.fn()
    render(<SearchBox recents={recents} search={search} onOpen={onOpen} onOpenAll={vi.fn()} />)
    return { input: screen.getByRole('combobox', { name: 'Buscar' }) as HTMLInputElement, onOpen }
  }

  it('an answer for an older text never shows under newer text', async () => {
    const pending: Record<string, (r: SearchResult[]) => void> = {}
    const { input } = setup((q) => new Promise((res) => { pending[q] = res }))
    fireEvent.focus(input)
    fireEvent.change(input, { target: { value: 'pi' } })
    await advance(200)
    fireEvent.change(input, { target: { value: 'piu' } })
    await advance(50)
    await act(async () => { pending.pi!([zone('a', 'Pilares')]) })
    expect(screen.queryByText('Pilares')).toBeNull()
  })

  it('a failed search says it failed, not «Sin resultados», and can retry', async () => {
    let fail = true
    const search = vi.fn(async () => { if (fail) throw new Error('x'); return [zone('a', 'Castilla')] })
    const { input } = setup(search)
    fireEvent.focus(input)
    fireEvent.change(input, { target: { value: 'cast' } })
    await advance(250)
    expect(screen.queryByText(/Sin resultados/)).toBeNull()
    expect(screen.getByText('No se pudo buscar')).toBeTruthy()
    fail = false
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    await advance(250)
    expect(screen.getByRole('option').textContent).toMatch(/Castilla/)
  })

  it('Esc forgets the highlighted row, so a later Enter does not open it', async () => {
    const { input, onOpen } = setup(async () => [zone('a', 'Castilla')])
    fireEvent.focus(input)
    fireEvent.change(input, { target: { value: 'cast' } })
    await advance(250)
    fireEvent.keyDown(input, { key: 'ArrowDown' })
    fireEvent.keyDown(input, { key: 'Escape' })
    fireEvent.keyDown(input, { key: 'ArrowDown' }) // reopens
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(onOpen).not.toHaveBeenCalled()
  })

  it('leaving the box with Tab closes the panel', () => {
    const { input } = setup(async () => [])
    fireEvent.focus(input)
    expect(input.getAttribute('aria-expanded')).toBe('true')
    fireEvent.blur(input, { relatedTarget: document.body })
    expect(input.getAttribute('aria-expanded')).toBe('false')
  })

  it('focus with no recents opens nothing', () => {
    const { input } = setup(async () => [], [])
    fireEvent.focus(input)
    expect(input.getAttribute('aria-expanded')).toBe('false')
    expect(screen.queryByRole('listbox')).toBeNull()
  })
})

describe('TextField (review)', () => {
  const required = (v: string) => (v.trim() ? null : 'Escribe tu nombre')

  it('after the first blur, the error still waits while the person is typing', () => {
    render(<TextField label="Nombre" validate={required} />)
    const input = screen.getByLabelText('Nombre')
    fireEvent.blur(input)
    expect(screen.getByText('Escribe tu nombre')).toBeTruthy()
    fireEvent.focus(input)
    fireEvent.change(input, { target: { value: 'C' } })
    fireEvent.change(input, { target: { value: '' } })
    expect(screen.queryByText('Escribe tu nombre')).toBeNull()
    fireEvent.blur(input)
    expect(screen.getByText('Escribe tu nombre')).toBeTruthy()
  })
})

describe('NumberField (review)', () => {
  it("keeps the caller's onFocus and onKeyDown", () => {
    const onFocus = vi.fn()
    const onKeyDown = vi.fn()
    render(<NumberField label="Precio" onFocus={onFocus} onKeyDown={onKeyDown} />)
    const input = screen.getByLabelText('Precio')
    fireEvent.focus(input)
    fireEvent.keyDown(input, { key: '5' })
    expect(onFocus).toHaveBeenCalled()
    expect(onKeyDown).toHaveBeenCalled()
  })
})

describe('phoneAsTyped (review)', () => {
  it('a digit typed in the middle keeps the caret right after it', () => {
    // "987 654 321" with the caret after "987 6", "1" typed → "987 615 432 1" is cut to 9 digits.
    expect(phoneAsTyped('987 654 32', { text: '987 6154 32', caret: 6 })).toEqual({ digits: '987615432', caret: 6 })
  })

  it('backspace on a space deletes the digit before it', () => {
    expect(phoneAsTyped('987 654', { text: '987654', caret: 3 }, 'backward')).toEqual({ digits: '98654', caret: 2 })
  })

  it('forward delete on a space deletes the digit after it', () => {
    expect(phoneAsTyped('987 654', { text: '987654', caret: 3 }, 'forward')).toEqual({ digits: '98754', caret: 3 })
  })
})

describe('Button (review)', () => {
  it('turning disabled with a reason keeps the same button and its width', () => {
    const { rerender } = render(<Button variant="main" className="w-full">Siguiente</Button>)
    const before = screen.getByRole('button')
    rerender(<Button variant="main" className="w-full" disabled reason="Falta la ubicación">Siguiente</Button>)
    const after = screen.getByRole('button')
    expect(after).toBe(before)
    expect(after.parentElement!.className).toMatch(/(^|\s)w-full(\s|$)/)
  })
})

describe('ChoiceGroup (review)', () => {
  const opts = [
    { value: 'a', title: 'Disponible' },
    { value: 'b', title: 'Reservada' },
    { value: 'c', title: 'Vendida' },
  ] as const
  function H({ onChange = vi.fn() }) {
    const [v, setV] = useState<'a' | 'b' | 'c'>('a')
    return <><ChoiceGroup label="Estado" options={[...opts]} value={v} onChange={(x) => { onChange(x); setV(x) }} /><button>fuera</button></>
  }

  it('arrows choose and move the single tab stop with them', () => {
    const onChange = vi.fn()
    render(<H onChange={onChange} />)
    const [a, b] = screen.getAllByRole('radio')
    a!.focus()
    fireEvent.keyDown(a!, { key: 'ArrowDown' })
    expect(onChange).toHaveBeenCalledWith('b')
    expect(document.activeElement).toBe(b)
    fireEvent.blur(b!)
    const stops = screen.getAllByRole('radio').filter((r) => r.getAttribute('tabindex') === '0')
    expect(stops).toEqual([b])
    expect(b!.getAttribute('aria-checked')).toBe('true')
  })
})

describe('CodeField (review)', () => {
  const box = () => screen.getByLabelText('Código de 6 dígitos') as HTMLInputElement

  it('a paste with spaces or words keeps every digit (paste handled before maxLength cuts it)', () => {
    const onComplete = vi.fn()
    render(<CodeField status="idle" onComplete={onComplete} />)
    const data = { getData: () => 'Tu código es 482 910' }
    fireEvent.paste(box(), { clipboardData: data })
    expect(box().value).toBe('482910')
    expect(onComplete).toHaveBeenCalledWith('482910')
  })

  it('"Enviar otro" starts the one-minute wait again (Cambiar número stays)', async () => {
    const onResend = vi.fn()
    render(<CodeField status="idle" onComplete={vi.fn()} onResend={onResend} />)
    await advance(RESEND_AFTER_MS)
    const help = () => screen.getByRole('button', { name: '¿No te llegó el código?' })
    fireEvent.click(help())
    fireEvent.click(screen.getByRole('button', { name: 'Enviar otro' }))
    fireEvent.click(help())
    expect(screen.queryByRole('button', { name: 'Enviar otro' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Cambiar número' })).toBeTruthy()
    await advance(RESEND_AFTER_MS)
    expect(screen.getByRole('button', { name: 'Enviar otro' })).toBeTruthy()
    expect(onResend).toHaveBeenCalledTimes(1)
  })

  it('a digit typed during the 300 ms after a wrong code is not wiped', async () => {
    render(<CodeField status="wrong" initialCode="123456" onComplete={vi.fn()} />)
    await advance(100)
    fireEvent.change(box(), { target: { value: '7' } })
    await advance(300)
    expect(box().value).toBe('7')
  })
})

describe('Switch (review)', () => {
  it('ignores clicks while a save is still running', () => {
    const onChange = vi.fn(() => new Promise<void>(() => {}))
    render(<Switch label="Avisos" checked={false} onChange={onChange} />)
    const s = screen.getByRole('switch', { name: 'Avisos' })
    fireEvent.click(s)
    fireEvent.click(s)
    expect(onChange).toHaveBeenCalledTimes(1)
    expect(s.getAttribute('aria-busy')).toBe('true')
  })

  it('"No se pudo guardar" leaves after 4 s, like the toast', async () => {
    const onChange = vi.fn(async () => { throw new Error('x') })
    render(<Switch label="Avisos" checked={false} onChange={onChange} />)
    await act(async () => { fireEvent.click(screen.getByRole('switch', { name: 'Avisos' })) })
    expect(screen.getByText('No se pudo guardar')).toBeTruthy()
    await advance(4000)
    expect(screen.queryByText('No se pudo guardar')).toBeNull()
  })
})

describe('ConfirmDialog (review)', () => {
  it('when saving starts with focus on Cancelar, focus stays inside the window', () => {
    function H({ saving }: { saving: boolean }) {
      return <ConfirmDialog open title="¿Quitar?" confirmLabel="Quitar" saving={saving} onConfirm={vi.fn()} onCancel={vi.fn()} />
    }
    const { rerender } = render(<H saving={false} />)
    const dialog = screen.getByRole('alertdialog')
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Cancelar' }))
    rerender(<H saving />)
    // Safari drops focus from a button that turns disabled; focus must be on
    // something inside that can still hold it.
    expect(dialog.contains(document.activeElement)).toBe(true)
    expect((document.activeElement as HTMLButtonElement).disabled).toBe(false)
  })
})

describe('Toast (review)', () => {
  function Shower() {
    const { show } = useToast()
    return <button onClick={() => show({ kind: 'done', message: 'Marcada como vendida', action: { label: 'Deshacer', onClick: vi.fn() } })}>show</button>
  }

  it('stays while Deshacer has keyboard focus', async () => {
    render(<ToastProvider><Shower /></ToastProvider>)
    fireEvent.click(screen.getByText('show'))
    const undo = screen.getByRole('button', { name: 'Deshacer' })
    fireEvent.focus(undo)
    await advance(10_000)
    expect(screen.queryByTestId('toast')).not.toBeNull()
    fireEvent.blur(undo)
    await advance(6000)
    expect(screen.queryByTestId('toast')).toBeNull()
  })

  it('a page with a bottom main button can lift the toast above it', () => {
    function Page() { useToastLift(76); return null }
    const { unmount } = render(<ToastProvider><Page /></ToastProvider>)
    const region = screen.getByTestId('toast-region')
    expect(region.style.bottom).toMatch(/76px/)
    unmount()
  })
})

describe('BarChart (review)', () => {
  const data = [3, 2, 6, 4].map((n, i) => ({ label: `${22 + i} nov`, value: n }))

  it('a mouse click does not draw the keyboard ring or open a tooltip', () => {
    render(<BarChart label="Veces" data={data} />)
    const g = screen.getByRole('group', { name: 'Veces' })
    fireEvent.pointerDown(g)
    fireEvent.mouseDown(g)
    fireEvent.focus(g)
    expect(g.querySelector('.ring-2')).toBeNull()
    expect(screen.queryByRole('tooltip')).toBeNull()
  })

  it("the first bar's tooltip starts at the bar, not half off the left", () => {
    render(<BarChart label="Veces" data={data} demoActive={0} />)
    const tip = screen.getByRole('tooltip')
    expect(tip.className).not.toMatch(/-translate-x-1\/2/)
    expect(tip.style.left).toBe('0px')
  })
})

describe('StepHeader (review)', () => {
  it('the clickable steps are not inside the progressbar', () => {
    render(<StepHeader current={3} onStep={vi.fn()} />)
    const pb = screen.getByRole('progressbar')
    expect(pb.querySelectorAll('button')).toHaveLength(0)
    expect(screen.getByRole('button', { name: 'Ir al paso 1' })).toBeTruthy()
  })
})

describe('EmptyState (review)', () => {
  it('orange is only for Publicar', () => {
    render(<EmptyState icon="house" title="Nada aquí" action={{ label: 'Explorar el mapa', onClick: vi.fn(), variant: 'publish' as never }} />)
    expect(screen.getByRole('button', { name: 'Explorar el mapa' }).getAttribute('data-variant')).toBe('main')
  })
})

describe('AgencySwitcher (review)', () => {
  it('with no accounts it draws nothing instead of crashing', () => {
    const { container } = render(<AgencySwitcher accounts={[]} currentId="x" onSwitch={vi.fn()} />)
    expect(container.innerHTML).toBe('')
  })
})
