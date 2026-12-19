// PE-04 (ADR-096): the district of a pin anywhere in Peru comes from the
// official outlines (IGN, PE-02), keyed by its code; the names come from the
// national names index (public/boundaries/lugares.json) by that code. Piura's
// outlines answer first with no extra download; any other departamento's file
// is fetched only when a pin falls in it. Same rules and cases as the app's
// test/services/infrastructure/map/pe04_national_districts_test.dart.
import { describe, it, expect } from 'vitest'
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs'
import { resolve } from 'node:path'
import { DistrictResolver, NationalDistrictResolver, MAX_DEPARTMENT_FILE_BYTES, type DistrictGeoJson } from '../districtResolver'
import { PeruPlaces, PLACES_URL } from '../peruPlaces'
import { findDistrict } from '../peruGeography'

const PUBLIC = resolve(__dirname, '../../../../public/boundaries')
const places = () => PeruPlaces.fromJson(JSON.parse(readFileSync(resolve(PUBLIC, 'lugares.json'), 'utf8')))
const piura = () => DistrictResolver.fromGeoJson(JSON.parse(readFileSync(resolve(PUBLIC, 'distritos_piura.geojson'), 'utf8')) as DistrictGeoJson)

/** A fake oqupa.com serving the real PE-02 files; records every request. */
function site(override?: (file: string) => string | null) {
  const requested: string[] = []
  const fetchFile = async (file: string) => {
    requested.push(file)
    if (override) return override(file)
    const p = resolve(PUBLIC, 'peru', file)
    return existsSync(p) ? readFileSync(p, 'utf8') : null
  }
  return { requested, fetchFile }
}
const resolver = (s: ReturnType<typeof site>, keep = 3) =>
  new NationalDistrictResolver({ places: async () => places(), piura: async () => piura(), fetchFile: s.fetchFile, keepDepartments: keep })

describe('the national names index (lugares.json)', () => {
  it('every departamento, provincia and distrito of Peru', () => {
    const p = places()
    expect([p.departmentCount, p.provinceCount, p.districtCount]).toEqual([25, 196, 1873])
    expect(PLACES_URL).toBe('/boundaries/lugares.json')
  })

  it('names by code, with accents', () => {
    const p = places()
    expect(p.place('PE040126')!.district).toEqual({ distrito: 'Yanahuara', provincia: 'Arequipa', departamento: 'Arequipa' })
    expect(p.place('PE150113')!.district.distrito).toBe('Jesús María')
    expect(p.departmentName('PE02')).toBe('Áncash')
    expect(p.place('PE999999')).toBeNull()
  })

  it('a Piura district is the site\'s own PeruDistrict (same object)', () => {
    expect(places().place('PE200104')!.district).toBe(findDistrict('Castilla'))
    expect(places().place('PE200608')!.district.provincia).toBe('Sullana')
  })

  it('search by the start of a word, accents ignored, Piura first', () => {
    const p = places()
    expect(p.search('yanahuara').map((x) => x.code)).toEqual(['PE040126'])
    const m = p.search('miraflores')
    expect(m.filter((x) => x.district.distrito === 'Miraflores')).toHaveLength(4)
    expect(p.search('jesus maria')[0]!.district.distrito).toBe('Jesús María')
    expect(p.search('la union')[0]!.district.departamento).toBe('Piura')
    expect(p.search('c')).toEqual([])
    expect(p.search('anahuara')).toEqual([])
  })

  it('written names find their code inside their departamento', () => {
    const p = places()
    expect(p.codeOf('Yanahuara', 'Arequipa', 'Arequipa')).toBe('PE040126')
    expect(p.codeOf('MIRAFLORES', 'Lima', 'Lima')).toBe('PE150122')
    expect(p.codeOf('Castilla', 'Piura', '')).toBe('PE200104')
    expect(p.codeOf('Salitral', 'Sullana', 'Piura')).toBe('PE200608')
    expect(p.codeOf('Salitral', '', 'Piura')).toBeNull()
    expect(p.codeOf('Chato', 'Piura', 'Piura')).toBeNull()
  })

  it('every departamento file is a plain PE-02 name', () => {
    const p = places()
    for (const dep of p.departmentCodes) expect(p.fileOf(dep)).toMatch(/^PE\d{2}-[a-z-]+\.geojson$/)
  })
})

