import { describe, expect, it } from 'vitest'
import {
  companyBack, companyPath, displayAddress, fromCompanyState, isPageSlug, operationsWord, pageQrText, parseCompany, parseFeed,
  parseProfile, parseSlug, placesLine, shareLink, siteOrigin, teamOf, vitrinaQrText, whatsappDigits, type AsesorProfile,
} from '../publicPages'

const INM = {
  name: 'Sol del Norte', slug: 'sol-del-norte', status: 'active', reviewAccount: false, about: 'Desde 2014.',
  logoKey: 'inm-logos/inmA/1.webp', coverKey: 'inm-covers/inmA/1.webp', districts: ['PE200101', 'PE200104'],
  rucVerified: { state: 'verified', at: 1, by: 'team' }, whatsappDisplay: '987 654 321',
  createdAt: new Date('2026-03-02T12:00:00Z'),
  // Private or internal: never reach the page.
  ruc: '20601234567', legalName: 'SOL DEL NORTE S.A.C.', holderUid: 'ada', createdByUid: 'ada',
}

describe('parseCompany', () => {
  it('keeps only what the page shows', () => {
    const c = parseCompany('inmA', INM)!
    expect(c).toEqual({
      id: 'inmA', name: 'Sol del Norte', slug: 'sol-del-norte', about: 'Desde 2014.', logoKey: 'inm-logos/inmA/1.webp',
      coverKey: 'inm-covers/inmA/1.webp', districts: ['PE200101', 'PE200104'], whatsapp: '51987654321', rucVerified: true, sinceYear: 2026,
      // NEG-22: never set → Modo vitrina's defaults.
      vitrina: { on: true, show: 'todas', seconds: 12 },
    })
    expect(JSON.stringify(c)).not.toMatch(/20601234567|S\.A\.C|ada/)
  })
  it('NEG-22: keeps the Modo vitrina settings, defaults for anything broken', () => {
    expect(parseCompany('inmA', { ...INM, vitrina: { on: false, show: 'alquiler', seconds: 20 } })!.vitrina).toEqual({ on: false, show: 'alquiler', seconds: 20 })
    expect(parseCompany('inmA', { ...INM, vitrina: { on: 'no', show: 'casas', seconds: 1, extra: 1 } })!.vitrina).toEqual({ on: true, show: 'todas', seconds: 12 })
    expect(parseCompany('inmA', { ...INM, vitrina: ['x'] })!.vitrina).toEqual({ on: true, show: 'todas', seconds: 12 })
  })
  it('is not a public page when closed, a review agency, or without the review flag', () => {
    expect(parseCompany('inmA', { ...INM, status: 'closed' })).toBeNull()
    expect(parseCompany('inmA', { ...INM, reviewAccount: true })).toBeNull()
    const { reviewAccount: _r, ...noFlag } = INM
    expect(parseCompany('inmA', noFlag)).toBeNull()
    expect(parseCompany('inmA', { ...INM, status: 'sin_titular' })).not.toBeNull()
  })
  it('shows Verificada only for a verified RUC', () => {
    expect(parseCompany('inmA', { ...INM, rucVerified: { state: 'pending' } })!.rucVerified).toBe(false)
    expect(parseCompany('inmA', { ...INM, rucVerified: { state: 'rejected' } })!.rucVerified).toBe(false)
  })
  it('drops a picture that is not ours and an address that is not a page address', () => {
    const c = parseCompany('inmA', { ...INM, logoKey: 'https://evil.example/x.png', coverKey: '../../etc', slug: 'explorar' })!
    expect(c.logoKey).toBeNull()
    expect(c.coverKey).toBeNull()
    expect(c.slug).toBeNull()
    expect(parseCompany('inmA', { ...INM, logoKey: 'https://images.oqupa.com/inm-logos/a.webp' })!.logoKey).toBe('https://images.oqupa.com/inm-logos/a.webp')
  })
})

