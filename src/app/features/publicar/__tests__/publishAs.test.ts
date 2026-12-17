import { describe, it, expect, vi } from 'vitest'
vi.mock('@/app/features/inmobiliaria/services/membershipService', () => ({ call: vi.fn(), readTeam: vi.fn() }))
import {
  CompanyPublishRefused, asesorOptions, cannotPublish, choosesWhoAttends, companyCreateArgs, companyRequestKey, gatewaySave,
  publisherCard, publisherLine, readAsesorOptions, startingAttends, type PublishAs,
  asksWhoseHouse, declarationArgs, companyInChargeLine,
} from '../publishAs'
import type { TeamMember } from '@/app/features/inmobiliaria/services/membershipService'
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

// PUB-19 (ADR-082, ADR-086 #6): nobody chooses a name. Paso 4 says under whose
// name it goes and who is in charge; only an administradora who does not
// attend chooses who attends, starting on the team's default asesor.
const member = (m: Partial<TeamMember> & { uid: string }): TeamMember => ({
  name: m.uid, photoKey: null, role: 'asesor', attends: true, titular: false, defaultAssignee: false, ...m,
})

describe('Paso 4 for a member (PUB-19)', () => {
  it('a seated member: "Se publica a nombre de" the inmobiliaria, herself in charge', () => {
    const card = publisherCard(seated, 'Carmen Silva')
    expect(card.title).toBe('Se publica a nombre de Norte Inmobiliaria')
    expect(card.body).toBe('A cargo: Carmen Silva')
    expect(choosesWhoAttends(seated)).toBe(false)
  })
  it('a seated administradora is in charge herself and chooses nobody', () => {
    const seatedAdmin: PublishAs = { ...seated, role: 'admin' }
    expect(choosesWhoAttends(seatedAdmin)).toBe(false)
    expect(publisherCard(seatedAdmin, 'Elena Ruiz').body).toBe('A cargo: Elena Ruiz')
  })
  it('an administradora who does not attend: the asesor she has in charge, who is told', () => {
    expect(choosesWhoAttends(unseatedAdmin)).toBe(true)
    const card = publisherCard(unseatedAdmin, 'Elena', { kind: 'asesor', uid: 'ana', name: 'Ana Torres' })
    expect(card.title).toBe('Se publica a nombre de Norte Inmobiliaria')
    expect(card.body).toBe('A cargo: Ana Torres. Le avisamos al publicar.')
  })
  it('… with nobody in charge, buyers cannot write until someone is', () => {
    expect(publisherCard(unseatedAdmin, 'Elena', { kind: 'none' }).body)
      .toBe('A cargo: nadie por ahora. Los compradores no podrán escribir hasta que pongas a alguien a cargo.')
  })
  it('… before she has anyone in charge, the card asks her to choose', () => {
    expect(publisherCard(unseatedAdmin, 'Elena', null).body).toBe('Elige quién atiende a los compradores.')
  })
  it('the person publishing alone is unchanged: no chooser anywhere', () => {
    expect(choosesWhoAttends(person)).toBe(false)
    expect(publisherCard(person, 'Carmen Silva', { kind: 'none' }).title).toBe('Publicas como Carmen Silva')
  })
})

describe('Quién atiende — the choices (PUB-19)', () => {
  it('only members who attend, the default first', () => {
    const opts = asesorOptions([
      member({ uid: 'admin1', role: 'admin', attends: false }),
      member({ uid: 'b', name: 'Beto' }),
      member({ uid: 'a', name: 'Ana', defaultAssignee: true }),
    ])
    expect(opts).toEqual([
      { uid: 'a', name: 'Ana', isDefault: true },
      { uid: 'b', name: 'Beto', isDefault: false },
    ])
  })
  it('starts on the default asesor; with no default nothing is chosen for her', () => {
    expect(startingAttends([{ uid: 'a', name: 'Ana', isDefault: true }])).toEqual({ kind: 'asesor', uid: 'a', name: 'Ana' })
    expect(startingAttends([{ uid: 'b', name: 'Beto', isDefault: false }])).toBeNull()
  })
  it('with nobody who attends, it starts on "sin asesor"', () => {
    expect(startingAttends([])).toEqual({ kind: 'none' })
  })
  it('reads the team through membership.team; a refusal is null', async () => {
    const read = vi.fn()
      .mockResolvedValueOnce({ ok: true, team: { members: [member({ uid: 'a', name: 'Ana', defaultAssignee: true })] } })
      .mockResolvedValueOnce({ ok: false, thrown: true, code: 'x', message: 'x' })
    expect(await readAsesorOptions('norte', read as never)).toEqual([{ uid: 'a', name: 'Ana', isDefault: true }])
    expect(read).toHaveBeenCalledWith('norte')
    expect(await readAsesorOptions('norte', read as never)).toBeNull()
  })
})

