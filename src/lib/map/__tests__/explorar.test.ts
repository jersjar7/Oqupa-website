// DISC-02 — the Explorar redesign's words and small rules.
import { describe, it, expect, vi } from 'vitest'
import {
  EXPLORAR_SORTS, propertiesCount, showResultsLabel, seeListLabel, typeChipLabel, priceChipLabel,
  bedroomsChipLabel, publishedByChipLabel, explorarTile, phoneButtonBottom, PHONE_LOGO_ROW, styleFor,
  lightPresetFor, loadLayers, saveLayers, DEFAULT_LAYERS, locateWithAsk, geolocationPermission, sortLabel,
} from '../explorar'
import { sortListingsForList } from '../listLogic'
import { filterListings, publishedByOf } from '@/hooks/useMapFilters'
import { activeFilterCount, clearedFilters } from '../filterCount'
import { mapListing } from './mapListingFixture'
import type { MapFilters } from '@/types/explore'

const base: MapFilters = { operationType: 'venta', rentalDurationType: null, propertyTypes: [], priceMin: null, priceMax: null, priceCurrency: 'USD' }

describe('Ordenar (w-x-sort)', () => {
  it('the concept\'s four orders, Más recientes first', () => {
    expect(EXPLORAR_SORTS.map((s) => s.label)).toEqual(['Más recientes', 'Precio: de menor a mayor', 'Precio: de mayor a menor', 'Más grandes'])
    expect(sortLabel('recomendados')).toBe('Más recientes')
  })
  it('Más recientes keeps a live Destacado first ("Aparece primero"), then the newest', () => {
    const old = mapListing({ id: 'old', publishedAt: new Date('2026-01-01') })
    const recent = mapListing({ id: 'new', publishedAt: new Date('2026-12-01') })
    const boosted = mapListing({ id: 'boost', boosted: true, publishedAt: new Date('2025-01-01') })
    expect(sortListingsForList([old, recent, boosted], EXPLORAR_SORTS[0]!.id, 1).map((i) => i.listing.id)).toEqual(['boost', 'new', 'old'])
  })
})

describe('the words', () => {
  it('counts', () => {
    expect(propertiesCount(1)).toBe('1 propiedad')
    expect(propertiesCount(128)).toBe('128 propiedades')
    expect(propertiesCount(1200)).toBe('1,200 propiedades')
    expect(showResultsLabel(64)).toBe('Ver 64 propiedades')
    expect(showResultsLabel(1)).toBe('Ver 1 propiedad')
    expect(showResultsLabel(0)).toBe('Ninguna propiedad aquí')
    expect(seeListLabel(24)).toBe('Ver lista · 24')
  })
  it('the chips say what they hold', () => {
    expect(typeChipLabel(base)).toBe('Tipo')
    expect(typeChipLabel({ ...base, propertyTypes: ['casa'] })).toBe('Casa')
    expect(typeChipLabel({ ...base, propertyTypes: ['casa', 'departamento'] })).toBe('Casa +1')
    expect(priceChipLabel(base)).toBe('Precio')
    expect(priceChipLabel({ ...base, priceMin: 80000, priceMax: 150000 })).toBe('US$ 80k – 150k')
    expect(priceChipLabel({ ...base, priceCurrency: 'PEN', priceMax: 1800 })).toBe('Hasta S/ 1,800')
    expect(priceChipLabel({ ...base, priceMin: 95500 })).toBe('Desde US$ 95,500')
    expect(bedroomsChipLabel(base)).toBe('Hab.')
    expect(bedroomsChipLabel({ ...base, bedroomsMin: 3 })).toBe('3+ hab.')
    expect(publishedByChipLabel(base)).toBe('Publicado por')
    expect(publishedByChipLabel({ ...base, publishedBy: 'dueno' })).toBe('Dueño directo')
  })
})

describe('Filtros: Habitaciones and Publicado por', () => {
  const casa3 = mapListing({ id: 'c3', bedrooms: 3 })
  const casa1 = mapListing({ id: 'c1', bedrooms: 1 })
  const terreno = mapListing({ id: 't', type: 'terreno' })
  const ids = (f: MapFilters, items = [casa3, casa1, terreno]) => filterListings(items, f).map((i) => i.listing.id)

  it('3+ keeps homes with at least 3; a terreno has none to count', () => {
    expect(ids({ ...base, bedroomsMin: 3 })).toEqual(['c3'])
    expect(ids({ ...base, bedroomsMin: null })).toEqual(['c3', 'c1', 't'])
    expect(ids(base)).toEqual(['c3', 'c1', 't'])
  })
  it('who published it: the inmobiliaria for a company listing, else the asesor or the owner', () => {
    expect(publishedByOf({ role: 'realtor', inmId: 'inm1' })).toBe('inmobiliarias')
    expect(publishedByOf({ role: 'owner', inmId: 'inm1' })).toBe('inmobiliarias')
    expect(publishedByOf({ role: 'realtor' })).toBe('asesores')
    expect(publishedByOf({ role: 'owner' })).toBe('dueno')
    expect(publishedByOf({ role: 'relative' })).toBe('dueno')
    const asesor = mapListing({ id: 'a' })
    asesor.listing.role = 'realtor'
    const inm = mapListing({ id: 'i' })
    inm.listing.inmId = 'inm1'
    const owner = mapListing({ id: 'o' })
    expect(ids({ ...base, publishedBy: 'asesores' }, [asesor, inm, owner])).toEqual(['a'])
    expect(ids({ ...base, publishedBy: 'inmobiliarias' }, [asesor, inm, owner])).toEqual(['i'])
    expect(ids({ ...base, publishedBy: 'dueno' }, [asesor, inm, owner])).toEqual(['o'])
  })
  it('they count on the Filtros button, and Limpiar clears them', () => {
    const f = { ...base, bedroomsMin: 2, publishedBy: 'dueno' as const, propertyTypes: ['casa'] }
    expect(activeFilterCount(f)).toBe(3)
    const cleared = clearedFilters(f)
    expect(activeFilterCount(cleared)).toBe(0)
    expect(cleared.bedroomsMin).toBeNull()
    expect(cleared.publishedBy).toBeNull()
  })
  it('the classic map\'s filters are untouched by them', () => {
    expect(clearedFilters(base)).toEqual({ ...base })
    expect('bedroomsMin' in clearedFilters(base)).toBe(false)
  })
})

