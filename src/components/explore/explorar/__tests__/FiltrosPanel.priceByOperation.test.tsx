// @vitest-environment jsdom
// FIX-O-w (concept batch O: A2 w-x-filters, A3 w-x-filters-rent, L9
// m-w-filters, L10 m-w-filters-rent; switch webMapAllDefault): with «Todas»,
// Precio is only the hint line; Alquilar is «Precio al mes» in soles; Comprar
// is dollars; the separate dollars/soles switch is gone.
import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent, within } from '@testing-library/react'
import FiltrosPanel from '../FiltrosPanel'
import { filterListings } from '@/hooks/useMapFilters'
import { keepOperation } from '@/lib/map/mapAll'
import { priceThatApplies } from '@/lib/map/priceByOperation'
import { mapListing } from '@/lib/map/__tests__/mapListingFixture'
import type { MapFilters } from '@/types/explore'

const base: MapFilters = { operationType: null, rentalDurationType: null, propertyTypes: [], priceMin: null, priceMax: null, priceCurrency: 'USD', bedroomsMin: null, publishedBy: null }
const items = [
  mapListing({ id: 'v1', type: 'casa', operation: 'venta', amount: 150000 }),
  mapListing({ id: 'v2', type: 'casa', operation: 'venta', amount: 320000 }),
  mapListing({ id: 'a1', type: 'casa', operation: 'alquiler', rental: 'longTerm', currency: 'PEN', amount: 1800 }),
  mapListing({ id: 'a2', type: 'casa', operation: 'alquiler', rental: 'longTerm', currency: 'PEN', amount: 3500 }),
]
const countFor = (d: MapFilters) => filterListings(keepOperation(items, d.operationType), priceThatApplies(d), 3.7).length

function setup(start: Partial<MapFilters> = {}, variant: 'window' | 'sheet' = 'window', allOperations = true) {
  const onApply = vi.fn()
  render(<FiltrosPanel variant={variant} allOperations={allOperations} filters={{ ...base, ...start }} countFor={countFor} onApply={onApply} onClose={() => {}} />)
  return { onApply }
}
const op = (name: string) => fireEvent.click(within(screen.getByRole('group', { name: 'Operación' })).getByRole('button', { name }))
const HINT = 'Elige Comprar o Alquilar para filtrar por precio.'
const PLAZO_HINT = 'Elige un plazo para filtrar por precio.'
const plazo = (name: string) => fireEvent.click(within(screen.getByRole('group', { name: 'Plazo' })).getByRole('button', { name }))
const type = (label: string, v: string) => fireEvent.change(screen.getByLabelText(label), { target: { value: v } })

