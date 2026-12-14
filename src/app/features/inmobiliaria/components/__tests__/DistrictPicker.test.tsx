// @vitest-environment jsdom
// NEG-11 — "¿En qué distritos trabajan?" (concept w-districts): the official
// list by province, searchable, a tick per district; on a computer the map
// takes clicks too. The chosen ones show as chips with ×; LISTO counts them.
// Nothing is kept until LISTO; CANCELAR leaves what was there.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, within } from '@testing-library/react'

vi.mock('../DistrictPickerMap', () => ({
  default: ({ selected, onToggle }: { selected: string[]; onToggle: (c: string) => void }) => (
    <div data-testid="map">
      <span data-testid="map-selected">{selected.join(',')}</span>
      <button type="button" onClick={() => onToggle('PE200115')}>map-click-26</button>
    </div>
  ),
}))

// jsdom has no <dialog> methods.
beforeEach(() => {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true }
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false }
})

import DistrictPicker from '../DistrictPicker'

const PIURA = 'PE200101'
const CASTILLA = 'PE200104'
const VEINTISEIS = 'PE200115'

function open(initial: string[] = []) {
  const onDone = vi.fn()
  const onCancel = vi.fn()
  const r = render(<DistrictPicker isOpen initial={initial} onDone={onDone} onCancel={onCancel} />)
  return { onDone, onCancel, ...r }
}
const tick = (name: string) => screen.getByRole('checkbox', { name })
const listo = () => screen.getByRole('button', { name: /^listo/i })

describe('DistrictPicker', () => {
  it('asks the question and says how', () => {
    open()
    expect(screen.getByRole('heading', { name: '¿En qué distritos trabajan?' })).toBeTruthy()
    expect(screen.getByText('Elige de la lista o haz clic en el mapa.')).toBeTruthy()
  })

  it('lists every province with its districts, Piura first, with how many are chosen in each', () => {
    open([PIURA, CASTILLA])
    expect(screen.getByText('Provincia de Piura · 2 elegidos')).toBeTruthy()
    expect(screen.getByText('Provincia de Sullana')).toBeTruthy()
    expect(screen.getAllByRole('checkbox')).toHaveLength(65)
    expect(tick('Piura').getAttribute('aria-checked')).toBe('true')
    expect(tick('Castilla').getAttribute('aria-checked')).toBe('true')
    expect(tick('Catacaos').getAttribute('aria-checked')).toBe('false')
  })

  it('one chosen says "1 elegido"', () => {
    open([PIURA])
    expect(screen.getByText('Provincia de Piura · 1 elegido')).toBeTruthy()
  })

  it('a tick adds a chip and counts it on LISTO; a second tick takes it away', () => {
    open([PIURA])
    expect(listo().textContent).toMatch(/Listo · 1 distrito$/)
    fireEvent.click(tick('Castilla'))
    expect(screen.getByRole('button', { name: 'Quitar Castilla' })).toBeTruthy()
    expect(listo().textContent).toMatch(/Listo · 2 distritos$/)
    fireEvent.click(tick('Castilla'))
    expect(screen.queryByRole('button', { name: 'Quitar Castilla' })).toBeNull()
  })

  it('the chip × removes the district', () => {
    open([PIURA, CASTILLA])
    fireEvent.click(screen.getByRole('button', { name: 'Quitar Piura' }))
    expect(tick('Piura').getAttribute('aria-checked')).toBe('false')
    expect(listo().textContent).toMatch(/1 distrito$/)
  })

  it('a click on the map adds the district; the map shows what is chosen', () => {
    open([PIURA])
    expect(screen.getByTestId('map-selected').textContent).toBe(PIURA)
    fireEvent.click(screen.getByText('map-click-26'))
    expect(tick('Veintiséis de Octubre').getAttribute('aria-checked')).toBe('true')
    expect(screen.getByTestId('map-selected').textContent).toBe(`${PIURA},${VEINTISEIS}`)
  })

  it('LISTO gives the codes in the order chosen', () => {
    const { onDone } = open([CASTILLA])
    fireEvent.click(tick('Piura'))
    fireEvent.click(screen.getByText('map-click-26'))
    fireEvent.click(listo())
    expect(onDone).toHaveBeenCalledWith([CASTILLA, PIURA, VEINTISEIS])
  })

  it('none chosen: LISTO is disabled and says why', () => {
    const { onDone } = open()
    expect(listo().getAttribute('aria-disabled')).toBe('true')
    expect(screen.getByText('Elige al menos un distrito.')).toBeTruthy()
    fireEvent.click(listo())
    expect(onDone).not.toHaveBeenCalled()
  })

  it('CANCELAR closes without keeping anything', () => {
    const { onDone, onCancel } = open([PIURA])
    fireEvent.click(tick('Castilla'))
    fireEvent.click(screen.getByRole('button', { name: /^cancelar$/i }))
    expect(onCancel).toHaveBeenCalled()
    expect(onDone).not.toHaveBeenCalled()
  })

  it('the search keeps only the districts that match, ignoring accents', () => {
    open()
    fireEvent.change(screen.getByLabelText('Busca un distrito'), { target: { value: 'veintiseis' } })
    const boxes = screen.getAllByRole('checkbox')
    expect(boxes).toHaveLength(1)
    expect(within(boxes[0]!).getByText('Veintiséis de Octubre')).toBeTruthy()
  })

  it('a search that finds nothing says so', () => {
    open()
    fireEvent.change(screen.getByLabelText('Busca un distrito'), { target: { value: 'lima' } })
    expect(screen.getByText('No encontramos ese distrito.')).toBeTruthy()
  })

  it('a search result found by its province says the province', () => {
    open()
    fireEvent.change(screen.getByLabelText('Busca un distrito'), { target: { value: 'salitral' } })
    expect(screen.getByRole('checkbox', { name: 'Salitral (Morropón)' })).toBeTruthy()
    expect(screen.getByRole('checkbox', { name: 'Salitral (Sullana)' })).toBeTruthy()
  })
})
