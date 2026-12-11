// @vitest-environment jsdom
//
// UI-03, second review. Each test failed on the code as reviewed. Safari-only
// and layout behaviour is checked in e2e/components.e2e.ts (WebKit + Chrome).
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react'
import { useState } from 'react'
import SearchBox, { type SearchResult } from '../SearchBox'
import TextField from '../TextField'
import CodeField, { codeFromPaste } from '../CodeField'
import { DataTable, DataRow } from '../DataTable'
import ConfirmDialog from '../ConfirmDialog'
import Button from '../Button'
import { MenuChip } from '../Chip'

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { cleanup(); vi.useRealTimers() })
const advance = async (ms: number) => { await act(async () => { await vi.advanceTimersByTimeAsync(ms) }) }

describe('SearchBox (round 2)', () => {
  const recents: SearchResult[] = [{ id: 'r', kind: 'zone', title: 'Los Ejidos' }]

  it('pressing Reintentar, the panel or the Recientes heading never takes focus from the box', async () => {
    render(<SearchBox recents={recents} search={async () => { throw new Error('x') }} onOpen={vi.fn()} onOpenAll={vi.fn()} />)
    const input = screen.getByRole('combobox', { name: 'Buscar' })
    fireEvent.focus(input)
    // Recientes heading: a press is not a way out.
    expect(fireEvent.mouseDown(screen.getByText('Recientes'))).toBe(false)
    fireEvent.change(input, { target: { value: 'cast' } })
    await advance(250)
    expect(fireEvent.mouseDown(screen.getByRole('button', { name: 'Reintentar' }))).toBe(false)
    expect(fireEvent.mouseDown(screen.getByText('No se pudo buscar'))).toBe(false)
  })

  it('Esc never clears the text (the browser does, on a second Esc, unless stopped)', () => {
    render(<SearchBox recents={recents} search={async () => []} onOpen={vi.fn()} onOpenAll={vi.fn()} />)
    const input = screen.getByRole('combobox', { name: 'Buscar' })
    fireEvent.focus(input)
    fireEvent.change(input, { target: { value: 'cast' } })
    expect(fireEvent.keyDown(input, { key: 'Escape' })).toBe(false)
    expect(fireEvent.keyDown(input, { key: 'Escape' })).toBe(false)
  })
})

describe('TextField (round 2)', () => {
  const required = (v: string) => (v.trim() ? null : 'Escribe tu nombre')

  function Form() {
    const [v, setV] = useState('')
    const [submits, setSubmits] = useState(0)
    return (
      <form onSubmit={(e) => { e.preventDefault(); setSubmits((n) => n + 1) }}>
        <TextField label="Nombre" value={v} onChange={(e) => setV(e.target.value)} validate={required} showErrors={submits > 0} submitCount={submits} />
        <button type="submit">Siguiente</button>
      </form>
    )
  }

  it('Enter in the field submits and shows the error, though the field still has focus', () => {
    render(<Form />)
    const input = screen.getByLabelText('Nombre')
    input.focus()
    fireEvent.change(input, { target: { value: 'C' } })
    fireEvent.change(input, { target: { value: ' ' } })
    fireEvent.submit(input.closest('form')!)
    expect(screen.getByText('Escribe tu nombre')).toBeTruthy()
    // A second Siguiente after more typing shows it again too.
    fireEvent.change(input, { target: { value: '' } })
    expect(screen.queryByText('Escribe tu nombre')).toBeNull()
    fireEvent.submit(input.closest('form')!)
    expect(screen.getByText('Escribe tu nombre')).toBeTruthy()
  })

  it('autofill (a change without focus) does not count as typing', () => {
    function H({ show }: { show: boolean }) {
      const [v, setV] = useState('')
      return <TextField label="Nombre" value={v} onChange={(e) => setV(e.target.value)} validate={required} showErrors={show} />
    }
    const { rerender } = render(<H show={false} />)
    const input = screen.getByLabelText('Nombre')
    expect(document.activeElement).not.toBe(input)
    fireEvent.change(input, { target: { value: 'x' } })
    fireEvent.change(input, { target: { value: ' ' } })
    rerender(<H show />)
    expect(screen.getByText('Escribe tu nombre')).toBeTruthy()
  })
})

describe('CodeField paste (round 2)', () => {
  it.each([
    ['Tu código de 6 dígitos es 482910', '482910'],
    ['482 910', '482910'],
    ['482-910', '482910'],
    ['Código: 482910. No lo compartas. 24 h', '482910'],
  ])('«%s» → %s', (text, code) => {
    expect(codeFromPaste(text)).toBe(code)
  })

  it('a full code pasted replaces what was in the field', () => {
    const onComplete = vi.fn()
    render(<CodeField status="idle" initialCode="12" onComplete={onComplete} />)
    const box = screen.getByLabelText('Código de 6 dígitos') as HTMLInputElement
    box.setSelectionRange(2, 2)
    fireEvent.paste(box, { clipboardData: { getData: () => 'Tu código de 6 dígitos es 482910' } })
    expect(box.value).toBe('482910')
    expect(onComplete).toHaveBeenCalledWith('482910')
  })
})

describe('DataRow (round 2)', () => {
  it('a click inside a window opened from the row (a portal) does not open the row', () => {
    const onOpen = vi.fn()
    render(
      <DataTable columns={['Propiedad']} label="Propiedades">
        <DataRow label="Casa" onOpen={onOpen}>
          <td>
            Casa
            <ConfirmDialog open title="¿Eliminar?" confirmLabel="Eliminar" onConfirm={vi.fn()} onCancel={vi.fn()} />
          </td>
        </DataRow>
      </DataTable>,
    )
    fireEvent.click(screen.getByRole('alertdialog').querySelector('h2')!)
    expect(onOpen).not.toHaveBeenCalled()
  })
})

describe('Button (round 2)', () => {
  it('concept buttons do not submit a form unless asked', () => {
    render(<Button variant="main">Enviar</Button>)
    expect(screen.getByRole('button').getAttribute('type')).toBe('button')
  })

  it('disabled with a reason stays focusable, so the reason is read, and ignores clicks', () => {
    const onClick = vi.fn()
    render(<Button variant="main" disabled reason="Escribe un mensaje" onClick={onClick}>Enviar</Button>)
    const b = screen.getByRole('button', { name: 'Enviar' }) as HTMLButtonElement
    expect(b.disabled).toBe(false)
    expect(b.getAttribute('aria-disabled')).toBe('true')
    b.focus()
    expect(document.activeElement).toBe(b)
    fireEvent.click(b)
    expect(onClick).not.toHaveBeenCalled()
  })
})

describe('MenuChip (round 2)', () => {
  it('Tab out of its panel closes it, like the menus', () => {
    render(
      <>
        <MenuChip label="Precio" renderPanel={() => <input aria-label="Desde" />} />
        <button>fuera</button>
      </>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Precio' }))
    const from = screen.getByLabelText('Desde')
    fireEvent.blur(from, { relatedTarget: screen.getByText('fuera') })
    expect(screen.queryByRole('dialog', { name: 'Precio' })).toBeNull()
  })
})