describe('whatsappDigits', () => {
  it('takes a Peruvian mobile only', () => {
    expect(whatsappDigits('987654321')).toBe('51987654321')
    expect(whatsappDigits('+51 987 654 321')).toBe('51987654321')
    expect(whatsappDigits('073 123456')).toBeNull()
    expect(whatsappDigits('https://wa.me/1')).toBeNull()
    expect(whatsappDigits(undefined)).toBeNull()
  })
})

describe('parseFeed', () => {
  it('reads a public feed; vitrina ids must be on the page', () => {
    const f = parseFeed({ public: true, slug: 'sol-del-norte', shortCode: 'abc2def', listingIds: ['l1', 'l2'], listingCount: 2, vitrinaIds: ['l2', 'lX'], extras: true })!
    expect(f).toEqual({ public: true, slug: 'sol-del-norte', shortCode: 'abc2def', listingIds: ['l1', 'l2'], listingCount: 2, vitrinaIds: ['l2'], extras: true })
  })
  it('a page that is not public, a bad code, or extras not literally true', () => {
    expect(parseFeed({ public: false, listingIds: [] })).toBeNull()
    const f = parseFeed({ public: true, shortCode: 'ABC1DEF', listingIds: ['l1', 'bad id/'], extras: 'yes' })!
    expect(f.shortCode).toBeNull()
    expect(f.listingIds).toEqual(['l1'])
    expect(f.extras).toBe(false)
  })
})

describe('parseProfile', () => {
  const P = {
    uid: 'lucia', name: 'Lucía Paredes', photoKey: 'user-photos/lucia/1.webp', slug: 'lucia-paredes', districts: ['PE200101'],
    inmId: 'inmA', inmName: 'Sol del Norte', inmSlug: 'sol-del-norte', listingIds: ['l1'], listingCount: 1, reviewAccount: false,
    rating: { average: 4.8, count: 12 }, phone: '987654321', email: 'lucia@example.com',
  }
  it('keeps no phone, email or rating', () => {
    const p = parseProfile('lucia', P)!
    expect(JSON.stringify(p)).not.toMatch(/987654321|lucia@|4\.8/)
    expect(p.mvcsNumber).toBeNull()
  })
  it('shows the MVCS number only when confirmed', () => {
    expect(parseProfile('lucia', { ...P, mvcs: { number: '04821', state: 'confirmado' } })!.mvcsNumber).toBe('04821')
    expect(parseProfile('lucia', { ...P, mvcs: { number: '04821', state: 'pendiente' } })!.mvcsNumber).toBeNull()
  })
  it('a review person, a profile without the flag, or one for another uid is not public', () => {
    expect(parseProfile('lucia', { ...P, reviewAccount: true })).toBeNull()
    const { reviewAccount: _r, ...noFlag } = P
    expect(parseProfile('lucia', noFlag)).toBeNull()
    expect(parseProfile('lucia', { ...P, uid: 'someone-else' })).toBeNull()
  })
})

describe('parseSlug', () => {
  it('a retired address points to nobody', () => {
    expect(parseSlug({ kind: 'asesor', targetId: null, retired: true, current: false })).toEqual({ kind: 'asesor', targetId: null, current: false })
    expect(parseSlug({ kind: 'inmobiliaria', targetId: 'inmA', current: true })).toEqual({ kind: 'inmobiliaria', targetId: 'inmA', current: true })
    expect(parseSlug({ kind: 'listing', targetId: 'x' })).toBeNull()
  })
})

