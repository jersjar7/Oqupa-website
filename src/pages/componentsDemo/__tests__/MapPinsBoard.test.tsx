// @vitest-environment jsdom
//
// UI-03c gate: the /components page shows every pin state with each type
// drawing on Venta, Alquiler and Destacado (board b-w-pins).
import { describe, it, expect, afterEach } from 'vitest'
import { render, cleanup } from '@testing-library/react'
import { MapPinsBoard, MAP_PINS_SECTION } from '../MapPins'
import { PIN_KINDS } from '@/lib/map/pinLabel'

afterEach(cleanup)

describe('board b-w-pins', () => {
  it('is its own section of /components', () => {
    expect(MAP_PINS_SECTION).toEqual(['pines', 'Pines del mapa'])
  })

  it('draws every type on Venta, Alquiler and Destacado', () => {
    const { container } = render(<MapPinsBoard />)
    for (const tone of ['venta', 'alquiler', 'destacado']) {
      const row = container.querySelector(`[data-testid="tipos-${tone}"]`)!
      expect(row, tone).not.toBeNull()
      const kinds = [...row.querySelectorAll<HTMLElement>('[data-pin-kind]')].map((e) => e.dataset.pinKind)
      expect(kinds.sort()).toEqual([...PIN_KINDS].sort())
    }
  })

  it('draws every state: default, hover, card hovered, keyboard focus, selected, Destacado, dots, same address', () => {
    const { container } = render(<MapPinsBoard />)
    const states = [...container.querySelectorAll<HTMLElement>('[data-pin-state]')].map((e) => e.dataset.pinState)
    expect(states).toEqual(expect.arrayContaining([
      'normal', 'hover', 'tarjeta', 'foco', 'elegido', 'destacado', 'destacado-elegido', 'alquiler', 'aproximada', 'puntos', 'misma-direccion',
    ]))
    // The Destacado pins carry the star badge.
    expect(container.querySelector('[data-pin-state="destacado"] [data-role="star"]')).not.toBeNull()
    expect(container.querySelector('[data-pin-state="misma-direccion"]')!.textContent).toContain('3 aquí')
  })
})
