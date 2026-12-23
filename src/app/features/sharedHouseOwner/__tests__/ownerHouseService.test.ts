// PUB-41 — the callable `ownerHouse`, its answer read defensively, who can have an owner state, and the
// choice sent after publishing («Sí, soy el dueño» joins the house, then waits for her DNI).
import { describe, expect, it, vi, beforeEach } from 'vitest'

const fn = vi.hoisted(() => ({ call: vi.fn() }))
vi.mock('firebase/functions', () => ({
  getFunctions: () => ({}),
  httpsCallable: () => (data: unknown) => fn.call(data),
}))
vi.mock('@/lib/firebase', () => ({ db: {}, auth: {}, functions: {}, storage: {} }))

import { callOwnerHouse, OWNER_HOUSE_GENERIC, parseAnswer } from '../ownerHouseService'
import { mayHaveOwnerState } from '../useOwnerHouseStates'
import { nextAfterUbicacion, type HouseMatch } from '@/app/features/publicar/sharedHouse/houseMatch'

beforeEach(() => fn.call.mockReset())

describe('the answer', () => {
  it('reads waiting with its deadline and house', () => {
    expect(parseAnswer({ status: 'ok', state: 'waiting', deadlineMs: 1_800_000_000_000, houseId: 'h1' }))
      .toMatchObject({ state: 'waiting', deadline: new Date(1_800_000_000_000), houseId: 'h1', reserved: null })
  })
  it('reserve and release both leave her the confirmed owner; release carries no reservation', () => {
    const r = parseAnswer({ state: 'reserved', told: 2, reserved: { atMs: 1_800_000_000_000, askAgainMs: 1_801_000_000_000, askDue: false } })
    expect(r).toMatchObject({ state: 'confirmed', told: 2, reserved: { askDue: false, askAgain: new Date(1_801_000_000_000) } })
    expect(parseAnswer({ state: 'available', told: 1, reserved: { atMs: 1 } })).toMatchObject({ state: 'confirmed', reserved: null })
  })
  it('anything malformed is no answer', () => {
    for (const bad of [null, 'x', {}, { state: 'owner' }, { state: 5 }]) expect(parseAnswer(bad)).toBeNull()
  })
})

describe('callOwnerHouse', () => {
  it('sends the action and the listing, nothing else', async () => {
    fn.call.mockResolvedValue({ data: { status: 'ok', state: 'confirmed' } })
    expect(await callOwnerHouse('confirm', 'L1')).toMatchObject({ ok: true, state: 'confirmed' })
    expect(fn.call).toHaveBeenCalledWith({ action: 'confirm', listingId: 'L1' })
  })
  it('only the server\'s own Spanish sentences reach the screen', async () => {
    fn.call.mockRejectedValueOnce({ message: 'Primero confirma que eres el dueño con tu DNI. [412]' })
    expect(await callOwnerHouse('reserve', 'L1')).toEqual({ ok: false, message: 'Primero confirma que eres el dueño con tu DNI.' })
    fn.call.mockRejectedValueOnce({ message: 'INTERNAL: boom uid-123' })
    expect(await callOwnerHouse('reserve', 'L1')).toEqual({ ok: false, message: OWNER_HOUSE_GENERIC })
    fn.call.mockResolvedValueOnce({ data: { state: 'something' } })
    expect(await callOwnerHouse('state', 'L1')).toEqual({ ok: false, message: OWNER_HOUSE_GENERIC })
  })
})

describe('who can have an owner state', () => {
  const base = { id: 'L1', ownerId: 'me', role: 'owner', status: 'draft', houseId: 'h1' } as never
  it('her own private-owner draft, or the offer her house names', () => {
    expect(mayHaveOwnerState(base, 'me', undefined)).toBe(true)
    expect(mayHaveOwnerState({ ...(base as object), status: 'active' } as never, 'me', { ownerListingId: 'L1' })).toBe(true)
  })
  it('never an ordinary offer, an asesor\'s, a company\'s, someone else\'s, or one with no house', () => {
    expect(mayHaveOwnerState({ ...(base as object), status: 'active' } as never, 'me', { ownerListingId: 'L9' })).toBe(false)
    expect(mayHaveOwnerState({ ...(base as object), role: 'realtor' } as never, 'me', undefined)).toBe(false)
    expect(mayHaveOwnerState({ ...(base as object), inmId: 'i1' } as never, 'me', undefined)).toBe(false)
    expect(mayHaveOwnerState(base, 'other', undefined)).toBe(false)
    expect(mayHaveOwnerState({ ...(base as object), houseId: undefined } as never, 'me', undefined)).toBe(false)
    expect(mayHaveOwnerState(base, undefined, undefined)).toBe(false)
  })
})

describe('after Ubicación', () => {
  const match: HouseMatch = {
    houseId: 'h1', leadPhoto: null, distrito: 'X', reasons: ['lugar', 'metros'],
    offers: { venta: { onPinCount: 2, minPrice: null }, alquiler: null }, yours: false,
  }
  it('a place-only match asks «¿Eres el dueño?» only when ownerAsk is on and no plain join is allowed', () => {
    expect(nextAfterUbicacion([match], null, { ownerAsk: true })).toMatchObject({ kind: 'owner', show: match })
    expect(nextAfterUbicacion([match], null, {})).toMatchObject({ kind: null })
    expect(nextAfterUbicacion([match], null, { placeJoin: true, ownerAsk: true })).toMatchObject({ kind: 'place' })
  })
  it('photos win over the owner question, and an answer already given is never asked again', () => {
    const photos = { ...match, reasons: ['fotos', 'lugar'] } as HouseMatch
    expect(nextAfterUbicacion([photos], null, { ownerAsk: true }).kind).toBe('photos')
    expect(nextAfterUbicacion([match], { houseId: 'h1', choice: 'owner' }, { ownerAsk: true }).kind).toBeNull()
  })
})
