// DISC-02 build rule (w-sys-location): the district is worked out in the
// browser; only a district code — or "outside Piura" — ever leaves it.
import { describe, it, expect } from 'vitest'
import { codeOfDistrict, placeOfPoint, districtsOfPoints } from '../browserDistrict'
import type { PeruDistrict } from '../piuraDistricts'

const d = (distrito: string, provincia: string): PeruDistrict => ({ distrito, provincia, departamento: 'Piura' })

describe('codeOfDistrict', () => {
  it('the official codes', () => {
    expect(codeOfDistrict(d('Castilla', 'Piura'))).toBe('PE200104')
    expect(codeOfDistrict(d('Veintiséis de Octubre', 'Piura'))).toBe('PE200115')
    expect(codeOfDistrict(d('Colán', 'Paita'))).toBe('PE200504')
  })
  it('Salitral, the one name used twice, by its provincia', () => {
    expect(codeOfDistrict(d('Salitral', 'Morropón'))).toBe('PE200406')
    expect(codeOfDistrict(d('Salitral', 'Sullana'))).toBe('PE200608')
  })
  it('an unknown name gives nothing', () => {
    expect(codeOfDistrict(d('Chato', 'Piura'))).toBeNull()
  })
})

describe('what leaves the browser', () => {
  const resolver = {
    districtAt: (lat: number, lng: number) => (lat > -5.21 && lat < -5.17 && lng > -80.64 && lng < -80.6 ? d('Castilla', 'Piura') : lat > -5.3 && lat < -5.21 ? d('Veintiséis de Octubre', 'Piura') : null),
  }
  it('a point becomes its district code, or "outside" — never coordinates', () => {
    const inside = placeOfPoint(resolver, -5.19, -80.62)
    expect(inside).toEqual({ district: 'PE200104' })
    expect(JSON.stringify(inside)).not.toMatch(/-5\.19|-80\.62/)
    expect(placeOfPoint(resolver, -12.04, -77.03)).toEqual({ outside: true })
  })
  it('the screen\'s points become the districts under them, once each, without the points', () => {
    const points = [{ lat: -5.19, lng: -80.62 }, { lat: -5.18, lng: -80.61 }, { lat: -5.25, lng: -80.7 }, { lat: -4, lng: -80 }]
    const out = districtsOfPoints(resolver, points)
    expect(out).toEqual(['PE200104', 'PE200115'])
  })
})