describe('the list card', () => {
  it('the UI-03b card\'s words for a listing', () => {
    const l = mapListing({ id: 'x', bedrooms: 3, bathrooms: 2, area: 160, urbanizacion: 'Los Ejidos', distrito: 'Piura', photos: 2 })
    const t = explorarTile(l)
    expect(t.href).toBe('/property/x')
    expect(t.price).toBe('US$ 98,000')
    expect(t.typeLabel).toBe('Casa')
    expect(t.bedrooms).toBe(3)
    expect(t.bathrooms).toBe(2)
    expect(t.areaM2).toBe(160)
    expect(t.address).toBe('Los Ejidos, Piura')
    expect(t.photoUrl).toContain('property-photos/x/0.webp')
  })
  it('a listing hiding its address shows the district only', () => {
    expect(explorarTile(mapListing({ exact: false, urbanizacion: 'Los Ejidos', distrito: 'Castilla' })).address).toBe('Castilla')
  })
  it('a rental says its period', () => {
    expect(explorarTile(mapListing({ operation: 'alquiler', amount: 1800, currency: 'PEN', rental: 'longTerm' })).price).toBe('S/. 1,800 /mes')
  })
})

describe('the phone: the Mapbox logo and ⓘ stay in view', () => {
  it('the map button always sits above the logo row, which sits above the card', () => {
    expect(phoneButtonBottom(0)).toBeGreaterThanOrEqual(PHONE_LOGO_ROW)
    expect(phoneButtonBottom(140)).toBeGreaterThanOrEqual(140 + PHONE_LOGO_ROW)
  })
})

describe('Capas del mapa', () => {
  it('Mapa and Satélite are Mapbox Standard styles; Noche is the night preset', () => {
    expect(styleFor('mapa')).toBe('mapbox://styles/mapbox/standard')
    expect(styleFor('satelite')).toBe('mapbox://styles/mapbox/standard-satellite')
    expect(lightPresetFor('noche')).toBe('night')
    expect(lightPresetFor('dia')).toBe('day')
  })
  it('remembered on this browser; anything odd reads as the default', () => {
    const store = new Map<string, string>()
    const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) }
    expect(loadLayers(storage)).toEqual(DEFAULT_LAYERS)
    saveLayers({ base: 'satelite', light: 'noche' }, storage)
    expect(loadLayers(storage)).toEqual({ base: 'satelite', light: 'noche' })
    store.set('oqupa_map_layers_v1', '{"base":"x","light":7}')
    expect(loadLayers(storage)).toEqual(DEFAULT_LAYERS)
    store.set('oqupa_map_layers_v1', 'not json')
    expect(loadLayers(storage)).toEqual(DEFAULT_LAYERS)
    expect(() => saveLayers(DEFAULT_LAYERS, { setItem: () => { throw new Error('quota') } })).not.toThrow()
  })
})

describe('Mi ubicación: our card always comes before the browser\'s prompt', () => {
  const run = (state: PermissionState | 'unknown' | 'throws', answer: boolean) => {
    const order: string[] = []
    const result = locateWithAsk({
      permission: async () => {
        if (state === 'throws') throw new Error('no api')
        return state
      },
      ask: async () => { order.push('card'); return answer },
      position: async () => { order.push('browser'); return { lat: -5.19, lng: -80.63 } },
      onDenied: () => order.push('denied'),
    })
    return result.then((r) => ({ r, order }))
  }
  it('not decided yet: the card, then — on a yes — the browser', async () => {
    expect(await run('prompt', true)).toEqual({ r: { lat: -5.19, lng: -80.63 }, order: ['card', 'browser'] })
  })
  it('"Ahora no, ver Piura": the browser never asks', async () => {
    expect(await run('prompt', false)).toEqual({ r: null, order: ['card'] })
  })
  it('a browser that cannot say (no Permissions API): the card first all the same', async () => {
    expect((await run('unknown', true)).order).toEqual(['card', 'browser'])
    expect((await run('throws', false)).order).toEqual(['card'])
  })
  it('already allowed: no card, and the browser does not ask', async () => {
    expect((await run('granted', true)).order).toEqual(['browser'])
  })
  it('refused in the browser: no card, no prompt, a line on where to change it', async () => {
    expect(await run('denied', true)).toEqual({ r: null, order: ['denied'] })
  })
  it('reads the permission without asking', async () => {
    const query = vi.fn(async () => ({ state: 'prompt' as PermissionState }))
    expect(await geolocationPermission({ permissions: { query } } as unknown as Navigator)).toBe('prompt')
    expect(query).toHaveBeenCalledWith({ name: 'geolocation' })
    expect(await geolocationPermission({} as Navigator)).toBe('unknown')
  })
})