describe('the district of a pin, anywhere in Peru', () => {
  it('Yanahuara (Arequipa): Arequipa\'s file only, names by code', async () => {
    const s = site()
    const hit = await resolver(s).districtAt(-16.3886, -71.5419)
    expect(hit).toMatchObject({ code: 'PE040126', unavailable: false })
    expect(hit.district).toEqual({ distrito: 'Yanahuara', provincia: 'Arequipa', departamento: 'Arequipa' })
    expect(s.requested).toEqual(['PE04-arequipa.geojson'])
  })

  it('Castilla (Piura): the Piura outlines, no departamento file', async () => {
    const s = site()
    const hit = await resolver(s).districtAt(-5.2005, -80.62)
    expect(hit.code).toBe('PE200104')
    expect(hit.district).toBe(findDistrict('Castilla'))
    expect(s.requested).toEqual([])
  })

  it('Miraflores (Lima) is never Miraflores (Arequipa); La Unión (Huánuco) never Piura\'s', async () => {
    const r = resolver(site())
    expect((await r.districtAt(-12.1211, -77.0297)).code).toBe('PE150122')
    expect((await r.districtAt(-16.395, -71.52)).code).toBe('PE040110')
    const lu = await r.districtAt(-9.8277, -76.7999)
    expect(lu.code).toBe('PE100301')
    expect(lu.district).toEqual({ distrito: 'La Unión', provincia: 'Dos de Mayo', departamento: 'Huánuco' })
  })

  it('a departamento file is downloaded once; at most `keep` are held', async () => {
    const s = site()
    const r = resolver(s, 1)
    await r.districtAt(-16.3886, -71.5419)
    await r.districtAt(-16.36, -71.545) // Cayma
    expect(s.requested).toEqual(['PE04-arequipa.geojson'])
    await r.districtAt(-12.1211, -77.0297)
    expect(r.heldDepartments).toEqual(['PE15'])
  })

  it('a Piura coast pin outside every outline: Piura\'s file is never downloaded, and no signal is not «unavailable» (review r1 #4)', async () => {
    const s = site(() => null)
    const hit = await resolver(s).districtAt(-4.09, -81.09)
    expect(hit).toMatchObject({ district: null, unavailable: false })
    expect(s.requested).toEqual([])
  })

  it('abroad: nothing downloaded, no district', async () => {
    const s = site()
    const hit = await resolver(s).districtAt(-0.18, -78.47)
    expect(hit).toMatchObject({ district: null, unavailable: false })
    expect(s.requested).toEqual([])
  })

  it('offline: unavailable, never a guess; the next try downloads again', async () => {
    let online = false
    const s = site((f) => (online ? readFileSync(resolve(PUBLIC, 'peru', f), 'utf8') : null))
    const r = resolver(s)
    expect(await r.districtAt(-16.3886, -71.5419)).toMatchObject({ district: null, unavailable: true })
    online = true
    expect((await r.districtAt(-16.3886, -71.5419)).code).toBe('PE040126')
  })

  it('the site\'s fallback page instead of the file is refused', async () => {
    const s = site(() => '<!doctype html><html><body>Oqupa</body></html>')
    expect(await resolver(s).districtAt(-16.3886, -71.5419)).toMatchObject({ district: null, unavailable: true })
  })

  it('another departamento\'s file is refused', async () => {
    const lima = readFileSync(resolve(PUBLIC, 'peru', 'PE15-lima.geojson'), 'utf8')
    expect(await resolver(site(() => lima)).districtAt(-16.3886, -71.5419)).toMatchObject({ district: null, unavailable: true })
  })

  it('a code the names index does not know is never saved', async () => {
    const real = readFileSync(resolve(PUBLIC, 'peru', 'PE04-arequipa.geojson'), 'utf8').replace('PE040126', 'PE040199')
    expect((await resolver(site(() => real)).districtAt(-16.3886, -71.5419)).district).toBeNull()
  })
})

describe('downloads stay small', () => {
  it('the biggest departamento file is under the cap', () => {
    const sizes = readdirSync(resolve(PUBLIC, 'peru')).filter((f) => /^PE\d\d-/.test(f)).map((f) => statSync(resolve(PUBLIC, 'peru', f)).size)
    expect(Math.max(...sizes)).toBeLessThan(MAX_DEPARTMENT_FILE_BYTES)
    expect(MAX_DEPARTMENT_FILE_BYTES).toBeLessThanOrEqual(1_500_000)
  })

  it('the default fetch refuses a body over the cap and a non-200', async () => {
    const big = 'x'.repeat(MAX_DEPARTMENT_FILE_BYTES + 1)
    const { fetchDepartmentFile } = await import('../districtResolver')
    expect(await fetchDepartmentFile('PE04-arequipa.geojson', async () => new Response(big))).toBeNull()
    expect(await fetchDepartmentFile('PE04-arequipa.geojson', async () => new Response('{}', { status: 404 }))).toBeNull()
    let asked = ''
    await fetchDepartmentFile('PE04-arequipa.geojson', async (u) => { asked = String(u); return new Response('{}') })
    expect(asked).toBe('/boundaries/peru/PE04-arequipa.geojson')
  })

  it('a body over the cap is refused while it streams, with no length declared (review r1 #2)', async () => {
    const { fetchDepartmentFile } = await import('../districtResolver')
    let pulled = 0
    const chunk = new Uint8Array(100_000)
    const endless = new ReadableStream<Uint8Array>({
      pull(c) { pulled++; c.enqueue(chunk) },
    })
    expect(await fetchDepartmentFile('PE04-arequipa.geojson', async () => new Response(endless))).toBeNull()
    expect(pulled).toBeLessThan(30)
  })

  it('a download that never finishes gives up (review r1 #2)', async () => {
    const { fetchDepartmentFile } = await import('../districtResolver')
    const stalled = (_u: RequestInfo | URL, init?: RequestInit) =>
      new Promise<Response>((_, reject) => init?.signal?.addEventListener('abort', () => reject(new Error('aborted'))))
    expect(await fetchDepartmentFile('PE04-arequipa.geojson', stalled as typeof fetch, 50)).toBeNull()
  })

  it('the same written names are looked up once', () => {
    const p = places()
    expect(p.codeOf('Yanahuara', 'Arequipa', 'Arequipa')).toBe('PE040126')
    expect(p.codeOf('Yanahuara', 'Arequipa', 'Arequipa')).toBe('PE040126')
    expect(p.codeOf('Chato', 'Piura', 'Piura')).toBeNull()
    expect(p.codeOf('Chato', 'Piura', 'Piura')).toBeNull()
  })
})
