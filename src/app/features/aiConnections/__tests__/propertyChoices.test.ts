// IA-22 — the properties she may limit a connection to: hers (personal) or her inmobiliaria's (company).
import { describe, it, expect, vi, beforeEach } from 'vitest'

const h = vi.hoisted(() => ({ own: vi.fn(), repr: vi.fn(), listed: vi.fn(), rows: vi.fn(), groups: vi.fn() }))
vi.mock('@/services/firestoreService', () => ({ firestoreService: { getUserListingsWithProperties: h.own, getAgentAssignedListingsWithProperties: h.repr } }))
vi.mock('@/app/features/negocio/services/negocioService', () => ({ listCompanyListings: h.listed, loadRows: h.rows }))
vi.mock('@/app/features/negocio/services/groupsService', () => ({ listGroups: h.groups }))
vi.mock('@/app/features/inmobiliaria/services/membershipService', () => ({ newIdempotencyKey: () => 'k' }))

import { loadChoices, priceText, titleText } from '../propertyChoices'

const lp = (id: string, status = 'active', extra: Record<string, unknown> = {}) => ({
  listing: { id, status, operationType: 'venta', price: { amount: 350000, currency: 'PEN' }, media: { photoKeys: ['k1'] } },
  property: { propertyType: 'casa', location: { distrito: 'Castilla' } }, ...extra,
})

beforeEach(() => { Object.values(h).forEach((f) => f.mockReset()) })

describe('words', () => {
  it('price with its own currency, «al mes» for rent; nothing for no price', () => {
    expect(priceText(350000, 'PEN')).toBe('S/ 350,000')
    expect(priceText(175000, 'USD')).toBe('US$ 175,000')
    expect(priceText(800, 'PEN', true)).toBe('S/ 800 al mes')
    expect(priceText(0, 'PEN')).toBeNull()
    expect(priceText(undefined, 'PEN')).toBeNull()
  })
  it('the type and the place', () => {
    expect(titleText('casa', 'Castilla')).toBe('Casa · Castilla')
    expect(titleText('xyz', null)).toBe('Propiedad')
  })
})

describe('personal', () => {
  it('what she owns and what she answers for, once each, never a draft', async () => {
    h.own.mockResolvedValue([lp('a'), lp('d', 'draft')])
    h.repr.mockResolvedValue([lp('a'), lp('b')])
    const c = await loadChoices({ uid: 'me', company: null })
    expect(c!.listings.map((l) => l.id)).toEqual(['a', 'b'])
    expect(c!.listings[0]).toEqual({ id: 'a', title: 'Casa · Castilla', price: 'S/ 350,000', photoKey: 'k1' })
    expect(c!.groups).toEqual([])
  })
  it('a failed read is null, never an empty list that looks true', async () => {
    h.own.mockRejectedValue(new Error('x'))
    h.repr.mockResolvedValue([])
    expect(await loadChoices({ uid: 'me', company: null })).toBeNull()
  })
})

describe('company', () => {
  const rowOf = (id: string) => ({ id, propertyType: 'departamento', district: 'Piura', urbanizacion: null, price: { amount: 800, currency: 'PEN' }, operationType: 'alquiler', photoKey: null })
  it('an administrator is offered all of the inmobiliaria\'s; an asesor only what is in her charge; groups by name', async () => {
    h.listed.mockResolvedValue({ ok: true, listings: [{ id: 'a', status: 'active', aTuCargo: true }, { id: 'b', status: 'active', aTuCargo: false }], truncated: false })
    h.rows.mockImplementation(async (l: { id: string }[]) => l.map((x) => rowOf(x.id)))
    h.groups.mockResolvedValue({ ok: true, groups: [{ id: 'g1', name: 'Casas en venta', count: 8 }] })
    const admin = await loadChoices({ uid: 'me', company: { inmId: 'i1', role: 'admin' } })
    expect(admin!.listings.map((l) => l.id)).toEqual(['a', 'b'])
    expect(admin!.listings[0]!.price).toBe('S/ 800 al mes')
    expect(admin!.groups).toEqual([{ id: 'g1', name: 'Casas en venta' }])
    const asesor = await loadChoices({ uid: 'me', company: { inmId: 'i1', role: 'asesor' } })
    expect(asesor!.listings.map((l) => l.id)).toEqual(['a'])
  })
  it('the list refused: null', async () => {
    h.listed.mockResolvedValue({ ok: false, code: 'error', message: 'x', thrown: true, reason: null, extra: {} })
    expect(await loadChoices({ uid: 'me', company: { inmId: 'i1', role: 'admin' } })).toBeNull()
  })
})
