// PUB-21 — the network half of «La casa ya está en Oqupa»: house.findMatches
// before Paso 4, house.join / house.notSame after publishing. None of it may
// ever stop someone publishing.
import { describe, it, expect, vi, beforeEach } from 'vitest'

const fs = vi.hoisted(() => ({ docs: {} as Record<string, unknown>, fail: new Set<string>() }))
vi.mock('@/lib/firebase', () => ({ db: {} }))
vi.mock('firebase/firestore', () => ({
  doc: (_db: unknown, col: string, id: string) => `${col}/${id}`,
  getDoc: async (path: string) => {
    if (fs.fail.has(path)) throw new Error('permission-denied')
    const data = fs.docs[path]
    return { exists: () => data !== undefined, data: () => data }
  },
}))

import { findHouseMatches, sendHouseChoice, sendHouseChoiceOutcome, draftPhotoHashes, readHouseView, readYourOffer, rememberJoin, joinAnswerFor } from '../houseService'

const draft = { lat: -5.19, lng: -80.63, propertyType: 'casa', totalArea: 240, photoHashes: ['a', 'b'], hidesAddress: false }

describe('house.findMatches', () => {
  it('sends the draft as the server takes it, for her account', async () => {
    const send = vi.fn().mockResolvedValue({ ok: true, data: { status: 'ok', matches: [{ houseId: 'h1', reasons: ['fotos', 'lugar'], offers: {} }], review: false } })
    const out = await findHouseMatches({ accountKey: 'u1', draftId: 'pub_1', draft, send })
    expect(out.map((m) => m.houseId)).toEqual(['h1'])
    const env = send.mock.calls[0]![0]
    expect(env.command).toBe('house.findMatches')
    expect(env.accountKey).toBe('u1')
    expect(env.target).toEqual({ kind: 'draft', id: 'pub_1' })
    expect(env.args).toEqual({ draft })
    expect(typeof env.idempotencyKey).toBe('string')
    expect(env.idempotencyKey.length).toBeGreaterThanOrEqual(16)
  })
  it('a member asks as her inmobiliaria', async () => {
    const send = vi.fn().mockResolvedValue({ ok: true, data: { status: 'ok', matches: [] } })
    await findHouseMatches({ accountKey: 'inm_norte', draftId: 'pub_1', draft, send })
    expect(send.mock.calls[0]![0].accountKey).toBe('inm_norte')
  })
  it('a refusal, a failure or no answer in time is no match: Paso 4 as today', async () => {
    expect(await findHouseMatches({ accountKey: 'u1', draftId: 'p', draft, send: vi.fn().mockResolvedValue({ ok: false, code: 'forbidden' }) })).toEqual([])
    expect(await findHouseMatches({ accountKey: 'u1', draftId: 'p', draft, send: vi.fn().mockRejectedValue(new Error('x')) })).toEqual([])
    vi.useFakeTimers()
    const p = findHouseMatches({ accountKey: 'u1', draftId: 'p', draft, send: () => new Promise(() => {}), timeoutMs: 8000 })
    await vi.advanceTimersByTimeAsync(8000)
    expect(await p).toEqual([])
    vi.useRealTimers()
  })
  it('a draft id the server would refuse is replaced by a safe one', async () => {
    const send = vi.fn().mockResolvedValue({ ok: true, data: { matches: [] } })
    await findHouseMatches({ accountKey: 'u1', draftId: 'a b/c', draft, send })
    expect(send.mock.calls[0]![0].target.id).toMatch(/^[A-Za-z0-9_-]{1,128}$/)
  })
})

