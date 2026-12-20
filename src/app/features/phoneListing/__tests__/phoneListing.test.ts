// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest'
import {
  PHONE_LISTING_SWITCH, areaCenter, areaMapUrl, captureFirstPaint, firstPaintFor, shareChoices, smsShareUrl, closedBadgeWord, factParts,
} from '../phoneListing'

describe('VAR-03 phone listing helpers', () => {
  it('the switch is named phoneListing', () => {
    expect(PHONE_LISTING_SWITCH).toBe('phoneListing')
  })

  describe('share choices (m-w-share)', () => {
    it('on a phone: WhatsApp, Mensaje, Copiar enlace, then Más where the browser can share', () => {
      expect(shareChoices({ phone: true, webShare: true }).map((c) => c.label)).toEqual(['WhatsApp', 'Mensaje', 'Copiar enlace', 'Más'])
    })
    it('Más is left out where the browser has no Web Share', () => {
      expect(shareChoices({ phone: true, webShare: false }).map((c) => c.label)).toEqual(['WhatsApp', 'Mensaje', 'Copiar enlace'])
    })
    it('Mensaje appears only on phones', () => {
      expect(shareChoices({ phone: false, webShare: true }).map((c) => c.label)).toEqual(['WhatsApp', 'Copiar enlace', 'Más'])
    })
    it('Mensaje is an sms: link carrying the text', () => {
      expect(smsShareUrl('Casa en Piura https://oqupa.com/property/a')).toBe('sms:?&body=Casa%20en%20Piura%20https%3A%2F%2Foqupa.com%2Fproperty%2Fa')
    })
  })

  describe('the area circle never gives the exact point', () => {
    it('snaps to a grid about 220 m wide, the same for the same area', () => {
      const a = areaCenter(-5.19431, -80.63217)
      const b = areaCenter(-5.19449, -80.63299)
      expect(a).toEqual(b)
      expect(Math.abs(a.lat - -5.19431)).toBeLessThan(0.0011)
      expect(a.lat).not.toBe(-5.19431)
    })
    it('the map picture is centred on the snapped point', () => {
      const url = areaMapUrl(-5.19431, -80.63217, 'pk.test')
      const c = areaCenter(-5.19431, -80.63217)
      expect(url).toContain(`${c.lng},${c.lat},15`)
      expect(url).not.toContain('-5.19431')
      expect(url).toContain('access_token=pk.test')
    })
    it('no token, no picture', () => {
      expect(areaMapUrl(-5.19, -80.63, '')).toBeNull()
    })
  })

  describe('first paint from the server HTML', () => {
    beforeEach(() => { document.body.innerHTML = '' })
    it('is read once, for that listing only', () => {
      document.body.innerHTML = '<div id="root"><div data-first-paint="listing" data-listing-id="abc" data-title="Casa en Los Ejidos" data-price="US$ 182,000"></div></div>'
      captureFirstPaint()
      document.body.innerHTML = ''
      expect(firstPaintFor('abc')).toEqual({ title: 'Casa en Los Ejidos', price: 'US$ 182,000' })
      expect(firstPaintFor('other')).toBeNull()
    })
    it('nothing on the page, nothing captured', () => {
      captureFirstPaint()
      expect(firstPaintFor('abc')).toBeNull()
    })
  })

  it('the grey page\'s badge agrees with the home', () => {
    expect(closedBadgeWord('sold', 'casa')).toBe('Vendida')
    expect(closedBadgeWord('sold', 'terreno')).toBe('Vendido')
    expect(closedBadgeWord('rented', 'departamento')).toBe('Alquilado')
    expect(closedBadgeWord('rented', 'oficina')).toBe('Alquilada')
    expect(closedBadgeWord('active', 'casa')).toBeNull()
  })

  it('the facts card stacks the number over its unit', () => {
    expect(factParts('3 baños')).toEqual({ value: '3', unit: 'baños' })
    expect(factParts('1,250 m²')).toEqual({ value: '1,250', unit: 'm²' })
    expect(factParts('Baño privado')).toBeNull()
  })
})
