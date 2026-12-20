// @vitest-environment jsdom
// PE-06 (concept F4, F92–F94): the districts of all of Peru. Opens on the
// provincia where the person works (Piura › Piura when nothing is chosen);
// the breadcrumb climbs to Perú and the departamentos; the search finds any
// district with its provincia and departamento, and the urbanizaciones;
// chips across departamentos; LISTO counts; 65 at most; nothing kept until LISTO.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, within } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { PeruPlaces, type PlacesJson } from '@/lib/map/peruPlaces'
import { NationalDistrictChoice } from '@/lib/map/nationalDistricts'

vi.mock('../DistrictPickerMap', () => ({
  default: ({ province, onToggle }: { province: string; onToggle: (c: string) => void }) => (
    <div data-testid="map">
      <span data-testid="map-province">{province}</span>
      <button type="button" onClick={() => onToggle('PE040126')}>map-click-yanahuara</button>
    </div>
  ),
}))

beforeEach(() => {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true }
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false }
})

import NationalDistrictPicker from '../NationalDistrictPicker'

const json = JSON.parse(readFileSync(resolve(__dirname, '../../../../../../public/boundaries/lugares.json'), 'utf8')) as PlacesJson
const names = new NationalDistrictChoice(PeruPlaces.fromJson(json))
const CAYMA = 'PE040103'; const YANAHUARA = 'PE040126'; const PIURA = 'PE200101'; const CASTILLA = 'PE200104'

function open(initial: string[] = []) {
  const onDone = vi.fn(); const onCancel = vi.fn()
  render(<NationalDistrictPicker isOpen title="Tus distritos" initial={initial} onDone={onDone} onCancel={onCancel} names={names} />)
  return { onDone, onCancel }
}
const tick = (name: RegExp) => screen.getByRole('checkbox', { name })
const listo = () => screen.getByRole('button', { name: /^listo/i })

describe('NationalDistrictPicker', () => {
  it('nothing chosen: Piura › Piura, the city first, LISTO off and says why', () => {
    open()
    const crumbs = screen.getByRole('navigation', { name: 'Dónde estás' })
    expect(within(crumbs).getByRole('button', { name: 'Perú' })).toBeTruthy()
    expect(within(crumbs).getByRole('button', { name: 'Piura' })).toBeTruthy()
    expect(screen.getByText('Provincia de Piura')).toBeTruthy()
    expect(screen.getAllByRole('checkbox')[0]!.textContent).toBe('Piura')
    expect(listo().getAttribute('aria-disabled')).toBe('true')
    expect(screen.getByText('Elige al menos un distrito.')).toBeTruthy()
  })

  it('climbs to Perú: departamentos with choices first, then all 25', () => {
    open([PIURA, CASTILLA])
    fireEvent.click(within(screen.getByRole('navigation', { name: 'Dónde estás' })).getByRole('button', { name: 'Perú' }))
    const chosen = screen.getByRole('region', { name: 'Con distritos elegidos' })
    expect(within(chosen).getByText('2 elegidos: Piura, Castilla')).toBeTruthy()
    expect(within(screen.getByRole('region', { name: 'Departamentos' })).getAllByRole('button')).toHaveLength(25)
  })

  it('Arequipa › Arequipa: Cayma and Yanahuara, chips across departamentos, LISTO gives codes', () => {
    const { onDone } = open([PIURA])
    fireEvent.click(within(screen.getByRole('navigation', { name: 'Dónde estás' })).getByRole('button', { name: 'Perú' }))
    fireEvent.click(within(screen.getByRole('region', { name: 'Departamentos' })).getByRole('button', { name: 'Arequipa' }))
    fireEvent.click(screen.getByRole('button', { name: /^Arequipa/ }))
    expect(screen.getByTestId('map-province').textContent).toBe('PE0401')
    fireEvent.click(tick(/^Cayma$/))
    fireEvent.click(screen.getByText('map-click-yanahuara'))
    expect(screen.getByText('Provincia de Arequipa · 2 elegidos')).toBeTruthy()
    const chips = screen.getByLabelText('Elegidos')
    expect(within(chips).getByText('Cayma')).toBeTruthy()
    expect(within(chips).getByText('Piura')).toBeTruthy()
    fireEvent.click(listo())
    expect(onDone).toHaveBeenCalledWith([PIURA, CAYMA, YANAHUARA])
  })

  it('search: every Salitral with its place; an urbanización answers with its district', () => {
    open()
    const box = screen.getByPlaceholderText('Busca un distrito o urbanización')
    fireEvent.change(box, { target: { value: 'salitral' } })
    expect(tick(/Salitral.*Morropón, Piura/)).toBeTruthy()
    expect(tick(/Salitral.*Sullana, Piura/)).toBeTruthy()
    fireEvent.change(box, { target: { value: 'miraflores' } })
    expect(tick(/Miraflores.*Arequipa, Arequipa/)).toBeTruthy()
    expect(tick(/Urb\. Miraflores.*Castilla · Piura, Piura/)).toBeTruthy()
  })

  it('no result: VER LOS DEPARTAMENTOS goes to Perú', () => {
    open()
    fireEvent.change(screen.getByPlaceholderText('Busca un distrito o urbanización'), { target: { value: 'zzzz' } })
    expect(screen.getByText('Sin resultados para «zzzz»')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Ver los departamentos' }))
    expect(screen.getByRole('region', { name: 'Departamentos' })).toBeTruthy()
  })

  it('65 across departamentos: a 66th is refused and says so', () => {
    const piura = names.provinces('PE20').flatMap((p) => names.districts(p))
    open(piura)
    fireEvent.change(screen.getByPlaceholderText('Busca un distrito o urbanización'), { target: { value: 'cayma' } })
    fireEvent.click(tick(/^Cayma/))
    expect(screen.getByRole('alert').textContent).toBe('Elige hasta 65 distritos.')
    expect(listo().textContent).toContain('65 distritos')
  })

  it('the list cannot be read: says so, with REINTENTAR (hostile review r1 #1)', async () => {
    const nd = await import('@/lib/map/nationalDistricts')
    const spy = vi.spyOn(nd.PeruPlacesLoader, 'load').mockRejectedValueOnce(new Error('offline'))
    render(<NationalDistrictPicker isOpen title="Tus distritos" initial={[]} onDone={vi.fn()} onCancel={vi.fn()} />)
    expect(await screen.findByText('No pudimos abrir la lista de distritos. Inténtalo de nuevo.')).toBeTruthy()
    spy.mockResolvedValueOnce(names.places)
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByText('Provincia de Piura')).toBeTruthy()
    spy.mockRestore()
    nd._setNationalDistrictsForTests(null)
  })

  it('CANCELAR keeps what was there', () => {
    const { onDone, onCancel } = open([CAYMA])
    fireEvent.click(tick(/^Yanahuara/))
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(onCancel).toHaveBeenCalled()
    expect(onDone).not.toHaveBeenCalled()
  })
})
