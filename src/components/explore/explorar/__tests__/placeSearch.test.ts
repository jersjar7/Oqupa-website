// DISC-02 — the search finds places only (districts and Mapbox places in
// Piura) until DISC-31; it never sends where the person is.
import { describe, it, expect, vi } from 'vitest'
import { matchingDistricts, searchPlaces, PLACE_SEARCH_PLACEHOLDER } from '../placeSearch'

const mapboxAnswer = (features: unknown[]) => vi.fn(async (_url: RequestInfo | URL) => new Response(JSON.stringify({ features })))
const feature = (name: string, featureType = 'neighborhood') => ({
  id: name,
  geometry: { coordinates: [-80.63, -5.19] },
  properties: { name, place_formatted: 'Piura, Piura, Perú', feature_type: featureType, context: { region: { region_code_full: 'PE-PIU' } } },
})

describe('place search', () => {
  it('asks for places, not inmobiliarias or asesores', () => {
    expect(PLACE_SEARCH_PLACEHOLDER).toBe('Busca un distrito o una zona')
  })
  it('districts by the start of a word, accents ignored', () => {
    expect(matchingDistricts('cas').map((d) => d.distrito)).toEqual(['Castilla'])
    expect(matchingDistricts('octubre').map((d) => d.distrito)).toEqual(['Veintiséis de Octubre'])
    expect(matchingDistricts('colan').map((d) => d.distrito)).toEqual(['Colán'])
    expect(matchingDistricts('c')).toEqual([])
  })
  it('districts first, then Mapbox places, every result a zone', async () => {
    const fetchFn = mapboxAnswer([feature('Los Ejidos'), feature('Castilla')])
    const { results, hits } = await searchPlaces('cas', { token: 'pk.test', fetchFn })
    expect(results.map((r) => r.title)).toEqual(['Castilla', 'Los Ejidos'])
    expect(results.every((r) => r.kind === 'zone')).toBe(true)
    expect(hits.get(results[0]!.id)).toMatchObject({ kind: 'district' })
    expect(hits.get(results[1]!.id)).toMatchObject({ kind: 'point', lat: -5.19, lng: -80.63 })
  })
  it('never sends a proximity point to Mapbox', async () => {
    const fetchFn = mapboxAnswer([])
    await searchPlaces('los ejidos', { token: 'pk.test', fetchFn })
    expect(String(fetchFn.mock.calls[0]![0])).not.toContain('proximity')
  })
  it('zones only: asks Mapbox for zones and drops any street it still sends', async () => {
    const fetchFn = mapboxAnswer([feature('Calle Castro Pozo', 'street'), feature('Av. Grau 123', 'address'), feature('Los Ejidos')])
    const { results } = await searchPlaces('los ejidos', { token: 'pk.test', fetchFn })
    expect(results.map((r) => r.title)).toEqual(['Los Ejidos'])
    expect(new URL(String(fetchFn.mock.calls[0]![0])).searchParams.get('types')).toBe('neighborhood,locality,place,district')
  })
  it('Mapbox down: the districts still answer; nothing at all is an error', async () => {
    const down = vi.fn(async () => new Response('', { status: 500 }))
    expect((await searchPlaces('castilla', { token: 'pk.test', fetchFn: down })).results.map((r) => r.title)).toEqual(['Castilla'])
    await expect(searchPlaces('los ejidos', { token: 'pk.test', fetchFn: down })).rejects.toThrow()
  })
})