describe('gatewaySave carries who attends (PUB-19)', () => {
  it('the asesor she chose goes as asesorUid', async () => {
    const send = vi.fn().mockResolvedValue({ ok: true })
    await gatewaySave('norte', 'p', send as never, { kind: 'asesor', uid: 'ana', name: 'Ana' })(ctx())
    const args = send.mock.calls[0]![0].args
    expect(args.asesorUid).toBe('ana')
    expect(args.withoutAsesor).toBeUndefined()
  })
  it('"sin asesor" goes as withoutAsesor, never with a pick', async () => {
    const send = vi.fn().mockResolvedValue({ ok: true })
    await gatewaySave('norte', 'p', send as never, { kind: 'none' })(ctx())
    const args = send.mock.calls[0]![0].args
    expect(args.withoutAsesor).toBe(true)
    expect(args.asesorUid).toBeUndefined()
  })
  it('a seated member sends no pick: she is in charge herself', async () => {
    const send = vi.fn().mockResolvedValue({ ok: true })
    await gatewaySave('norte', 'p', send as never)(ctx())
    expect(send.mock.calls[0]![0].args).toEqual(companyCreateArgs('property_x', property, listing))
  })
})

describe('¿De quién es la casa? — a member declares (PUB-21, LST-04, concept D6)', () => {
  it('asked of a member in charge of her listing, only with the switch on', () => {
    expect(asksWhoseHouse(seated, true)).toBe(true)
    expect(asksWhoseHouse({ ...seated, role: 'admin' }, true)).toBe(true)
    expect(asksWhoseHouse(seated, false)).toBe(false)
    expect(asksWhoseHouse(person, true)).toBe(false)
    // An asesor without a seat cannot publish. PUB-21b (D14): an administradora
    // who does not attend is asked too, beside «Quién atiende».
    expect(asksWhoseHouse(unseatedAsesor, true)).toBe(false)
    expect(asksWhoseHouse(unseatedAdmin, true)).toBe(true)
    expect(asksWhoseHouse(unseatedAdmin, false)).toBe(false)
  })
  it('the line under the choice names the inmobiliaria twice, as drawn', () => {
    expect(companyInChargeLine(seated)).toBe('Se publica como Norte Inmobiliaria, contigo a cargo, y se queda con Norte Inmobiliaria si te vas.')
  })
  it('De un cliente: the tick, and the copy when there is one; Mía: no tick', () => {
    expect(declarationArgs({ ownership: 'client' })).toEqual({ ownership: 'client', authorisation: { declared: true } })
    expect(declarationArgs({ ownership: 'client', fileKey: 'listingAuthorisations/norte/u1/5-c.pdf' }))
      .toEqual({ ownership: 'client', authorisation: { declared: true, fileKey: 'listingAuthorisations/norte/u1/5-c.pdf' } })
    expect(declarationArgs({ ownership: 'own' })).toEqual({ ownership: 'own' })
  })
  it('gatewaySave sends the declaration with listing.create', async () => {
    const send = vi.fn().mockResolvedValue({ ok: true })
    await gatewaySave('norte', 'p', send as never, null, { ownership: 'client', fileKey: 'listingAuthorisations/norte/u1/5-c.pdf' })(ctx())
    const args = send.mock.calls[0]![0].args
    expect(args.ownership).toBe('client')
    expect(args.authorisation).toEqual({ declared: true, fileKey: 'listingAuthorisations/norte/u1/5-c.pdf' })
    expect(args.asesorUid).toBeUndefined()
  })
  it('without a declaration (switch off) nothing is added', async () => {
    const send = vi.fn().mockResolvedValue({ ok: true })
    await gatewaySave('norte', 'p', send as never, null, null)(ctx())
    expect(send.mock.calls[0]![0].args).toEqual(companyCreateArgs('property_x', property, listing))
  })
})