describe('addresses and QR text', () => {
  const c = { id: 'inmA', slug: 'sol-del-norte', name: 'Sol del Norte' }
  it('the page lives at its slug, else by id', () => {
    expect(companyPath(c)).toBe('/sol-del-norte')
    expect(companyPath({ id: 'inmA', slug: null })).toBe('/inmobiliaria/inmA')
    expect(displayAddress('https://oqupa.com', c)).toBe('oqupa.com/sol-del-norte')
  })
  it('the share link and QR are the short link of this site', () => {
    expect(shareLink('https://oqupa.com', c, { shortCode: 'abc2def' })).toBe('https://oqupa.com/i/abc2def')
    expect(pageQrText('https://oqupa.com', c, { shortCode: 'abc2def' })).toBe('https://oqupa.com/i/abc2def?qr=1')
    expect(pageQrText('https://oqupa.com', c, { shortCode: null })).toBe('https://oqupa.com/sol-del-norte')
  })
  it('the vitrina QR is always this site’s own listing page', () => {
    expect(vitrinaQrText('https://oqupa.com', 'l1')).toBe('https://oqupa.com/property/l1?utm_source=share&utm_medium=qr&utm_content=vitrina')
    expect(vitrinaQrText('https://oqupa.com', '../evil')).toBeNull()
    expect(vitrinaQrText('https://oqupa.com', 'x?next=https://evil.example')).toBeNull()
  })
  it('www and the bare domain both share oqupa.com; staging shares itself', () => {
    expect(siteOrigin({ hostname: 'www.oqupa.com', origin: 'https://www.oqupa.com' })).toBe('https://oqupa.com')
    expect(siteOrigin({ hostname: 'oqupa-staging.web.app', origin: 'https://oqupa-staging.web.app' })).toBe('https://oqupa-staging.web.app')
  })
  it('page addresses follow the server rules', () => {
    expect(isPageSlug('sol-del-norte')).toBe(true)
    for (const bad of ['explorar', 'app', 'oqupa-piura', 'ab', 'Sol', '20601234567', 'tel-987-654-321']) expect([bad, isPageSlug(bad)]).toEqual([bad, false])
  })
})

describe('«Volver a …»', () => {
  const company = { id: 'inmA', name: 'Sol del Norte', slug: 'sol-del-norte' }
  it('only for a listing of that inmobiliaria', () => {
    const state = fromCompanyState(company)
    expect(companyBack(state, { inmId: 'inmA' })).toEqual({ name: 'Sol del Norte', path: '/sol-del-norte' })
    expect(companyBack(state, { inmId: 'inmB' })).toBeNull()
    expect(companyBack(state, { inmId: undefined })).toBeNull()
    expect(companyBack(null, { inmId: 'inmA' })).toBeNull()
  })
  it('never to an address outside our own page paths', () => {
    for (const path of ['https://evil.example', '//evil.example', '/app/listings', '/explorar', 'javascript:alert(1)']) {
      expect([path, companyBack({ fromCompany: { inmId: 'inmA', name: 'X', path } }, { inmId: 'inmA' })]).toEqual([path, null])
    }
    expect(companyBack({ fromCompany: { inmId: 'inmA', name: 'X', path: '/inmobiliaria/inmA' } }, { inmId: 'inmA' })).toEqual({ name: 'X', path: '/inmobiliaria/inmA' })
  })
})

describe('words and the team', () => {
  it('operations and places', () => {
    expect(operationsWord(['venta', 'alquiler', 'venta'])).toBe('Venta y alquiler')
    expect(operationsWord(['alquiler'])).toBe('Alquiler')
    expect(operationsWord([])).toBeNull()
    expect(placesLine(['Piura', 'Castilla'])).toBe('Piura · Castilla')
    expect(placesLine(['A', 'B', 'C', 'D', 'E'])).toBe('A · B · C y 2 más')
  })
  it('the team: asesores in charge of its listings whose profile names this inmobiliaria, most listings first', () => {
    const p = (uid: string, inmId: string | null, n: number): AsesorProfile => ({
      uid, name: uid, photoKey: null, slug: uid, districts: [], inmId, inmName: null, inmSlug: null, listingIds: [], listingCount: n, mvcsNumber: null,
    })
    const profiles = new Map([['ana', p('ana', 'inmA', 3)], ['beto', p('beto', 'inmA', 9)], ['carla', p('carla', 'inmB', 4)], ['dora', null]])
    expect(teamOf('inmA', ['ana', 'beto', 'ana', null, 'carla', 'dora', undefined], profiles).map((x) => x.uid)).toEqual(['beto', 'ana'])
  })
})
