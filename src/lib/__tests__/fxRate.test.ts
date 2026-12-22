import { describe, it, expect, vi, beforeEach } from 'vitest'

/**
 * PAY-06 / DEC-4: the "aprox. S/. …" line comes from ONE stored rate
 * (`config/fxRate`, written daily by the server) and nothing else. Display
 * only: it has no way to change what Stripe charges.
 */

const getDoc = vi.fn()
vi.mock('firebase/firestore', () => ({
  doc: (_db: unknown, ...path: string[]) => ({ path: path.join('/') }),
  getDoc: (ref: unknown) => getDoc(ref),
}))
vi.mock('@/lib/firebase', () => ({ db: {} }))

import { isFresh, approxSolesCents, formatApproxSoles, parseFxRate, readFxRate, __resetFxRateForTests } from '../fxRate'

beforeEach(() => {
  getDoc.mockReset()
  __resetFxRateForTests()
})

describe('approxSolesCents / formatApproxSoles — rounded to 10 céntimos, as drawn (3.75)', () => {
  it.each([
    [499, 1870],
    [999, 3750],
    [299, 1120],
    [599, 2250],
    [5190, 19460],
  ])('US$ %i cents -> S/ %i cents', (usd, soles) => {
    expect(approxSolesCents(usd, 3.75)).toBe(soles)
  })

  it('formats with the same words on every screen', () => {
    expect(formatApproxSoles(499, 3.75)).toBe('aprox. S/. 18.70')
    expect(formatApproxSoles(499, 3.4756)).toBe('aprox. S/. 17.30')
  })

  it('no rate, no line', () => {
    expect(formatApproxSoles(499, null)).toBeNull()
    expect(formatApproxSoles(499, Number.NaN)).toBeNull()
  })
})

describe('parseFxRate', () => {
  it('needs a sane number and a date', () => {
    expect(parseFxRate({ usdToPen: 3.4756, rateDate: '2026-12-18' })).toEqual({ usdToPen: 3.4756, rateDate: '2026-12-18' })
    expect(parseFxRate({ usdToPen: '3.4' })).toBeNull()
    expect(parseFxRate({ usdToPen: 0, rateDate: '2026-12-18' })).toBeNull()
    expect(parseFxRate({ usdToPen: 40, rateDate: '2026-12-18' })).toBeNull()
    expect(parseFxRate({ usdToPen: 3.4 })).toBeNull()
    expect(parseFxRate(undefined)).toBeNull()
  })
})

describe('a stale rate is hidden', () => {
  it('fresh within 7 days, not after', () => {
    const now = Date.parse('2026-12-22T12:00:00Z')
    expect(isFresh({ usdToPen: 3.4, rateDate: '2026-12-18' }, now)).toBe(true)
    expect(isFresh({ usdToPen: 3.4, rateDate: '2026-12-10' }, now)).toBe(false)
  })
})

describe('readFxRate', () => {
  it('reads config/fxRate only', async () => {
    getDoc.mockResolvedValue({ exists: () => true, data: () => ({ usdToPen: 3.4756, rateDate: new Date().toISOString().slice(0, 10) }) })
    expect(await readFxRate()).toMatchObject({ usdToPen: 3.4756 })
    expect(getDoc).toHaveBeenCalledTimes(1)
    expect(getDoc).toHaveBeenCalledWith({ path: 'config/fxRate' })
  })

  it('a missing document or a failed read is no rate (the line is simply not shown)', async () => {
    getDoc.mockResolvedValue({ exists: () => false, data: () => undefined })
    expect(await readFxRate()).toBeNull()
    __resetFxRateForTests()
    getDoc.mockRejectedValue(new Error('offline'))
    expect(await readFxRate()).toBeNull()
  })
})
