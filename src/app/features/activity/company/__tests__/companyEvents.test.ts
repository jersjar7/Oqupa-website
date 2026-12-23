// ACT-CO — the company rows of Actividad, in the words drawn in Z50 (a
// member's own edits) and Z51 (the administradora's view of the team).
import { describe, it, expect } from 'vitest'
import {
  companyEventFromDoc, memberTitle, teamTitle, detailLine, groupByDay, kindsLabel, typeOf,
  type CompanyEvent,
} from '../companyEvents'

const doc = (over: Record<string, unknown> = {}) => ({
  inmId: 'inmA', command: 'listing.editDetails', result: 'applied', via: 'web',
  actor: { kind: 'person', uid: 'jorge' }, accountKey: 'inm_inmA',
  target: { kind: 'listing', id: 'L1' },
  before: { version: 3, price: { amount: 350000, currency: 'PEN' }, photoCount: 2 },
  after: { version: 4, price: { amount: 340000, currency: 'PEN' }, photoCount: 5 },
  summary: { kinds: ['price'], photosAdded: 0, photosRemoved: 0 },
  at: new Date('2026-12-09T16:20:00Z'),
  visibleTo: ['jorge'],
  ...over,
})
const ev = (over: Record<string, unknown> = {}): CompanyEvent => companyEventFromDoc('e1', doc(over))!

describe('companyEventFromDoc', () => {
  it('reads a company edit', () => {
    const e = ev()
    expect(e).toMatchObject({ id: 'e1', inmId: 'inmA', actorUid: 'jorge', kinds: ['price'], photosAdded: 0, listingId: 'L1' })
    expect(e.priceBefore).toEqual({ amount: 350000, currency: 'PEN' })
  })
  it('drops personal rows, other commands, refused rows and session reads', () => {
    expect(companyEventFromDoc('x', doc({ inmId: null }))).toBeNull()
    expect(companyEventFromDoc('x', doc({ command: 'membership.invite' }))).toBeNull()
    expect(companyEventFromDoc('x', doc({ result: 'refused' }))).toBeNull()
    expect(companyEventFromDoc('x', doc({ command: 'session.read' }))).toBeNull()
    expect(companyEventFromDoc('x', 'nope')).toBeNull()
  })
  it('an older row with only a price reads as a price change', () => {
    const e = companyEventFromDoc('o', doc({ summary: undefined }))!
    expect(e.kinds).toEqual(['price'])
  })
  it('an AI description change (listing.update) is a description change by that AI', () => {
    const e = companyEventFromDoc('a', doc({
      command: 'listing.update', actor: { kind: 'ai', uid: 'jorge', client: 'chatgpt' }, summary: undefined,
      before: { version: 1, description: 'a' }, after: { version: 2, description: 'b' },
    }))!
    expect(e.kinds).toEqual(['description'])
    expect(e.ai).toBe('ChatGPT')
  })
})

describe('the words of a row', () => {
  it('names one kind of change as drawn, for the member and for the team', () => {
    expect(memberTitle(ev(), 'una casa')).toBe('Cambiaste el precio de una casa')
    expect(teamTitle(ev(), 'una casa')).toBe('Cambió el precio de una casa')
    const photos = ev({ summary: { kinds: ['photos'], photosAdded: 3, photosRemoved: 0 } })
    expect(memberTitle(photos, 'una casa')).toBe('Agregaste 3 fotos a una casa')
    expect(teamTitle(photos, 'una casa')).toBe('Agregó 3 fotos a una casa')
    const one = ev({ summary: { kinds: ['photos'], photosAdded: 1, photosRemoved: 0 } })
    expect(memberTitle(one, 'una casa')).toBe('Agregaste 1 foto a una casa')
    const gone = ev({ summary: { kinds: ['photos'], photosAdded: 0, photosRemoved: 2 } })
    expect(memberTitle(gone, 'una casa')).toBe('Quitaste 2 fotos de una casa')
    expect(teamTitle(gone, 'una casa')).toBe('Quitó 2 fotos de una casa')
    const d = ev({ summary: { kinds: ['description'], photosAdded: 0, photosRemoved: 0 } })
    expect(memberTitle(d, 'una casa')).toBe('Cambiaste la descripción de una casa')
  })
  it('several kinds at once say so, and the detail names them', () => {
    const e = ev({ summary: { kinds: ['price', 'description', 'photos'], photosAdded: 1, photosRemoved: 0 } })
    expect(memberTitle(e, 'una casa')).toBe('Cambiaste varios datos de una casa')
    expect(kindsLabel(e)).toBe('precio, descripción y fotos')
  })
  it('an AI change names the AI', () => {
    const e = companyEventFromDoc('a', doc({ command: 'listing.update', actor: { kind: 'ai', uid: 'jorge', client: 'chatgpt' }, summary: undefined, before: { description: 'a' }, after: { description: 'b' } }))!
    expect(memberTitle(e, 'una casa')).toBe('ChatGPT cambió la descripción')
    expect(teamTitle(e, 'una casa')).toBe('Cambió la descripción con ChatGPT')
  })
  it('the detail line shows the price move and, for a member, the company', () => {
    expect(detailLine(ev(), { label: 'Casa en Castilla' }, 'Sol del Norte')).toBe('Casa en Castilla · Sol del Norte · S/ 350,000 → S/ 340,000')
    expect(detailLine(ev(), { label: 'Casa en Castilla' })).toBe('Casa en Castilla · S/ 350,000 → S/ 340,000')
    const d = ev({ summary: { kinds: ['description'], photosAdded: 0, photosRemoved: 0 } })
    expect(detailLine(d, { label: 'Casa en Castilla' }, 'Sol del Norte')).toBe('Casa en Castilla · Sol del Norte')
  })
  it('a listing that is gone is named, not pretended', () => {
    expect(detailLine(ev({ summary: { kinds: ['description'], photosAdded: 0, photosRemoved: 0 } }), undefined)).toBe('Publicación')
  })
  it('the type word carries its article', () => {
    expect(typeOf('Casa en Castilla')).toBe('una casa')
    expect(typeOf('Departamento en Piura')).toBe('un departamento')
    expect(typeOf('Cuarto en Piura')).toBe('un cuarto')
    expect(typeOf('Publicación')).toBe('una propiedad')
    expect(typeOf(undefined)).toBe('una propiedad')
  })
})

describe('groupByDay', () => {
  it('groups by Lima day, newest first, labelling today', () => {
    const now = new Date('2026-12-09T20:00:00Z')
    const rows = [
      ev({ at: new Date('2026-12-09T16:20:00Z') }),
      { ...ev({ at: new Date('2026-12-09T14:48:00Z') }), id: 'e2' },
      { ...ev({ at: new Date('2026-12-08T23:00:00Z') }), id: 'e3' },
    ]
    const g = groupByDay(rows, now)
    expect(g.map((x) => x.label)).toEqual(['Hoy · 9 de diciembre', '8 de diciembre'])
    expect(g[0]!.rows.map((r) => r.id)).toEqual(['e1', 'e2'])
  })
})

describe('clockLabel', () => {
  it('is Lima time without a leading zero, as drawn («9:40»)', async () => {
    const { clockLabel } = await import('../companyEvents')
    expect(clockLabel(new Date('2026-12-09T14:40:00Z'))).toBe('9:40')
    expect(clockLabel(new Date('2026-12-09T16:20:00Z'))).toBe('11:20')
    expect(clockLabel(null)).toBe('')
  })
})