describe('her choice, after publishing', () => {
  it('ES LA MISMA → house.join on the new listing, for its account', async () => {
    const send = vi.fn().mockResolvedValue({ ok: true, data: { status: 'applied' } })
    expect(await sendHouseChoice({ accountKey: 'inm_norte', listingId: 'listing_p', choice: { houseId: 'h1', choice: 'join' }, send })).toBe(true)
    const env = send.mock.calls[0]![0]
    expect(env).toMatchObject({ command: 'house.join', accountKey: 'inm_norte', target: { kind: 'listing', id: 'listing_p' }, args: { houseId: 'h1' } })
  })
  it('ES OTRA CASA → house.notSame', async () => {
    const send = vi.fn().mockResolvedValue({ ok: true, data: { status: 'applied' } })
    await sendHouseChoice({ accountKey: 'u1', listingId: 'listing_p', choice: { houseId: 'h1', choice: 'notSame' }, send })
    expect(send.mock.calls[0]![0]).toMatchObject({ command: 'house.notSame', args: { houseId: 'h1' } })
  })
  it('a lost answer is sent once more with the same key; never throws', async () => {
    const send = vi.fn().mockRejectedValueOnce(new Error('x')).mockResolvedValue({ ok: false, thrown: true, code: 'error' })
    expect(await sendHouseChoice({ accountKey: 'u1', listingId: 'l', choice: { houseId: 'h1', choice: 'join' }, send })).toBe(false)
    expect(send).toHaveBeenCalledTimes(2)
    expect(send.mock.calls[0]![0].idempotencyKey).toBe(send.mock.calls[1]![0].idempotencyKey)
  })
  it('a refusal is final: not sent again', async () => {
    const send = vi.fn().mockResolvedValue({ ok: false, thrown: false, code: 'invalid', message: 'Tu publicación no coincide con esa casa.' })
    expect(await sendHouseChoice({ accountKey: 'u1', listingId: 'l', choice: { houseId: 'h1', choice: 'join' }, send })).toBe(false)
    expect(send).toHaveBeenCalledTimes(1)
  })
})

describe('her photos as BlurHash', () => {
  it('one per photo, in order, at most 20; a photo that cannot be read is empty', async () => {
    const files = Array.from({ length: 22 }, (_, i) => new File([String(i)], `${i}.jpg`))
    const hash = vi.fn(async (f: File) => (f.name === '1.jpg' ? '' : `h${f.name}`))
    const out = await draftPhotoHashes(files, hash)
    expect(out.length).toBe(20)
    expect(out[0]).toBe('h0.jpg')
    expect(out[1]).toBe('')
  })
  it('the same photo is hashed once', async () => {
    const f = new File(['x'], 'a.jpg')
    const hash = vi.fn(async () => 'h')
    await draftPhotoHashes([f], hash)
    await draftPhotoHashes([f], hash)
    expect(hash).toHaveBeenCalledTimes(1)
  })
})

describe('reading the house for D4', () => {
  beforeEach(() => {
    fs.docs = {}
    fs.fail = new Set()
  })
  it('reads the house, its lead offer and property, and her side\'s offers', async () => {
    fs.docs['houses/h1'] = {
      leadListingId: 'l1',
      offers: {
        l1: { operationType: 'venta', price: { amount: 186000, currency: 'USD' }, publishedAt: 1, onPin: true },
        l2: { operationType: 'venta', price: { amount: 182000, currency: 'USD' }, publishedAt: 2, onPin: true },
      },
    }
    fs.docs['listings/l1'] = { role: 'realtor', ownerDisplayName: 'Mariana Díaz', propertyId: 'p1', media: { photoBlurHashes: ['x'] } }
    fs.docs['listings/l2'] = { role: 'owner' }
    fs.docs['properties/p1'] = { specs: { bedroomCount: 4, totalAreaInSquareMeters: 240 } }
    const v = await readHouseView('h1', 'venta')
    expect(v?.rows.map((r) => r.name)).toEqual(['Dueño directo', 'Mariana Díaz'])
    expect(v?.leadPhotoHashes).toEqual(['x'])
    expect(v?.areaM2).toBe(240)
  })
  it('the house unreadable (rules flag off): null, and D4 shows what the server said', async () => {
    fs.fail.add('houses/h1')
    expect(await readHouseView('h1', 'venta')).toBeNull()
  })
  it('an offer that cannot be read is left out', async () => {
    fs.docs['houses/h1'] = { leadListingId: 'l1', offers: { l1: { operationType: 'venta', onPin: true, publishedAt: 1 } } }
    fs.fail.add('listings/l1')
    const v = await readHouseView('h1', 'venta')
    expect(v?.rows).toEqual([])
    expect(v?.leadPhotoHashes).toEqual([])
  })
})

