import { describe, it, expect, vi } from 'vitest'
vi.mock('@/app/features/inmobiliaria/services/membershipService', () => ({ call: vi.fn() }))
import { CompanyPublishRefused, cannotPublish, companyCreateArgs, companyRequestKey, gatewaySave, publisherCard, publisherLine, type PublishAs } from '../publishAs'
import type { PublishSaveContext } from '@/services/publishService'

const person: PublishAs = { kind: 'person' }
const seated: PublishAs = { kind: 'company', inmId: 'norte', inmName: 'Norte Inmobiliaria', role: 'asesor', seated: true }
const unseatedAsesor: PublishAs = { ...seated, seated: false }
const unseatedAdmin: PublishAs = { ...seated, role: 'admin', seated: false }

const property = {
  normalizedAddress: 'av grau 425 piura', currentPrice: { amount: 1400, currency: 'PEN' },
  propertyType: 'departamento', operationType: 'alquiler', rentalDurationType: 'longTerm',
  specs: { bedroomCount: 2 }, location: { latitude: -5.19, longitude: -80.63 },
  media: { photoKeys: ['k1'] },
} as never
const listing = { description: 'd', price: { amount: 1400, currency: 'PEN' }, showExactLocation: true, media: { photoKeys: ['k1'] } } as never

function ctx(): PublishSaveContext & { onRead: ReturnType<typeof vi.fn> } {
  return { propertyId: 'property_x', listingId: 'listing_x', property, listing, hash: 'h', onRead: vi.fn() } as never
}

describe('who it is published as', () => {
  it('a person is Dueño directo, with their name on the card', () => {
    expect(publisherLine(person)).toBe('Dueño directo')
    expect(publisherCard(person, 'Carmen Silva').title).toBe('Publicas como Carmen Silva')
    expect(cannotPublish(person)).toBe(false)
  })
  it('a member publishes as the inmobiliaria (LST-01)', () => {
    expect(publisherLine(seated)).toBe('Norte Inmobiliaria')
    expect(publisherCard(seated, 'Carmen').title).toContain('Norte Inmobiliaria')
    expect(cannotPublish(seated)).toBe(false)
  })
  it('an asesor without a seat cannot publish and is told who can help', () => {
    expect(cannotPublish(unseatedAsesor)).toBe(true)
    expect(publisherCard(unseatedAsesor, 'C').body).toContain('Pídelo a un administrador')
    expect(cannotPublish(unseatedAdmin)).toBe(false)
  })
})

describe('gatewaySave — a member\'s listing goes through the server', () => {
  it('sends listing.create for the inmobiliaria with a key that repeats for the same draft', async () => {
    const send = vi.fn().mockResolvedValue({ ok: true })
    const c = ctx()
    const out = await gatewaySave('norte', 'pub-123', send as never)(c)
    expect(out).toEqual({ alreadyPublished: false, sameContent: true })
    const sent = send.mock.calls[0]![0]
    expect(sent.command).toBe('listing.create')
    expect(sent.accountKey).toBe('inm_norte')
    expect(sent.target).toEqual({ kind: 'listing', id: 'listing_x' })
    expect(sent.idempotencyKey).toBe(companyRequestKey('pub-123'))
    expect(sent.args).toEqual(companyCreateArgs('property_x', property, listing))
    expect(c.onRead).toHaveBeenCalled()
  })
  it('an earlier version already published reads as already published', async () => {
    const send = vi.fn().mockResolvedValue({ ok: false, code: 'idempotency_mismatch', message: 'x' })
    expect(await gatewaySave('norte', 'p', send as never)(ctx())).toEqual({ alreadyPublished: true, sameContent: false })
  })
  it('a refusal keeps the server\'s Spanish words', async () => {
    const send = vi.fn().mockResolvedValue({ ok: false, code: 'not_available', message: 'Aún no está disponible.' })
    await expect(gatewaySave('norte', 'p', send as never)(ctx())).rejects.toBeInstanceOf(CompanyPublishRefused)
  })
  it('no answer at all is the network failure', async () => {
    const send = vi.fn().mockResolvedValue({ ok: false, thrown: true, code: 'x', message: 'x' })
    await expect(gatewaySave('norte', 'p', send as never)(ctx())).rejects.toMatchObject({ code: 'unavailable' })
  })
})
