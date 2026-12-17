import { describe, it, expect, vi } from 'vitest'
import { locateWithAsk } from '../explorar'
import { currentPositionOrDenied } from '../myLocation'

/**
 * GAP-01 (concept A21 w-locdenied, L90 m-w-locdenied): the browser refused the
 * location. Explorar stays on Piura and shows the built line on the padlock —
 * also when the refusal is the browser's own prompt, just after our card.
 */

describe('currentPositionOrDenied', () => {
  const geoFailing = (code: number) => ({
    getCurrentPosition: vi.fn((_ok: PositionCallback, err: PositionErrorCallback) => err({ code } as GeolocationPositionError)),
  }) as unknown as Geolocation

  it('resolves the position', async () => {
    const geo = { getCurrentPosition: vi.fn((ok: PositionCallback) => ok({ coords: { latitude: -5.1, longitude: -80.6 } } as GeolocationPosition)) }
    await expect(currentPositionOrDenied(geo as unknown as Geolocation)).resolves.toEqual({ lat: -5.1, lng: -80.6 })
  })
  it('a refusal (PERMISSION_DENIED) is told apart', async () => {
    await expect(currentPositionOrDenied(geoFailing(1))).resolves.toBe('denied')
  })
  it('no fix or a timeout is just no location', async () => {
    await expect(currentPositionOrDenied(geoFailing(2))).resolves.toBeNull()
    await expect(currentPositionOrDenied(geoFailing(3))).resolves.toBeNull()
  })
  it('no geolocation, or one that throws, is no location', async () => {
    await expect(currentPositionOrDenied(undefined)).resolves.toBeNull()
    const throwing = { getCurrentPosition: () => { throw new Error('x') } } as unknown as Geolocation
    await expect(currentPositionOrDenied(throwing)).resolves.toBeNull()
  })
})

describe('locateWithAsk when the browser\'s own prompt says no', () => {
  it('a yes on our card, then a no in the browser: the line on the padlock, and Piura', async () => {
    const onDenied = vi.fn()
    const r = await locateWithAsk({
      permission: async () => 'prompt',
      ask: async () => true,
      position: async () => 'denied',
      onDenied,
    })
    expect(r).toBeNull()
    expect(onDenied).toHaveBeenCalledTimes(1)
  })
  it('a position that simply did not come: Piura, no line', async () => {
    const onDenied = vi.fn()
    const r = await locateWithAsk({ permission: async () => 'granted', ask: async () => true, position: async () => null, onDenied })
    expect(r).toBeNull()
    expect(onDenied).not.toHaveBeenCalled()
  })
})