describe('FiltrosPanel — Precio follows Operación (webMapAllDefault)', () => {
  for (const variant of ['window', 'sheet'] as const) {
    it(`${variant}: «Todas» shows the hint line and no price boxes`, () => {
      setup({}, variant)
      expect(screen.getByRole('heading', { name: 'Precio' })).toBeTruthy()
      expect(screen.getByText(HINT)).toBeTruthy()
      expect(screen.queryByLabelText('Desde')).toBeNull()
      expect(screen.queryByLabelText('Hasta')).toBeNull()
      expect(screen.queryByRole('radiogroup', { name: 'Moneda del precio' })).toBeNull()
    })
  }
  it('the hint is ink, not grey (batch O breaker)', () => {
    setup()
    expect(screen.getByText(HINT).className).toMatch(/text-ink(\s|$)/)
  })
  it('Alquilar, Largo plazo: «Precio al mes», Desde and Hasta in soles, and they filter rentals', () => {
    const { onApply } = setup()
    op('Alquilar')
    plazo('Largo plazo')
    expect(screen.getByRole('heading', { name: 'Precio al mes' })).toBeTruthy()
    expect(screen.queryByRole('radiogroup', { name: 'Moneda del precio' })).toBeNull()
    expect(screen.queryByText(HINT)).toBeNull()
    expect(screen.getAllByText('S/.')).toHaveLength(2)
    expect(screen.queryByText('US$')).toBeNull()
    type('Hasta', '2500')
    fireEvent.click(screen.getByRole('button', { name: 'Ver 1 propiedad' }))
    expect(onApply).toHaveBeenCalledWith(expect.objectContaining({ operationType: 'alquiler', priceMax: 2500, priceCurrency: 'PEN' }))
  })
  it('Comprar: «Precio» in dollars, as before', () => {
    const { onApply } = setup()
    op('Comprar')
    expect(screen.getByRole('heading', { name: 'Precio' })).toBeTruthy()
    expect(screen.getAllByText('US$')).toHaveLength(2)
    expect(screen.queryByRole('radiogroup', { name: 'Moneda del precio' })).toBeNull()
    type('Desde', '200000')
    fireEvent.click(screen.getByRole('button', { name: 'Ver 1 propiedad' }))
    expect(onApply).toHaveBeenCalledWith(expect.objectContaining({ operationType: 'venta', priceMin: 200000, priceCurrency: 'USD' }))
  })
  it('switching kinds clears a price that no longer applies — boxes and draft', () => {
    const { onApply } = setup({ operationType: 'alquiler', rentalDurationType: 'longTerm', priceMin: 800, priceMax: 2500, priceCurrency: 'PEN' })
    expect((screen.getByLabelText('Desde') as HTMLInputElement).value).toBe('800')
    op('Comprar')
    expect((screen.getByLabelText('Desde') as HTMLInputElement).value).toBe('')
    expect((screen.getByLabelText('Hasta') as HTMLInputElement).value).toBe('')
    op('Alquilar')
    plazo('Largo plazo')
    expect((screen.getByLabelText('Desde') as HTMLInputElement).value).toBe('')
    op('Todas')
    fireEvent.click(screen.getByRole('button', { name: 'Ver 4 propiedades' }))
    expect(onApply).toHaveBeenCalledWith(expect.objectContaining({ operationType: null, priceMin: null, priceMax: null }))
  })
  it('«Todas» filters nothing by price, and a stale price is not applied', () => {
    const { onApply } = setup({ priceMin: 1000000 })
    fireEvent.click(screen.getByRole('button', { name: 'Ver 4 propiedades' }))
    expect(onApply).toHaveBeenCalledWith(expect.objectContaining({ operationType: null, priceMin: null, priceMax: null }))
  })
  it('Limpiar from Alquilar with a price: back to the hint; a later Comprar price is in dollars', () => {
    const { onApply } = setup({ operationType: 'alquiler', rentalDurationType: 'longTerm', priceMin: 800, priceCurrency: 'PEN' })
    fireEvent.click(screen.getByRole('button', { name: 'Limpiar' }))
    expect(screen.getByText(HINT)).toBeTruthy()
    op('Comprar')
    expect(screen.getAllByText('US$')).toHaveLength(2)
    type('Desde', '200000')
    fireEvent.click(screen.getByRole('button', { name: 'Ver 1 propiedad' }))
    expect(onApply).toHaveBeenCalledWith(expect.objectContaining({ operationType: 'venta', priceMin: 200000, priceCurrency: 'USD' }))
  })
  it('switch off: the dollars/soles switch stays, as before', () => {
    setup({ operationType: 'venta' }, 'window', false)
    expect(screen.getByRole('radiogroup', { name: 'Moneda del precio' })).toBeTruthy()
    expect(screen.getByLabelText('Desde')).toBeTruthy()
    expect(screen.queryByText(HINT)).toBeNull()
  })
})

