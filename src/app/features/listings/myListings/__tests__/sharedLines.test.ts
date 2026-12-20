// PUB-23 — the lines of a shared house in Mis propiedades (concept w-misprops:
// «Confirmada hace 3 días» under the status chip; the app's «Lo ofrecen 2»),
// and the two links of the «¿Sigue disponible?» email.
import { describe, it, expect } from 'vitest'
import { confirmedAtOf, confirmedLine, emailLinkOf, offersOnSide, SIGUE_PARAM, ESTADO_PARAM, offererOf, offeredByLine, yourLine, pendingCheck, othersOn } from '../sharedLines'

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

describe('PUB-21b: who else offers it (E18 «Lo ofrecen 2 · Miguel y tú», E19 «Quiénes la ofrecen»)', () => {
  const price = { amount: 99000, currency: 'USD' as const }
  it('an independent asesor: his name, «Asesor independiente», his first name in the line', () => {
    expect(offererOf({ role: 'realtor', ownerDisplayName: ' Miguel  Castro ', ownerId: 'm1', price, operationType: 'venta' })).toEqual({
      kind: 'asesor', name: 'Miguel Castro', short: 'Miguel', line: 'Asesor independiente · US$ 99,000', uid: 'm1', inmId: null,
    })
  })
  it('an inmobiliaria: its name, in full', () => {
    expect(offererOf({ role: 'owner', inmId: 'norte', ownerDisplayName: 'Sol del Norte', ownerId: 'x', price, operationType: 'venta' })).toEqual({
      kind: 'company', name: 'Sol del Norte', short: 'Sol del Norte', line: 'Inmobiliaria · US$ 99,000', uid: null, inmId: 'norte',
    })
  })
  it('a private owner is only «Dueño directo» — never a name', () => {
    expect(offererOf({ role: 'owner', ownerDisplayName: 'Rosa Pérez', ownerId: 'r1', price: { amount: 950, currency: 'PEN' }, operationType: 'alquiler' })).toEqual({
      kind: 'owner', name: 'Dueño directo', short: 'el dueño', line: 'Dueño directo · S/. 950 al mes', uid: null, inmId: null,
    })
  })
  it('«Miguel y tú», «Miguel, Rosa y tú», «Miguel, Rosa, tú y 1 más»', () => {
    expect(offeredByLine([])).toBeNull()
    expect(offeredByLine(['Miguel'])).toBe('Miguel y tú')
    expect(offeredByLine(['Miguel', 'Sol del Norte'])).toBe('Miguel, Sol del Norte y tú')
    expect(offeredByLine(['Miguel', 'Rosa', 'el dueño'])).toBe('Miguel, Rosa, tú y 1 más')
  })
  it('her own row: «Dueño directo · US$ 96,000», or «Asesor independiente · …» for an asesor', () => {
    expect(yourLine({ role: 'owner', price: { amount: 96000, currency: 'USD' }, operationType: 'venta' })).toBe('Dueño directo · US$ 96,000')
    expect(yourLine({ role: 'realtor', price: { amount: 96000, currency: 'USD' }, operationType: 'venta' })).toBe('Asesor independiente · US$ 96,000')
  })
})

describe('PUB-21b: «¿Sigue disponible?» waiting for an answer (E18 w-stillavail)', () => {
  const at = (s: string) => new Date(s)
  const n = (listingId: string, createdAt: Date, kind = 'check') => ({ type: 'sharedHouseCheck', createdAt, data: { listingId, kind } })
  const l = (id: string, o: Record<string, unknown> = {}) => ({ id, status: 'active', operationType: 'venta', ...o }) as never
  it('the newest question not answered since, on an available offer', () => {
    const out = pendingCheck(
      [l('a', { availabilityConfirmedAt: at('2026-12-10T12:00:00Z') }), l('b')],
      [n('a', at('2026-12-09T12:00:00Z')), n('b', at('2026-12-12T12:00:00Z')), n('a', at('2026-12-14T12:00:00Z'))],
      NOW,
    )
    expect(out).toBe('a')
  })
  it('answered after the question (any channel): nothing', () => {
    expect(pendingCheck([l('a', { availabilityConfirmedAt: at('2026-12-15T12:00:00Z') })], [n('a', at('2026-12-14T12:00:00Z'))], NOW)).toBeNull()
  })
  it('a closed, paused or reserved offer, or someone else\'s listing: nothing', () => {
    const q = [n('a', at('2026-12-14T12:00:00Z'))]
    expect(pendingCheck([l('a', { status: 'sold' })], q, NOW)).toBeNull()
    expect(pendingCheck([l('a', { status: 'deactivated' })], q, NOW)).toBeNull()
    expect(pendingCheck([l('a', { availability: 'reserved' })], q, NOW)).toBeNull()
    expect(pendingCheck([l('z')], q, NOW)).toBeNull()
  })
  it('a question older than its period (30 days a sale, 14 a rent) is stale: the next one asks again', () => {
    expect(pendingCheck([l('a')], [n('a', at('2026-11-10T12:00:00Z'))], NOW)).toBeNull()
    expect(pendingCheck([l('a', { operationType: 'alquiler' })], [n('a', at('2026-11-30T12:00:00Z'))], NOW)).toBeNull()
    expect(pendingCheck([l('a', { operationType: 'alquiler' })], [n('a', at('2026-12-06T12:00:00Z'))], NOW)).toBe('a')
  })
  it('other notification types are not questions', () => {
    expect(pendingCheck([l('a')], [{ type: 'sharedHouseNotice', createdAt: at('2026-12-14T12:00:00Z'), data: { listingId: 'a' } }], NOW)).toBeNull()
  })
})

describe('PUB-21b: othersOn', () => {
  const o = (name: string) => ({ kind: 'asesor' as const, name, short: name, line: '', uid: null, inmId: null })
  it('the others on her side, newest first; her own and those not read are left out', () => {
    const house = {
      offers: {
        mine: { operationType: 'venta' as const, publishedAt: 9 },
        a: { operationType: 'venta' as const, publishedAt: 1 },
        b: { operationType: 'venta' as const, publishedAt: 5 },
        r: { operationType: 'alquiler' as const, publishedAt: 7 },
        x: { operationType: 'venta' as const, publishedAt: 8 },
      },
      offerers: { a: o('A'), b: o('B'), r: o('R'), mine: o('Me') },
    }
    expect(othersOn(house, 'mine', 'venta').map((x) => x.name)).toEqual(['B', 'A'])
    expect(othersOn(undefined, 'mine', 'venta')).toEqual([])
  })
})
