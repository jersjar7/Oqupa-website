// PUB-23 — the lines of a shared house in Mis propiedades (concept w-misprops:
// «Confirmada hace 3 días» under the status chip; the app's «Lo ofrecen 2»),
// and the two links of the «¿Sigue disponible?» email.
import { describe, it, expect } from 'vitest'
import { confirmedAtOf, confirmedLine, emailLinkOf, offersOnSide, SIGUE_PARAM, ESTADO_PARAM } from '../sharedLines'

const day = (s: string) => new Date(s)
const NOW = day('2026-12-16T15:00:00Z') // 10:00 in Lima

describe('confirmedAtOf', () => {
  it('the latest of: the shared check answered, the Reservada confirmed, published', () => {
    expect(confirmedAtOf({
      publishedAt: day('2026-11-01T12:00:00Z'),
      createdAt: day('2026-10-31T12:00:00Z'),
      availabilityConfirmedAt: day('2026-12-10T12:00:00Z'),
      reservedConfirmedAt: day('2026-12-05T12:00:00Z'),
    })).toEqual(day('2026-12-10T12:00:00Z'))
    expect(confirmedAtOf({ createdAt: day('2026-10-31T12:00:00Z') })).toEqual(day('2026-10-31T12:00:00Z'))
  })
  it('an unknown (epoch) creation date is never a confirmation', () => {
    expect(confirmedAtOf({ createdAt: new Date(0) })).toBeNull()
  })
})

describe('confirmedLine', () => {
  it('«Confirmada hace 3 días» for a casa, «Confirmado» for a departamento (agrees with the type)', () => {
    expect(confirmedLine(day('2026-12-13T15:00:00Z'), 'f', NOW)).toBe('Confirmada hace 3 días')
    expect(confirmedLine(day('2026-12-13T15:00:00Z'), 'm', NOW)).toBe('Confirmado hace 3 días')
  })
  it('the same Lima day is «hoy»; one day is «hace 1 día»', () => {
    expect(confirmedLine(day('2026-12-16T06:00:00Z'), 'm', NOW)).toBe('Confirmado hoy')
    // 2026-12-16 04:00 UTC is still the 15th in Lima.
    expect(confirmedLine(day('2026-12-16T04:00:00Z'), 'f', NOW)).toBe('Confirmada hace 1 día')
  })
  it('nothing known, nothing said; a date in the future reads «hoy»', () => {
    expect(confirmedLine(null, 'f', NOW)).toBeNull()
    expect(confirmedLine(day('2026-12-20T15:00:00Z'), 'f', NOW)).toBe('Confirmada hoy')
  })
})

describe('offersOnSide', () => {
  const house = { summary: { venta: { onPinCount: 3 }, alquiler: { onPinCount: 1 } } }
  it('how many offer it on her side; a rental counts rentals', () => {
    expect(offersOnSide(house, 'venta')).toBe(3)
    expect(offersOnSide(house, 'alquiler')).toBe(1)
  })
  it('a house with nothing readable is 0', () => {
    expect(offersOnSide(null, 'venta')).toBe(0)
    expect(offersOnSide({ summary: { venta: null } }, 'venta')).toBe(0)
    expect(offersOnSide({ summary: { venta: { onPinCount: 'x' } } }, 'venta')).toBe(0)
  })
})

describe('emailLinkOf', () => {
  const LINK = `${'a'.repeat(20)}.${'b'.repeat(32)}`
  it('SÍ: a well-formed link and the listing it is about', () => {
    expect(emailLinkOf(new URLSearchParams(`${SIGUE_PARAM}=${LINK}&${ESTADO_PARAM}=AbC123xyz`)))
      .toEqual({ kind: 'si', link: LINK, listingId: 'AbC123xyz' })
    for (const bad of ['x', `${LINK}x`, `${'a'.repeat(20)}`, `<script>.${'b'.repeat(32)}`]) {
      expect(emailLinkOf(new URLSearchParams(`${SIGUE_PARAM}=${encodeURIComponent(bad)}&${ESTADO_PARAM}=AbC123xyz`)))
        .toEqual({ kind: 'bad', listingId: 'AbC123xyz' })
    }
    // Without a listing, a SÍ link is just a bad link.
    expect(emailLinkOf(new URLSearchParams(`${SIGUE_PARAM}=${LINK}`))).toEqual({ kind: 'bad', listingId: null })
  })
  it('NO: a listing id only (Firestore ids), else nothing', () => {
    expect(emailLinkOf(new URLSearchParams(`${ESTADO_PARAM}=AbC123xyz`))).toEqual({ kind: 'no', listingId: 'AbC123xyz' })
    expect(emailLinkOf(new URLSearchParams(`${ESTADO_PARAM}=../x`))).toBeNull()
    expect(emailLinkOf(new URLSearchParams(''))).toBeNull()
  })
})
