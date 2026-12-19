// PE-01 (ADR-096): the fence comes down — behind the `peruWide` switch, off
// until PROD-7 (it ships with PE-03 and PE-04). Same rules as the app's
// lib/services/4_infrastructure/map/peru_fence.dart.
import { describe, it, expect, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { DepartamentoBorder, PERU_BORDER_URL } from '../departamentoBorder'
import {
  PERU_WIDE_SWITCH, PERU_FENCE_WORDS, cleanPlaceName, placeLine, districtFromGoogle, searchPeruAddresses, pinVerdict, showEmptyPlace, insidePeruBox, BORDER_LABELS, borderLabelShows,
} from '../peruFence'
import { myLocationTarget, HOME_DEFAULT_VIEW } from '../myLocation'

const peru = DepartamentoBorder.fromGeoJson(
  JSON.parse(readFileSync(resolve(__dirname, '../../../../public/boundaries/peru/peru.geojson'), 'utf8')),
)

describe('PE-01 the Peru fence', () => {
  it('the switch is the one the app and the searchAddress function read', () => {
    expect(PERU_WIDE_SWITCH).toBe('peruWide')
    expect(PERU_BORDER_URL).toBe('/boundaries/peru/peru.geojson')
  })

  describe("Peru's border (PE-02's peru.geojson)", () => {
    it('Lima, Arequipa and Piura are inside', () => {
      expect(peru.contains(-12.1255, -77.0294)).toBe(true)
      expect(peru.contains(-16.3988, -71.5369)).toBe(true)
      expect(peru.contains(-5.1945, -80.6328)).toBe(true)
    })
    it('Ecuador and the open sea are outside', () => {
      expect(peru.contains(-3.4765, -80.232)).toBe(false) // Huaquillas
      expect(peru.contains(-0.1807, -78.4678)).toBe(false) // Quito
      expect(peru.contains(-12.0, -79.5)).toBe(false)
    })
  })

  describe('a pin placed on the map (F20 / D21)', () => {
    it('switch on, inside Peru: taken', () => {
      expect(pinVerdict({ inside: true, peruWide: true })).toEqual({ take: true, snapBack: false, message: null })
    })
    it('switch on, abroad: kept where it is, refused with the drawn sentence', () => {
      expect(pinVerdict({ inside: false, peruWide: true })).toEqual({ take: false, snapBack: false, message: PERU_FENCE_WORDS.outsidePeru })
    })
    it('switch off, outside Piura: back to the last point, as before', () => {
      const v = pinVerdict({ inside: false, peruWide: false })
      expect(v.take).toBe(false)
      expect(v.snapBack).toBe(true)
      expect(v.message).toMatch(/departamento de Piura/)
    })
  })

  describe('Mi ubicación (L10, O3)', () => {
    const inPeru = (p: { lat: number; lng: number }) => peru.contains(p.lat, p.lng)
    it('switch on: Lima goes to Lima', () => {
      expect(myLocationTarget({ lat: -12.12, lng: -77.03 }, inPeru)).toEqual({ lat: -12.12, lng: -77.03, zoom: 15 })
    })
    it('switch on: abroad, the default Piura view', () => {
      expect(myLocationTarget({ lat: -0.18, lng: -78.47 }, inPeru)).toEqual(HOME_DEFAULT_VIEW)
    })
    it('switch off: Lima still gets the Piura view; location off too', () => {
      expect(myLocationTarget({ lat: -12.12, lng: -77.03 })).toEqual(HOME_DEFAULT_VIEW)
      expect(myLocationTarget(null, inPeru)).toEqual(HOME_DEFAULT_VIEW)
    })
  })

  describe('names', () => {
    it("Google's prefixes go", () => {
      expect(cleanPlaceName('Provincia de Lima')).toBe('Lima')
      expect(cleanPlaceName('Departamento de Arequipa')).toBe('Arequipa')
      expect(cleanPlaceName('Región Callao')).toBe('Callao')
      expect(cleanPlaceName('Provincia Constitucional del Callao')).toBe('Callao')
      expect(cleanPlaceName('  ')).toBeNull()
      expect(cleanPlaceName(null)).toBeNull()
    })
    it('distrito, provincia, departamento in one line', () => {
      expect(placeLine({ distrito: 'Castilla', provincia: 'Piura', departamento: 'Piura' })).toBe('Castilla, Piura, Piura')
      expect(placeLine({ distrito: null, provincia: 'Ica', departamento: 'Ica' })).toBe('Ica, Ica')
    })
    it("outside Piura's outlines, Google's three names; never with one missing", () => {
      expect(districtFromGoogle({ distrito: 'Yanahuara', provincia: 'Arequipa', departamento: 'Departamento de Arequipa' }))
        .toEqual({ distrito: 'Yanahuara', provincia: 'Arequipa', departamento: 'Arequipa' })
      expect(districtFromGoogle({ distrito: null, provincia: 'Arequipa', departamento: 'Arequipa' })).toBeNull()
      expect(districtFromGoogle(null)).toBeNull()
    })
  })

  describe('the address search across Peru (D20)', () => {
    it('asks searchAddress with the map\'s point and reads three names under each result', async () => {
      const call = vi.fn(async () => ({
        results: [
          { id: 'larco', title: 'Av. José Larco', distrito: 'Miraflores', provincia: 'Lima', departamento: 'Lima', latitude: -12.1255, longitude: -77.0294, isStreet: true },
          { id: 'bad', title: '', latitude: 1, longitude: 2 },
        ],
      }))
      const out = await searchPeruAddresses('Av. Larco, Miraflores', { near: { lat: -5.19, lng: -80.63 }, call })
      expect(call).toHaveBeenCalledWith({ query: 'Av. Larco, Miraflores', near: { lat: -5.19, lng: -80.63 } })
      expect(out).toEqual([
        { id: 'larco', name: 'Av. José Larco', place: 'Miraflores, Lima, Lima', latitude: -12.1255, longitude: -77.0294, isStreet: true },
      ])
    })
    it('too short: nothing asked', async () => {
      const call = vi.fn()
      expect(await searchPeruAddresses('Av', { call })).toEqual([])
      expect(call).not.toHaveBeenCalled()
    })
  })

  it('the words, as drawn (batch J)', () => {
    expect(PERU_FENCE_WORDS.outsidePeru).toBe('Ese punto está fuera del Perú. Oqupa publica propiedades en el Perú.')
    expect(PERU_FENCE_WORDS.searchPeru).toBe('Busca una dirección en Perú')
    // Pending Jerson's word: one constant (the app's PeruFenceWords.emptyPlace).
    expect(PERU_FENCE_WORDS.emptyPlace).toBe('Aún no hay propiedades aquí. Oqupa empezó en Piura.')
  })

  describe('the empty place (A28 / L111)', () => {
    const base = { peruWide: true, loading: false, failed: false, boundsKnown: true, spotOpen: false, inView: 0, activeFilters: 0, otherOperationOffer: false }
    it('nothing here, nothing filtered: the line', () => expect(showEmptyPlace(base)).toBe(true))
    it('never with the switch off, while loading, after a failure or with something in view', () => {
      expect(showEmptyPlace({ ...base, peruWide: false })).toBe(false)
      expect(showEmptyPlace({ ...base, loading: true })).toBe(false)
      expect(showEmptyPlace({ ...base, failed: true })).toBe(false)
      expect(showEmptyPlace({ ...base, inView: 1 })).toBe(false)
    })
    it('a filter on, or the other operation has listings here: the usual empty list instead', () => {
      expect(showEmptyPlace({ ...base, activeFilters: 1 })).toBe(false)
      expect(showEmptyPlace({ ...base, otherOperationOffer: true })).toBe(false)
    })
  })

  it("Peru's box, only when the border cannot be read: Lima in, Quito and Arica's south out", () => {
    expect(insidePeruBox(-12.12, -77.03)).toBe(true)
    expect(insidePeruBox(0.5, -78.47)).toBe(false)
    expect(insidePeruBox(-18.6, -70.3)).toBe(false)
    expect(insidePeruBox(-12, -66)).toBe(false)
  })

  it("D21: every «PERÚ» label sits inside Peru's border, every neighbour's outside", () => {
    expect(BORDER_LABELS.length).toBeGreaterThanOrEqual(10)
    for (const l of BORDER_LABELS) expect(peru.contains(l.lat, l.lng), `${l.name} ${l.lat},${l.lng}`).toBe(l.name === 'PERÚ')
    expect(new Set(BORDER_LABELS.map((l) => l.name))).toEqual(new Set(['PERÚ', 'ECUADOR', 'CHILE', 'BOLIVIA', 'BRASIL', 'COLOMBIA']))
  })

  it('D21: close-in labels at street zoom, the far ones for the region, none for all of Peru', () => {
    expect(borderLabelShows({}, 15)).toBe(true)
    expect(borderLabelShows({ far: true }, 15)).toBe(false)
    expect(borderLabelShows({}, 8)).toBe(false)
    expect(borderLabelShows({ far: true }, 8)).toBe(true)
    expect(borderLabelShows({}, 5)).toBe(false)
    expect(borderLabelShows({ far: true }, 5)).toBe(false)
  })

  it('A28: the empty place shows no «0 propiedades» and no Ordenar (both list headers)', () => {
    const src = readFileSync(resolve(__dirname, '../../../pages/ExplorarPage.tsx'), 'utf8')
    expect(src.match(/\{listHeader\}/g)).toBeNull()
    expect(src.match(/\{!emptyPlace && listHeader\}/g)).toHaveLength(2)
  })
})
