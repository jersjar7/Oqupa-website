// @vitest-environment jsdom
// NEG-11 — the map in "¿En qué distritos trabajan?": the official outlines on
// Mapbox (as Analítica's map), the chosen ones filled green; a click on a
// district adds or removes it; the hover card names it and says what a click
// does.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, act, waitFor } from '@testing-library/react'

const mb = vi.hoisted(() => {
  const handlers: Record<string, (e: unknown) => void> = {}
  const paints: { layer: string; prop: string; value: unknown }[] = []
  const layers: { id: string }[] = []
  const popups: { html: string; removed: boolean }[] = []
  class FakePopup {
    entry = { html: '', removed: false }
    constructor() { popups.push(this.entry) }
    setLngLat() { return this }
    setDOMContent(el: HTMLElement) { this.entry.html = el.textContent ?? ''; return this }
    addTo() { this.entry.removed = false; return this }
    remove() { this.entry.removed = true }
  }
  class FakeMap {
    canvas = { style: { cursor: '' } }
    on(ev: string, a: unknown, b?: unknown) {
      const layer = typeof a === 'string' ? a : ''
      const cb = (typeof a === 'function' ? a : b) as (e: unknown) => void
      handlers[layer ? `${ev}:${layer}` : ev] = cb
      if (ev === 'load') cb({})
      return this
    }
    addControl() {}
    addSource() {}
    addLayer(l: { id: string }) { layers.push(l) }
    setPaintProperty(layer: string, prop: string, value: unknown) { paints.push({ layer, prop, value }) }
    setConfigProperty() {}
    fitBounds() {}
    resize() {}
    getCanvas() { return this.canvas }
    scrollZoom = { disable() {} }
    remove() {}
  }
  return { handlers, paints, layers, popups, FakeMap, FakePopup }
})
vi.mock('mapbox-gl', () => ({
  default: { Map: mb.FakeMap, Popup: mb.FakePopup, NavigationControl: class {}, accessToken: '' },
}))
vi.mock('mapbox-gl/dist/mapbox-gl.css', () => ({}))

const geo = {
  type: 'FeatureCollection',
  features: [
    { type: 'Feature', properties: { ubigeo: 'PE200101', distrito: 'Piura' }, geometry: { type: 'Polygon', coordinates: [[[-80.7, -5.2], [-80.6, -5.2], [-80.6, -5.1], [-80.7, -5.2]]] } },
  ],
}

beforeEach(() => {
  for (const k of Object.keys(mb.handlers)) delete mb.handlers[k]
  mb.paints.length = 0
  mb.layers.length = 0
  mb.popups.length = 0
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => geo })))
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} })
})
afterEach(() => { _forgetOutlinesForTests() })

import DistrictPickerMap, { _forgetOutlinesForTests } from '../DistrictPickerMap'

const feature = (ubigeo: string) => ({ features: [{ properties: { ubigeo } }], lngLat: { lng: -80.65, lat: -5.15 } })

describe('DistrictPickerMap', () => {
  it('draws the outlines and fills the chosen ones', async () => {
    render(<DistrictPickerMap token="pk.test" selected={['PE200101']} onToggle={() => {}} />)
    await waitFor(() => expect(mb.layers.map((l) => l.id)).toEqual(['picker-districts-fill', 'picker-districts-line']))
    await waitFor(() => {
      const fill = mb.paints.filter((p) => p.layer === 'picker-districts-fill' && p.prop === 'fill-color').slice(-1)[0]
      expect(JSON.stringify(fill?.value)).toContain('PE200101')
    })
  })

  it('a click on a district toggles it', async () => {
    const onToggle = vi.fn()
    render(<DistrictPickerMap token="pk.test" selected={[]} onToggle={onToggle} />)
    await waitFor(() => expect(mb.handlers['click:picker-districts-fill']).toBeDefined())
    act(() => mb.handlers['click:picker-districts-fill']!(feature('PE200104')))
    expect(onToggle).toHaveBeenCalledWith('PE200104')
  })

  it('a click on something that is not one of the 65 does nothing', async () => {
    const onToggle = vi.fn()
    render(<DistrictPickerMap token="pk.test" selected={[]} onToggle={onToggle} />)
    await waitFor(() => expect(mb.handlers['click:picker-districts-fill']).toBeDefined())
    act(() => mb.handlers['click:picker-districts-fill']!(feature('PE150101')))
    expect(onToggle).not.toHaveBeenCalled()
  })

  it('the hover card names the district and says what a click does', async () => {
    render(<DistrictPickerMap token="pk.test" selected={['PE200101']} onToggle={() => {}} />)
    await waitFor(() => expect(mb.handlers['mousemove:picker-districts-fill']).toBeDefined())
    act(() => mb.handlers['mousemove:picker-districts-fill']!(feature('PE200115')))
    expect(mb.popups[0]!.html).toBe('Veintiséis de OctubreClic para agregar')
    act(() => mb.handlers['mousemove:picker-districts-fill']!(feature('PE200101')))
    expect(mb.popups[0]!.html).toBe('PiuraClic para quitar')
  })

  it('no token: says the list still works', () => {
    render(<DistrictPickerMap token="" selected={[]} onToggle={() => {}} />)
    expect(screen.getByText('No pudimos cargar el mapa. Elige en la lista.')).toBeTruthy()
  })

  it('the outlines failing to load: the same line', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, json: async () => ({}) })))
    render(<DistrictPickerMap token="pk.test" selected={[]} onToggle={() => {}} />)
    expect(await screen.findByText('No pudimos cargar el mapa. Elige en la lista.')).toBeTruthy()
  })
})
