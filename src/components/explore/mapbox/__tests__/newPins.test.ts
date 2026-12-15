// @vitest-environment jsdom
// UI-03c (decision #6 / LST-00): the website's new map pins, the same as the
// app's (UI-02c, map_pin_look.dart): Venta solid green, Alquiler green
// outline, Destacado gold with its star on a corner badge and no photo,
// selected orange raised on an ink line, every pin with its type drawing and
// the price. Drawn only while the server's `newMapPins` switch is on.
import { describe, it, expect, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import {
  NEW_PIN_COLORS, newPinLook, newDotLook, typeDrawingSvg, createNewPinElement, createNewDotElement,
  createNewGroupElement, createNewRaisedPinElement, markerFactories, NEW_PIN_HEIGHT, NEW_PIN_SELECTED_HEIGHT,
} from '../newPins'
import * as oldPins from '../pinElements'
import { PIN_KINDS } from '@/lib/map/pinLabel'
import { mapListing } from '@/lib/map/__tests__/mapListingFixture'

const pill = (el: HTMLElement) => el.querySelector<HTMLElement>('[data-role="pill"]')!

describe('the colours are the brand tokens', () => {
  it('green, dark green, pale green, gold, orange and ink', () => {
    expect(NEW_PIN_COLORS).toEqual({
      green: 'var(--color-secondary)',
      greenDark: 'var(--color-green-d)',
      greenPale: 'var(--color-green-soft2)',
      greenSoft: 'var(--color-green-soft)',
      gold: 'var(--color-boost)',
      goldDark: 'var(--color-boost-hover)',
      orange: 'var(--color-primary)',
      orangeDark: 'var(--color-primary-hover)',
      ink: 'var(--color-ink)',
      white: '#FFFFFF',
    })
  })
  it('each token exists in index.css with the brand value', () => {
    const css = readFileSync(resolve(__dirname, '../../../../index.css'), 'utf8')
    for (const [name, hex] of [
      ['secondary', '#3A6A55'], ['green-d', '#2F5746'], ['green-soft2', '#D3E3DA'], ['boost', '#F59E0B'],
      ['primary', '#F47843'], ['ink', '#1A1A1A'],
    ]) expect(css).toMatch(new RegExp(`--color-${name}:\\s*${hex}`, 'i'))
  })
})

describe('which look a listing gets (same as the app)', () => {
  it('Venta: solid green, white words', () => {
    expect(newPinLook({ isVenta: true })).toMatchObject({ tone: 'venta', body: NEW_PIN_COLORS.green, ink: NEW_PIN_COLORS.white, outline: null, star: false })
  })
  it('Alquiler: white with a green outline, green words', () => {
    expect(newPinLook({ isVenta: false })).toMatchObject({ tone: 'alquiler', body: NEW_PIN_COLORS.white, ink: NEW_PIN_COLORS.green, outline: NEW_PIN_COLORS.green })
  })
  it('Destacado: gold, ink words, the star — for sale or rent', () => {
    for (const isVenta of [true, false]) {
      expect(newPinLook({ isVenta, isBoosted: true })).toMatchObject({ tone: 'destacado', body: NEW_PIN_COLORS.gold, ink: NEW_PIN_COLORS.ink, star: true })
    }
  })
  it('selected: orange with ink words; a Destacado keeps its star', () => {
    expect(newPinLook({ isVenta: true, isSelected: true })).toMatchObject({ tone: 'selected', body: NEW_PIN_COLORS.orange, ink: NEW_PIN_COLORS.ink, star: false })
    expect(newPinLook({ isVenta: false, isBoosted: true, isSelected: true }).star).toBe(true)
  })
  it('hover darkens: Venta dark green, Alquiler soft green, Destacado darker gold', () => {
    expect(newPinLook({ isVenta: true }).hover).toBe(NEW_PIN_COLORS.greenDark)
    expect(newPinLook({ isVenta: false }).hover).toBe(NEW_PIN_COLORS.greenSoft)
    expect(newPinLook({ isVenta: true, isBoosted: true }).hover).toBe(NEW_PIN_COLORS.goldDark)
  })
  it('the far-out dots', () => {
    expect(newDotLook({ isVenta: true })).toMatchObject({ body: NEW_PIN_COLORS.green, edge: NEW_PIN_COLORS.white })
    expect(newDotLook({ isVenta: false })).toMatchObject({ body: NEW_PIN_COLORS.white, edge: NEW_PIN_COLORS.green })
    expect(newDotLook({ isVenta: false, isBoosted: true })).toMatchObject({ body: NEW_PIN_COLORS.gold, ink: NEW_PIN_COLORS.ink })
  })
})

describe('createNewPinElement', () => {
  it('Venta: drawing then the price, on green; no type word', () => {
    const el = createNewPinElement(mapListing({ amount: 98000, currency: 'USD' }), { selected: false })
    const p = pill(el)
    expect(p.tagName).toBe('BUTTON')
    expect(p.style.backgroundColor).toBe('var(--color-secondary)')
    expect(p.style.height).toBe(`${NEW_PIN_HEIGHT}px`)
    expect(p.firstElementChild!.tagName.toLowerCase()).toBe('svg')
    expect(p.textContent).toBe('US$ 98 mil')
    expect(p.getAttribute('aria-label')).toBe('CASA, US$ 98 mil')
    expect(el.dataset.kind).toBe('casa')
    expect(el.querySelector('[data-role="star"]')).toBeNull()
    expect(el.querySelector('[data-role="point"]')).not.toBeNull()
  })
  it('Alquiler: white with a 2 px green outline inside, "al mes" in words', () => {
    const el = createNewPinElement(mapListing({ operation: 'alquiler', amount: 1200, currency: 'PEN', type: 'departamento' }), { selected: false })
    const p = pill(el)
    expect(p.style.backgroundColor).toBe('rgb(255, 255, 255)')
    expect(p.style.boxShadow).toContain('inset 0 0 0 2px var(--color-secondary)')
    expect(p.textContent).toBe('S/. 1,200 al mes')
  })
  it('Destacado: gold, the star on an ink badge at the top-left corner, never a photo', () => {
    const el = createNewPinElement(mapListing({ boosted: true, photos: 2 }), { selected: false })
    expect(pill(el).style.backgroundColor).toBe('var(--color-boost)')
    const star = el.querySelector<HTMLElement>('[data-role="star"]')!
    expect(star.style.position).toBe('absolute')
    expect(star.style.left).toBe('-7px')
    expect(star.style.top).toBe('-7px')
    expect(star.style.backgroundColor).toBe('var(--color-ink)')
    expect(el.querySelector('img')).toBeNull()
    expect(pill(el).getAttribute('aria-label')).toBe('Destacado: CASA, US$ 98 mil')
  })
  it('selected: orange, 36 px, ink words', () => {
    const el = createNewPinElement(mapListing(), { selected: true })
    expect(pill(el).style.backgroundColor).toBe('var(--color-primary)')
    expect(pill(el).style.height).toBe(`${NEW_PIN_SELECTED_HEIGHT}px`)
    expect(el.dataset.selected).toBe('1')
  })
  it('approximate location: no point', () => {
    const el = createNewPinElement(mapListing({ exact: false }), { selected: false })
    expect(el.querySelector('[data-role="point"]')).toBeNull()
  })
  it('every type has its own drawing', () => {
    const drawings = new Set(PIN_KINDS.map((k) => typeDrawingSvg(k, 15, '#fff', '#000')))
    expect(drawings.size).toBe(PIN_KINDS.length)
  })
  it('the demo states the components page draws: hover and keyboard focus', () => {
    const hover = createNewPinElement(mapListing(), { selected: false, demo: 'hover' })
    expect(pill(hover).style.backgroundColor).toBe('var(--color-green-d)')
    expect(pill(hover).style.transform).toBe('scale(1.08)')
    const focus = createNewPinElement(mapListing(), { selected: false, demo: 'focus' })
    expect(pill(focus).style.boxShadow).toContain('0 0 0 5px var(--color-secondary)')
  })
  it('hovering the real pin darkens it and grows it 8%, and it comes to the front', () => {
    // The element is Mapbox's marker element itself; ExploreMap may have
    // given it a layer (2 for Destacado), which comes back on leave.
    const el = createNewPinElement(mapListing(), { selected: false })
    el.style.zIndex = '2'
    pill(el).dispatchEvent(new MouseEvent('mouseenter'))
    expect(pill(el).style.backgroundColor).toBe('var(--color-green-d)')
    expect(pill(el).style.transform).toBe('scale(1.08)')
    expect(el.style.zIndex).toBe('5')
    pill(el).dispatchEvent(new MouseEvent('mouseleave'))
    expect(pill(el).style.backgroundColor).toBe('var(--color-secondary)')
    expect(el.style.zIndex).toBe('2')
  })
})

describe('dots, groups and the raised pin', () => {
  it('a dot carries its drawing and opens its listing on click', () => {
    const onTap = vi.fn()
    const el = createNewDotElement(mapListing({ operation: 'alquiler', currency: 'PEN', amount: 900 }), onTap)
    const b = el.querySelector('button')!
    expect(b.style.backgroundColor).toBe('rgb(255, 255, 255)')
    expect(b.style.border).toContain('var(--color-secondary)')
    expect(b.querySelector('svg')).not.toBeNull()
    const e = new MouseEvent('click', { bubbles: true })
    const stop = vi.spyOn(e, 'stopPropagation')
    b.dispatchEvent(e)
    expect(onTap).toHaveBeenCalledOnce()
    expect(stop).toHaveBeenCalled()
  })
  it('the same-address pin is "3 aquí", white on ink, and lists them on click', () => {
    const onTap = vi.fn()
    const el = createNewGroupElement(3, onTap, 'mouse')
    expect(pill(el).textContent).toBe('3 aquí')
    expect(pill(el).style.backgroundColor).toBe('var(--color-ink)')
    expect(pill(el).getAttribute('aria-label')).toMatch(/3/)
    pill(el).click()
    expect(onTap).toHaveBeenCalledOnce()
  })
  it('the raised pin hangs on an ink line ending half a dot above the spot', () => {
    const onOpen = vi.fn()
    const el = createNewRaisedPinElement(mapListing({ boosted: true }), onOpen, { selected: true })
    expect(el.dataset.raised).toBe('1')
    const leader = el.querySelector<HTMLElement>('[data-role="leader"]')!
    expect(leader.style.backgroundColor).toBe('var(--color-ink)')
    expect(el.querySelector<HTMLElement>('[data-role="dot-gap"]')!.style.height).toBe(`${oldPins.RAISED_ANCHOR_PX / 2}px`)
    expect(el.querySelector('[data-role="star"]')).not.toBeNull()
    expect(el.querySelector('[data-role="point"]')).toBeNull()
    pill(el).click()
    expect(onOpen).toHaveBeenCalledOnce()
  })
})

describe('the switch', () => {
  it('off: the map builds today\'s pins; on: the new ones', () => {
    expect(markerFactories(false).pin).toBe(oldPins.createPinElement)
    expect(markerFactories(false).dot).toBe(oldPins.createDotElement)
    expect(markerFactories(true).dot).toBe(createNewDotElement)
    expect(markerFactories(true).raised).toBe(createNewRaisedPinElement)
    // On, a Destacado is the gold pin (no photo pin).
    expect(markerFactories(true).boosted).toBe(markerFactories(true).pin)
  })
  it('ExploreMap reads newMapPins and redraws every marker when it changes', () => {
    const src = readFileSync(resolve(__dirname, '../../ExploreMap.tsx'), 'utf8')
    expect(src).toMatch(/useCapabilitySwitch\('newMapPins'\)/)
    expect(src).toMatch(/markerFactories\(latest\.current\.newPins\)/)
    expect(src).toMatch(/keyOf\(m, [^)]*latest\.current\.newPins\)/)
    expect(src).toMatch(/\[mapReady, index, selectedId, isVenta, raisedId, emphasizedId, newPins\]/)
    // Design review round 1: the same-address pin sits over single pins
    // (and under Destacado, the selected pin and the raised one).
    expect(src).toMatch(/if \(m\.kind === 'group' && latest\.current\.newPins\) el\.style\.zIndex = '1'/)
  })
})
