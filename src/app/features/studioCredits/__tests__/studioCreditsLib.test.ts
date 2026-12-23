// STU-L2 — request id per attempt, the 3 s / 60 s purchase poll, prices and the Movimientos rules.
import { describe, it, expect, vi } from 'vitest'
import { approxLine, chipCounts, createRequestIds, detailLine, filterRows, pollPurchase, renewDate, signed, titleOf, usdLine, whenLine } from '../studioCreditsLib'
import type { Movement } from '../studioCreditsService'

describe('createRequestIds', () => {
  it('hands the same id back to a double click on the same package', () => {
    let n = 0
    const ids = createRequestIds(() => `r${++n}`)
    expect(ids.get('p60')).toBe('r1')
    expect(ids.get('p60')).toBe('r1')
  })
  it('makes a new id when another package is chosen, and after a failed call', () => {
    let n = 0
    const ids = createRequestIds(() => `r${++n}`)
    ids.get('p20')
    expect(ids.get('p60')).toBe('r2')
    ids.reset()
    expect(ids.get('p60')).toBe('r3')
  })
})

const ok = (status: 'confirming' | 'done' | 'failed', credits = 0) => ({ ok: true as const, purchase: { status, credits } })
const instant = () => Promise.resolve()

describe('pollPurchase', () => {
  it('stops at done and returns the server\'s credits', async () => {
    const read = vi.fn().mockResolvedValueOnce(ok('confirming')).mockResolvedValueOnce(ok('done', 60))
    expect(await pollPurchase(read, { wait: instant })).toEqual({ status: 'done', credits: 60 })
    expect(read).toHaveBeenCalledTimes(2)
  })
  it('stops at failed', async () => {
    const read = vi.fn().mockResolvedValue(ok('failed'))
    expect(await pollPurchase(read, { wait: instant })).toEqual({ status: 'failed' })
    expect(read).toHaveBeenCalledTimes(1)
  })
  it('waits 3 s between asks and gives up after 60 s without claiming anything', async () => {
    const read = vi.fn().mockResolvedValue(ok('confirming'))
    const wait = vi.fn(instant)
    expect(await pollPurchase(read, { wait })).toEqual({ status: 'timeout' })
    expect(wait).toHaveBeenCalledWith(3000)
    expect(wait).toHaveBeenCalledTimes(20)
    expect(read).toHaveBeenCalledTimes(21)
  })
  it('asks again after a read that failed', async () => {
    const read = vi.fn().mockResolvedValueOnce({ ok: false, reason: 'error', message: 'x' }).mockResolvedValueOnce(ok('done', 20))
    expect(await pollPurchase(read, { wait: instant })).toEqual({ status: 'done', credits: 20 })
  })
  it('stops when the page is left', async () => {
    let stop = false
    const read = vi.fn(async () => { stop = true; return ok('confirming') })
    expect(await pollPurchase(read, { wait: instant, isStopped: () => stop })).toEqual({ status: 'stopped' })
  })
})

describe('prices', () => {
  it('shows «US$ —» and «aprox. S/ —» when the server sends no price', () => {
    expect(usdLine(null)).toBe('US$ —')
    expect(approxLine(null, 3.75)).toBe('aprox. S/ —')
  })
  it('shows the server\'s price, and no soles without a rate', () => {
    expect(usdLine(499)).toBe('US$ 4.99')
    expect(approxLine(499, 3.75)).toBe('aprox. S/. 18.70')
    expect(approxLine(499, null)).toBe('aprox. S/ —')
  })
})

const row = (o: Partial<Movement>): Movement => ({ id: 'a', kind: 'generation', filter: 'used', bucket: 'included', credits: -10, detail: null, atMs: 0, ...o })

describe('Movimientos rules', () => {
  it('titles each kind as drawn', () => {
    expect(['generation', 'revision', 'released', 'reserved', 'renewal', 'expired', 'purchase'].map((kind) => titleOf(row({ kind: kind as Movement['kind'] }))))
      .toEqual(['Generación', 'Revisión', 'Créditos liberados', 'Créditos reservados', 'Renovación mensual', 'Vencieron créditos incluidos', 'Compra'])
  })
  it('signs the credits', () => {
    expect(signed(30)).toBe('+30')
    expect(signed(-5)).toBe('−5')
  })
  it('writes dates in Lima time as «23 dic · 09:40»', () => {
    const ms = Date.UTC(2026, 11, 23, 14, 40) // 09:40 in Lima
    expect(whenLine(ms)).toBe('23\u00a0dic\u00a0·\u00a009:40')
    expect(detailLine(row({ detail: 'Local en Centro · imagen', atMs: ms }))).toBe('Local en Centro · imagen · 23\u00a0dic\u00a0·\u00a009:40')
    expect(detailLine(row({ detail: null, atMs: ms }))).toBe('23\u00a0dic\u00a0·\u00a009:40')
    expect(whenLine(Date.UTC(2027, 0, 1, 2, 0))).toBe('31\u00a0dic\u00a0·\u00a021:00')
  })
  it('names the renewal day in words', () => { expect(renewDate(Date.UTC(2027, 0, 14, 5, 0))).toBe('14 de enero') })
  it('counts and filters by the server\'s filter (reserved rows are Usados)', () => {
    const rows = [row({ id: '1' }), row({ id: '2', kind: 'reserved', filter: 'used' }), row({ id: '3', kind: 'released', filter: 'released' }), row({ id: '4', kind: 'purchase', filter: 'buy' }), row({ id: '5', kind: 'renewal', filter: 'buy' }), row({ id: '6', kind: 'expired', filter: 'expired' })]
    expect(chipCounts(rows)).toEqual({ all: 6, used: 2, released: 1, buy: 2, expired: 1 })
    expect(filterRows(rows, 'buy').map((r) => r.id)).toEqual(['4', '5'])
    expect(filterRows(rows, 'all')).toHaveLength(6)
  })
})