// FIX-P-w (concept batch P: A3 w-x-filters-rent, A4 w-x-filters-rent-any, A5
// w-x-filters-rent-short, L10–L12 m-w-filters-rent*): the Plazo stays under
// Alquilar and the price follows it — a hint with «Todos», «Precio al mes» with
// Largo plazo, «Precio por noche» with Corto plazo, all in soles.
describe('FiltrosPanel — the price follows the Plazo (batch P)', () => {
  const stays = [
    mapListing({ id: 'm1', type: 'casa', operation: 'alquiler', rental: 'longTerm', currency: 'PEN', amount: 1800 }),
    mapListing({ id: 'm2', type: 'departamento', operation: 'alquiler', rental: 'longTerm', currency: 'PEN', amount: 250 }),
    mapListing({ id: 'n1', type: 'casa', operation: 'alquiler', rental: 'shortTerm', currency: 'PEN', amount: 150 }),
    mapListing({ id: 'n2', type: 'hospedaje', operation: 'alquiler', rental: 'shortTerm', currency: 'PEN', amount: 450 }),
    mapListing({ id: 'v1', type: 'casa', operation: 'venta', amount: 150000 }),
  ]
  const countStays = (d: MapFilters) => filterListings(keepOperation(stays, d.operationType), priceThatApplies(d), 3.7).length
  function open(start: Partial<MapFilters> = {}, variant: 'window' | 'sheet' = 'window') {
    const onApply = vi.fn()
    render(<FiltrosPanel variant={variant} allOperations filters={{ ...base, operationType: 'alquiler', priceCurrency: 'PEN', ...start }} countFor={countStays} onApply={onApply} onClose={() => {}} />)
    return { onApply }
  }
  const pressedIn = (group: string, name: string) =>
    within(screen.getByRole('group', { name: group })).getByRole('button', { name }).getAttribute('aria-pressed')

  for (const variant of ['window', 'sheet'] as const) {
    it(`${variant}: the Plazo row — Todos, Largo plazo, Corto plazo — with «Todos» on: the hint, no boxes`, () => {
      open({}, variant)
      const row = within(screen.getByRole('group', { name: 'Plazo' })).getAllByRole('button').map((b) => b.textContent)
      expect(row).toEqual(['Todos', 'Largo plazo', 'Corto plazo'])
      expect(pressedIn('Plazo', 'Todos')).toBe('true')
      expect(screen.getByRole('heading', { name: 'Precio' })).toBeTruthy()
      expect(screen.getByText(PLAZO_HINT)).toBeTruthy()
      expect(screen.getByText(PLAZO_HINT).className).toMatch(/text-ink(\s|$)/)
      expect(screen.queryByText(HINT)).toBeNull()
      expect(screen.queryByLabelText('Desde')).toBeNull()
      expect(screen.queryByLabelText('Hasta')).toBeNull()
    })
    it(`${variant}: Corto plazo — «Precio por noche» in soles, filtering by the nightly price`, () => {
      const { onApply } = open({}, variant)
      plazo('Corto plazo')
      expect(screen.getByRole('heading', { name: 'Precio por noche' })).toBeTruthy()
      expect(screen.queryByText(PLAZO_HINT)).toBeNull()
      expect(screen.getAllByText('S/.')).toHaveLength(2)
      type('Desde', '80')
      type('Hasta', '300')
      // n1 (S/ 150 a night) only; m2's S/ 250 is a month, not a night.
      fireEvent.click(screen.getByRole('button', { name: 'Ver 1 propiedad' }))
      expect(onApply).toHaveBeenCalledWith(expect.objectContaining({ operationType: 'alquiler', rentalDurationType: 'shortTerm', priceMin: 80, priceMax: 300, priceCurrency: 'PEN' }))
    })
  }
  it('Largo plazo — «Precio al mes», filtering by the monthly price only', () => {
    open()
    plazo('Largo plazo')
    expect(screen.getByRole('heading', { name: 'Precio al mes' })).toBeTruthy()
    type('Hasta', '300')
    // m2 (S/ 250 a month) only; n1's S/ 150 is a night.
    expect(screen.getByRole('button', { name: 'Ver 1 propiedad' })).toBeTruthy()
  })
  it('Corto plazo offers only Casa, Departamento, Alojamiento and Cuarto', () => {
    open()
    plazo('Corto plazo')
    const types = within(screen.getByRole('heading', { name: 'Tipo' }).parentElement!).getAllByRole('button').map((b) => b.textContent)
    expect(types).toEqual(['Casa', 'Departamento', 'Alojamiento', 'Cuarto'])
  })
  it('another Plazo clears a price that no longer applies — boxes and draft', () => {
    const { onApply } = open({ rentalDurationType: 'longTerm', priceMin: 800, priceMax: 2500 })
    expect((screen.getByLabelText('Desde') as HTMLInputElement).value).toBe('800')
    plazo('Corto plazo')
    expect((screen.getByLabelText('Desde') as HTMLInputElement).value).toBe('')
    expect((screen.getByLabelText('Hasta') as HTMLInputElement).value).toBe('')
    type('Hasta', '300')
    plazo('Todos')
    expect(screen.getByText(PLAZO_HINT)).toBeTruthy()
    plazo('Largo plazo')
    expect((screen.getByLabelText('Hasta') as HTMLInputElement).value).toBe('')
    fireEvent.click(screen.getByRole('button', { name: 'Ver 2 propiedades' }))
    expect(onApply).toHaveBeenCalledWith(expect.objectContaining({ rentalDurationType: 'longTerm', priceMin: null, priceMax: null }))
  })
  it('Corto plazo drops a chosen type it does not offer (Local Comercial)', () => {
    const { onApply } = open({ rentalDurationType: 'longTerm', propertyTypes: ['casa', 'local'] })
    plazo('Corto plazo')
    fireEvent.click(screen.getByRole('button', { name: /^Ver / }))
    expect(onApply).toHaveBeenCalledWith(expect.objectContaining({ propertyTypes: ['casa'] }))
  })
  it('sheet: Limpiar on Corto plazo with a price — back to «Todas», no Plazo, no price', () => {
    const { onApply } = open({ rentalDurationType: 'shortTerm', priceMin: 80, priceMax: 300 }, 'sheet')
    fireEvent.click(screen.getByRole('button', { name: 'Limpiar' }))
    expect(screen.queryByRole('group', { name: 'Plazo' })).toBeNull()
    expect(screen.getByText(HINT)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Ver 5 propiedades' }))
    expect(onApply).toHaveBeenCalledWith(expect.objectContaining({ operationType: null, rentalDurationType: null, priceMin: null, priceMax: null }))
  })
  it('switch off: the same Plazo tapped twice changes nothing', () => {
    const onApply = vi.fn()
    render(<FiltrosPanel variant="window" filters={{ ...base, operationType: 'alquiler', rentalDurationType: 'shortTerm', priceMax: 300, priceCurrency: 'PEN' }} countFor={countStays} onApply={onApply} onClose={() => {}} />)
    plazo('Corto plazo')
    plazo('Corto plazo')
    expect((screen.getByLabelText('Hasta') as HTMLInputElement).value).toBe('300')
    expect(pressedIn('Plazo', 'Corto plazo')).toBe('true')
  })
  it('the same Plazo tapped again keeps the price', () => {
    open({ rentalDurationType: 'shortTerm', priceMax: 300 })
    plazo('Corto plazo')
    expect((screen.getByLabelText('Hasta') as HTMLInputElement).value).toBe('300')
  })
  it('Plazo «Todos» applies no price, even one left behind', () => {
    const { onApply } = open({ priceMax: 100 })
    fireEvent.click(screen.getByRole('button', { name: 'Ver 4 propiedades' }))
    expect(onApply).toHaveBeenCalledWith(expect.objectContaining({ rentalDurationType: null, priceMin: null, priceMax: null }))
  })
  it('Comprar and «Todas» stay as built in FIX-O-w: no Plazo row', () => {
    open({ operationType: null })
    expect(screen.queryByRole('group', { name: 'Plazo' })).toBeNull()
    expect(screen.getByText(HINT)).toBeTruthy()
    op('Comprar')
    expect(screen.queryByRole('group', { name: 'Plazo' })).toBeNull()
    expect(screen.getAllByText('US$')).toHaveLength(2)
  })
})