// PE-04 (ADR-096, concept A7): with the `peruWide` switch on, the districts
// come from the national names index — any district of Peru, Piura first,
// each with «Distrito · provincia, departamento» and how many listings it
// has, or «Aún no hay propiedades».
describe('PE-04: districts from all of Peru', async () => {
  const { readFileSync } = await import('node:fs')
  const { resolve } = await import('node:path')
  const { PeruPlaces } = await import('@/lib/map/peruPlaces')
  const national = PeruPlaces.fromJson(JSON.parse(readFileSync(resolve(__dirname, '../../../../../public/boundaries/lugares.json'), 'utf8')))

  it('«Yanahuara»: the district, where it is, and that nobody published there yet', async () => {
    const fetchFn = mapboxAnswer([])
    const { results, hits } = await searchPlaces('Yanahuara', { token: 'pk.test', fetchFn, national, countOf: () => 0 })
    expect(results[0]).toMatchObject({ title: 'Yanahuara', subtitle: 'Distrito · Arequipa, Arequipa · Aún no hay propiedades', kind: 'zone' })
    const hit = hits.get(results[0]!.id)
    expect(hit).toMatchObject({ kind: 'district', district: { distrito: 'Yanahuara', departamento: 'Arequipa' } })
    expect(hit?.kind === 'district' && hit.box!.south).toBeLessThan(-16.38)
  })

  it('the four Miraflores, each with where it is; counts by its own code', async () => {
    const { results } = await searchPlaces('miraflores', {
      token: 'pk.test', fetchFn: mapboxAnswer([]), national, countOf: (code) => (code === 'PE150122' ? 3 : code === 'PE040110' ? 1 : 0),
    })
    const subs = results.filter((r) => r.title === 'Miraflores').map((r) => r.subtitle)
    expect(subs).toEqual(expect.arrayContaining([
      'Distrito · Lima, Lima · 3 propiedades',
      'Distrito · Arequipa, Arequipa · 1 propiedad',
      'Distrito · Yauyos, Lima · Aún no hay propiedades',
      'Distrito · Huamalíes, Huánuco · Aún no hay propiedades',
    ]))
  })

  it('Piura first when it matches', async () => {
    const { results } = await searchPlaces('la union', { token: 'pk.test', fetchFn: mapboxAnswer([]), national })
    expect(results[0]!.subtitle).toMatch(/^Distrito · \w+, Piura$/)
  })

  it('switch off (no national index): Piura only, as before', async () => {
    const { results } = await searchPlaces('yanahuara', { token: 'pk.test', fetchFn: mapboxAnswer([]) }).catch(() => ({ results: [] }))
    expect(results).toEqual([])
    expect(matchingDistricts('castilla').map((d) => d.distrito)).toEqual(['Castilla'])
  })
})

