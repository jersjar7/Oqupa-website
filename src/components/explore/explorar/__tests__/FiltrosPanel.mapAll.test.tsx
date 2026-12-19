// @vitest-environment jsdom
// MAP-ALL-w (ADR-100; concept A2 w-x-filters, L9 m-w-filters): with
// `webMapAllDefault` on, «Operación» comes first — Todas, Comprar, Alquilar —
// and agrees with the map's chips; the count follows the draft's operation;
// Limpiar goes back to Todas. The phone sheet: ×, Filtros, Limpiar on top.
import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent, within } from '@testing-library/react'
import FiltrosPanel from '../FiltrosPanel'
import { filterListings } from '@/hooks/useMapFilters'
import { keepOperation } from '@/lib/map/mapAll'
import { mapListing } from '@/lib/map/__tests__/mapListingFixture'
import type { MapFilters } from '@/types/explore'

const base: MapFilters = { operationType: null, rentalDurationType: null, propertyTypes: [], priceMin: null, priceMax: null, priceCurrency: 'USD', bedroomsMin: null, publishedBy: null }
const items = [
  mapListing({ id: 'casaV', type: 'casa', operation: 'venta' }),
  mapListing({ id: 'depaV', type: 'departamento', operation: 'venta' }),
  mapListing({ id: 'casaA', type: 'casa', operation: 'alquiler', rental: 'longTerm', currency: 'PEN', amount: 1800 }),
  mapListing({ id: 'cuartoA', type: 'habitacion', operation: 'alquiler', rental: 'longTerm', currency: 'PEN', amount: 500 }),
]
const countFor = (d: MapFilters) => filterListings(keepOperation(items, d.operationType), d).length

function setup(start: Partial<MapFilters> = {}, variant: 'window' | 'sheet' = 'window', allOperations = true) {
  const onApply = vi.fn()
  render(<FiltrosPanel variant={variant} allOperations={allOperations} filters={{ ...base, ...start }} countFor={countFor} onApply={onApply} onClose={() => {}} />)
  return { onApply }
}
const opGroup = () => within(screen.getByRole('group', { name: 'Operación' }))

describe('FiltrosPanel — Operación (webMapAllDefault)', () => {
  it('Operación comes first, on Todas, and counts both kinds', () => {
    setup()
    const headings = screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)
    expect(headings[0]).toBe('Operación')
    expect(opGroup().getByRole('button', { name: 'Todas' }).getAttribute('aria-pressed')).toBe('true')
    expect(opGroup().getByRole('button', { name: 'Comprar' }).getAttribute('aria-pressed')).toBe('false')
    expect(screen.getByRole('button', { name: 'Ver 4 propiedades' })).toBeTruthy()
  })
  it('agrees with the chip the map has on', () => {
    setup({ operationType: 'alquiler' })
    expect(opGroup().getByRole('button', { name: 'Alquilar' }).getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByRole('heading', { name: 'Plazo' })).toBeTruthy()
  })
  it('the count and the applied draft follow the operation', () => {
    const { onApply } = setup()
    fireEvent.click(opGroup().getByRole('button', { name: 'Comprar' }))
    expect(screen.getByRole('button', { name: 'Ver 2 propiedades' })).toBeTruthy()
    fireEvent.click(opGroup().getByRole('button', { name: 'Todas' }))
    expect(screen.getByRole('button', { name: 'Ver 4 propiedades' })).toBeTruthy()
    fireEvent.click(opGroup().getByRole('button', { name: 'Alquilar' }))
    fireEvent.click(screen.getByRole('button', { name: 'Ver 2 propiedades' }))
    expect(onApply).toHaveBeenCalledWith(expect.objectContaining({ operationType: 'alquiler' }))
  })
  it('Todas offers every type; Comprar drops the rent-only ones from the draft', () => {
    const { onApply } = setup({ propertyTypes: ['habitacion', 'casa'] })
    expect(screen.getByRole('button', { name: 'Cuarto' })).toBeTruthy()
    fireEvent.click(opGroup().getByRole('button', { name: 'Comprar' }))
    expect(screen.queryByRole('button', { name: 'Cuarto' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /^Ver |Ninguna/ }))
    expect(onApply.mock.calls[0]![0].propertyTypes).toEqual(['casa'])
  })
  it('leaving Alquilar forgets the plazo', () => {
    const { onApply } = setup({ operationType: 'alquiler', rentalDurationType: 'longTerm' })
    fireEvent.click(opGroup().getByRole('button', { name: 'Todas' }))
    fireEvent.click(screen.getByRole('button', { name: /^Ver / }))
    expect(onApply).toHaveBeenCalledWith(expect.objectContaining({ operationType: null, rentalDurationType: null }))
  })
  it('Limpiar goes back to Todas', () => {
    const { onApply } = setup({ operationType: 'venta', propertyTypes: ['casa'] })
    fireEvent.click(screen.getByRole('button', { name: 'Limpiar' }))
    expect(opGroup().getByRole('button', { name: 'Todas' }).getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(screen.getByRole('button', { name: 'Ver 4 propiedades' }))
    expect(onApply).toHaveBeenCalledWith(expect.objectContaining({ operationType: null, propertyTypes: [] }))
  })
  it('the phone sheet (L9): ×, Filtros and Limpiar on top; the count button alone at the bottom', () => {
    setup({}, 'sheet')
    const top = within(screen.getByTestId('filtros-sheet-top'))
    expect(top.getByRole('button', { name: 'Cerrar filtros' })).toBeTruthy()
    expect(top.getByRole('heading', { name: 'Filtros' })).toBeTruthy()
    expect(top.getByRole('button', { name: 'Limpiar' })).toBeTruthy()
    expect(screen.getAllByRole('button', { name: 'Limpiar' })).toHaveLength(1)
    // L9 writes it «Limpiar», a green word — not the capitals of a button.
    expect(top.getByRole('button', { name: 'Limpiar' }).className).not.toMatch(/uppercase/)
  })
  it('fits the narrow window at 768 px: Operación shares three equal columns, Plazo wraps', () => {
    setup({ operationType: 'alquiler' })
    for (const b of opGroup().getAllByRole('button')) expect(b.className).toMatch(/min-w-0!/)
    expect(screen.getByRole('button', { name: 'Corto plazo' }).parentElement!.className).toMatch(/flex-wrap/)
  })
  it('switch off: no Operación, as before', () => {
    setup({ operationType: 'venta' }, 'window', false)
    expect(screen.queryByRole('heading', { name: 'Operación' })).toBeNull()
    expect(screen.queryByTestId('filtros-sheet-top')).toBeNull()
  })
})
