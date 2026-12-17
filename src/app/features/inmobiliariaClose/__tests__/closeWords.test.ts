// PLN-03 — the words of closing an inmobiliaria (concept F69–F71) and of the
// Resumen without titular (F79–F80).
import { describe, it, expect } from 'vitest'
import {
  reopenUntilOf, reopenDayWords, listingsBackLine, pageLine, profileLine, reopenLine, othersLine, doneLine,
  heirTitle,
} from '../closeWords'

// 2026-12-17 10:00 Lima = 15:00 UTC.
const DEC17 = Date.UTC(2026, 11, 17, 15, 0)

describe('closeWords', () => {
  it('the reopen window ends with the 30th Lima day after today, as the server counts it', () => {
    expect(reopenDayWords(reopenUntilOf(DEC17))).toBe('16 de enero')
    // 23:30 in Lima is still the 17th there (04:30 UTC on the 18th).
    expect(reopenDayWords(reopenUntilOf(Date.UTC(2026, 11, 18, 4, 30)))).toBe('16 de enero')
    // 00:30 Lima on the 18th.
    expect(reopenDayWords(reopenUntilOf(Date.UTC(2026, 11, 18, 5, 30)))).toBe('17 de enero')
  })

  it('his listings come back to him: counted when known', () => {
    expect(listingsBackLine(6)).toEqual({ lead: 'Tus ', count: '6 propiedades', rest: ' vuelven a ti, a tu nombre, como están ahora, con sus números.' })
    expect(listingsBackLine(1)).toEqual({ lead: 'Tu ', count: 'propiedad', rest: ' vuelve a ti, a tu nombre, como está ahora, con sus números.' })
    expect(listingsBackLine(null)).toEqual({ lead: 'Tus ', count: 'propiedades', rest: ' vuelven a ti, a tu nombre, como están ahora, con sus números.' })
    expect(listingsBackLine(0)).toBeNull()
  })

  it('the page and its QR stop opening', () => {
    expect(pageLine('tangarara', 'Tangarará')).toBe('La página oqupa.com/tangarara y su QR dejan de abrir. Quien los abra verá que Tangarará cerró su página.')
    expect(pageLine(null, 'Tangarará')).toBe('Su página y su QR dejan de abrir. Quien los abra verá que Tangarará cerró su página.')
  })

  it('he stays an asesor; a person who is not one keeps his profile', () => {
    expect(profileLine(true)).toBe('Sigues siendo asesor independiente, con tu perfil y tus calificaciones.')
    expect(profileLine(false)).toBe('Tu perfil sigue contigo.')
  })

  it('reopen until', () => {
    expect(reopenLine('16 de enero')).toBe('Puedes reabrirla hasta el 16 de enero.')
  })

  it('with others: how many people today', () => {
    expect(othersLine(5)).toBe('Hoy son 5 personas. Si quieres dejarla tú, pásale la administración a alguien del equipo.')
    expect(othersLine(null)).toBe('Si quieres dejarla tú, pásale la administración a alguien del equipo.')
  })

  it('closed: where the listings are and until when he can reopen', () => {
    expect(doneLine(6, 'Tangarará', '16 de enero')).toBe('Tus 6 propiedades ya están en Mis propiedades, a tu nombre. Puedes reabrir Tangarará hasta el 16 de enero.')
    expect(doneLine(1, 'Tangarará', '16 de enero')).toBe('Tu propiedad ya está en Mis propiedades, a tu nombre. Puedes reabrir Tangarará hasta el 16 de enero.')
    expect(doneLine(0, 'Tangarará', '16 de enero')).toBe('Puedes reabrir Tangarará hasta el 16 de enero.')
    expect(doneLine(3, 'Tangarará', '')).toBe('Tus 3 propiedades ya están en Mis propiedades, a tu nombre.')
  })

  it('the heir, while the titular still is one: the date her account goes', () => {
    expect(heirTitle('Carla Zapata', Date.UTC(2026, 11, 18, 15))).toBe('Carla Zapata eliminará su cuenta el 18\u00a0de diciembre')
    expect(heirTitle('Carla Zapata', null)).toBe('Carla Zapata eliminará su cuenta')
  })
})