describe('PUB-21b: the answer to her join, for Publicada (D15)', () => {
  it('a refusal carries the server\'s own message', async () => {
    const send = vi.fn().mockResolvedValue({ ok: false, thrown: false, code: 'invalid', message: 'Esa casa ya no está disponible en Oqupa.' })
    expect(await sendHouseChoiceOutcome({ accountKey: 'u1', listingId: 'l', choice: { houseId: 'h1', choice: 'join' }, send }))
      .toEqual({ kind: 'refused', message: 'Esa casa ya no está disponible en Oqupa.' })
  })
  it('applied and lost', async () => {
    expect(await sendHouseChoiceOutcome({ accountKey: 'u1', listingId: 'l', choice: { houseId: 'h1', choice: 'join' }, send: vi.fn().mockResolvedValue({ ok: true, data: {} }) }))
      .toEqual({ kind: 'applied' })
    expect(await sendHouseChoiceOutcome({ accountKey: 'u1', listingId: 'l', choice: { houseId: 'h1', choice: 'join' }, send: vi.fn().mockRejectedValue(new Error('x')) }))
      .toEqual({ kind: 'lost' })
  })
  it('kept per listing for Publicada, which may open before the answer', async () => {
    rememberJoin('l_joined', () => Promise.resolve({ kind: 'refused' as const, message: 'x' }))
    expect(await joinAnswerFor('l_joined')).toEqual({ kind: 'refused', message: 'x' })
    expect(joinAnswerFor('l_other')).toBeNull()
  })
  it('a republish of the same listing never resends a join already applied (no false «No pudimos sumarla»)', async () => {
    const send = vi.fn().mockResolvedValue({ kind: 'refused', message: 'Tu cuenta ya ofrece esta casa.' })
    rememberJoin('l_twice', () => Promise.resolve({ kind: 'applied' as const }))
    rememberJoin('l_twice', send)
    expect(await joinAnswerFor('l_twice')).toEqual({ kind: 'applied' })
    expect(send).not.toHaveBeenCalled()
  })
  it('… but one that was lost is sent again', async () => {
    rememberJoin('l_lost', () => Promise.resolve({ kind: 'lost' as const }))
    rememberJoin('l_lost', () => Promise.resolve({ kind: 'applied' as const }))
    expect(await joinAnswerFor('l_lost')).toEqual({ kind: 'applied' })
  })
})

describe('PUB-21b: her own offer on the house (D10, D11)', () => {
  beforeEach(() => {
    fs.docs = {}
    fs.fail = new Set()
  })
  const at = Date.UTC(2026, 11, 14, 15)
  function seed(listing: Record<string, unknown>) {
    fs.docs['houses/h1'] = { offers: { other: { accountKey: 'x', status: 'active', publishedAt: 1 }, mine: { accountKey: 'u1', status: 'active', publishedAt: at } } }
    fs.docs['listings/mine'] = { propertyId: 'p1', propertyType: 'casa', status: 'active', operationType: 'venta', price: { amount: 185000, currency: 'USD' }, media: { photoKeys: ['property-photos/p1/1.webp'] }, ...listing }
    fs.docs['properties/p1'] = { specs: { bedroomCount: 4, totalAreaInSquareMeters: 240 }, location: { distrito: 'Los Ejidos' } }
  }
  it('D10: her card — price, facts, Disponible, «Tu publicación · desde el 14 dic»', async () => {
    seed({})
    expect(await readYourOffer('h1', 'u1', { company: false })).toEqual({
      listingId: 'mine',
      photoKey: 'property-photos/p1/1.webp',
      price: 'US$ 185,000',
      facts: 'Casa · Los Ejidos · 4\u00a0hab. · 240\u00a0m²',
      status: { word: 'Disponible', tone: 'success' },
      line: 'Tu publicación · desde el 14 dic',
      open: true,
    })
  })
  it('D11: «La atiende» the asesor in charge, by the public profile\'s name', async () => {
    seed({ inmId: 'norte', representationUid: 'lucia' })
    fs.docs['asesorProfiles/lucia'] = { name: 'Lucía Paredes' }
    const out = await readYourOffer('h1', 'u1', { company: true })
    expect(out?.line).toBe('La atiende Lucía Paredes')
  })
  it('D11 with nobody in charge, or the profile unreadable: no line', async () => {
    seed({ inmId: 'norte', representationUid: null })
    expect((await readYourOffer('h1', 'u1', { company: true }))?.line).toBeNull()
  })
  it('a paused offer is shown but not opened from here', async () => {
    seed({ status: 'deactivated' })
    expect((await readYourOffer('h1', 'u1', { company: false }))?.open).toBe(false)
  })
  it('the house or her listing unreadable: null (Paso 4, as before)', async () => {
    seed({})
    fs.fail.add('listings/mine')
    expect(await readYourOffer('h1', 'u1', { company: false })).toBeNull()
    fs.fail.add('houses/h1')
    expect(await readYourOffer('h1', 'u1', { company: false })).toBeNull()
  })
})