// PE-04b (ADR-096, concept A7/B3): with the switch on, the Mapbox zones come
// from anywhere in Peru too — never only Piura — the ones near the map view
// first; never outside Peru. The view is sent only rounded (~11 km), never the
// exact point. Switch off: Piura only and no proximity, as before.
describe('PE-04b: Mapbox zones from all of Peru', async () => {
  const { readFileSync } = await import('node:fs')
  const { resolve } = await import('node:path')
  const { PeruPlaces } = await import('@/lib/map/peruPlaces')
  const national = PeruPlaces.fromJson(JSON.parse(readFileSync(resolve(__dirname, '../../../../../public/boundaries/lugares.json'), 'utf8')))
  const at = (name: string, lng: number, lat: number, region: string, place: string, featureType = 'neighborhood') => ({
    id: name,
    geometry: { coordinates: [lng, lat] },
    properties: { name, place_formatted: place, feature_type: featureType, context: { region: { region_code_full: region } } },
  })

  it('an Arequipa zone is found, with where it is', async () => {
    const fetchFn = mapboxAnswer([at('Selva Alegre', -71.53, -16.38, 'PE-ARE', 'Arequipa, Arequipa, Perú')])
    const { results, hits } = await searchPlaces('selva alegre', { token: 'pk.test', fetchFn, national })
    // The district «Alto Selva Alegre» first (index), then Mapbox's zone.
    expect(results.map((r) => [r.title, r.subtitle])).toEqual([['Alto Selva Alegre', 'Distrito · Arequipa, Arequipa'], ['Selva Alegre', 'Arequipa, Arequipa']])
    expect(hits.get(results[1]!.id)).toMatchObject({ kind: 'point', lat: -16.38, lng: -71.53 })
  })

  it('asks all of Peru (no Piura box), biased to the map view rounded to ~11 km', async () => {
    const fetchFn = mapboxAnswer([])
    await searchPlaces('selva alegre', { token: 'pk.test', fetchFn, national, near: { lat: -16.39871, lng: -71.53692 } })
    const p = new URL(String(fetchFn.mock.calls[0]![0])).searchParams
    expect(p.get('bbox')).toBeNull()
    expect(p.get('country')).toBe('pe')
    expect(p.get('proximity')).toBe('-71.5,-16.4')
    expect(p.get('types')).toBe('neighborhood,locality,place,district')
  })

  it('never a zone outside Peru, and still never a street', async () => {
    const fetchFn = mapboxAnswer([
      at('Huaquillas', -80.24, -3.47, 'EC-O', 'El Oro, Ecuador', 'place'),
      at('Calle Mercaderes', -71.535, -16.398, 'PE-ARE', 'Arequipa, Arequipa, Perú', 'street'),
      at('Cayma Centro', -71.54, -16.37, 'PE-ARE', 'Cayma, Arequipa, Perú'),
    ])
    const { results } = await searchPlaces('xyzq', { token: 'pk.test', fetchFn, national })
    expect(results.map((r) => r.title)).toEqual(['Cayma Centro'])
  })

  it('Piura unchanged: a Piura zone still found, near Piura first', async () => {
    const fetchFn = mapboxAnswer([feature('Los Ejidos')])
    const { results } = await searchPlaces('los ejidos', { token: 'pk.test', fetchFn, national, near: { lat: -5.19, lng: -80.63 } })
    expect(results.map((r) => r.title)).toEqual(['Los Ejidos'])
    expect(new URL(String(fetchFn.mock.calls[0]![0])).searchParams.get('proximity')).toBe('-80.6,-5.2')
  })

  it('where it is, without «Departamento de» / «Provincia de» (as the district rows say it)', async () => {
    const fetchFn = mapboxAnswer([at('Castillo Grande', -76.0, -9.3, 'PE-HUC', 'Departamento de Huánuco, Perú', 'place'), at('Barranco', -77.02, -12.15, 'PE-LIM', 'Lima, Provincia de Lima, Perú', 'place')])
    const { results } = await searchPlaces('xyzq', { token: 'pk.test', fetchFn, national })
    expect(results.map((r) => r.subtitle)).toEqual(['Huánuco', 'Lima, Lima'])
  })

  it('a zone Mapbox gives no region is kept only when its country is Peru (hostile review r1 #1)', async () => {
    const bare = (name: string, lng: number, lat: number, country?: string) => ({
      id: name, geometry: { coordinates: [lng, lat] },
      properties: { name, place_formatted: '', feature_type: 'place', context: country ? { country: { country_code: country } } : {} },
    })
    const fetchFn = mapboxAnswer([bare('Macará', -79.94, -4.38), bare('Zarumilla Alto', -80.27, -3.5, 'EC'), bare('Pueblo Nuevo', -76.1, -13.4, 'PE')])
    const { results } = await searchPlaces('xyzq', { token: 'pk.test', fetchFn, national })
    expect(results.map((r) => r.title)).toEqual(['Pueblo Nuevo'])
  })

  it('Publicar\'s address search (no `peru`) keeps the Piura box', async () => {
    const { searchAddresses } = await import('@/lib/map/addressSearch')
    const fetchFn = mapboxAnswer([])
    await searchAddresses('grau', { token: 'pk.test', fetchFn })
    expect(new URL(String(fetchFn.mock.calls[0]![0])).searchParams.get('bbox')).toBe('-81.4,-6.4,-79.2,-4')
  })

  it('switch off: still Piura only and no proximity, even with a view', async () => {
    const fetchFn = mapboxAnswer([at('Selva Alegre', -71.53, -16.38, 'PE-ARE', 'Arequipa, Arequipa, Perú')])
    const { results } = await searchPlaces('selva alegre', { token: 'pk.test', fetchFn, near: { lat: -16.4, lng: -71.5 } }).catch(() => ({ results: [] }))
    expect(results).toEqual([])
    const p = new URL(String(fetchFn.mock.calls[0]![0])).searchParams
    expect(p.get('bbox')).not.toBeNull()
    expect(p.get('proximity')).toBeNull()
  })
})
