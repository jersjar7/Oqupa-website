// NOT-01 — where a notification opens on the website. The list of types is a
// copy of the app repo's functions/lib/notification-catalogue.json; when that
// repo sits beside this one (the Oqupa-Platform layout) the two must be equal.
import { describe, it, expect } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createHash } from 'node:crypto'
import catalogue from '../notification-catalogue.json'
import {
  NOTIFICATIONS_PAGE_PATH,
  notificationPath,
  KNOWN_NOTIFICATION_TYPES,
} from '../notificationPath'

const sibling = resolve(__dirname, '../../../../oqupa/functions/lib/notification-catalogue.json')

describe('the catalogue copy', () => {
  it.runIf(existsSync(sibling))('equals the app repo catalogue', () => {
    expect(catalogue).toEqual(JSON.parse(readFileSync(sibling, 'utf8')))
  })

  it('is the version the app repo pins (copy the file again and update both hashes on a change)', () => {
    // The app repo's functions/__tests__/notification_catalogue_test.js pins
    // the same hash, so a catalogue change there fails until it is copied here.
    const raw = readFileSync(resolve(__dirname, '../notification-catalogue.json'))
    expect(createHash('sha256').update(raw).digest('hex')).toBe(
      // Changed by design (WA-04 + LEAD-06 / ACC-13 + LST-12 + PRO-00): whatsappIdle, hand-over notices, Reservada check,
      // a join request closed after 7 days, joinPaid (FIX-Q-a-asj), planEnding (FIX-Q-a-plan), studioProjectReady and studioProjectFailed (STU-01a), the five AI notices (IA-34/35), all off, and STU-SPEND-APPROVAL (approvalWaiting also carries a quoteId for a member's request to spend the company's credits).
      'fe5b467ce0ca62ba547b8c63b4ce5d2d1fdb081667abbafecdb0cc63c15d1a19',
    )
  })

  it('knows every catalogued type', () => {
    expect([...KNOWN_NOTIFICATION_TYPES].sort()).toEqual(catalogue.types.map((t) => t.type).sort())
  })

  it('has no saved-search or Avísame type (meeting 2026-12-11)', () => {
    for (const t of catalogue.types) expect(t.type).not.toMatch(/saved.?search|alert|avisame/i)
  })
})

describe('notificationPath', () => {
  const ids = { listingId: 'l-1', propertyId: 'p-1', listingIds: 'l-1', kind: 'single' }

  // IA-32: these open the AI screen they are about (tested at the end of this file), not the catalogue's general page.
  const OWN_SCREEN = new Set(['approvalWaiting', 'aiPermissionRequested', 'aiAccessDenied', 'aiConnectionExpiring', 'aiConnectionByAdmin', 'aiConnectionRoleChanged', 'aiChangesDone'])
  it.each(catalogue.types.filter((t) => !OWN_SCREEN.has(t.type)).map((t) => [t.type, t.web]))('%s opens its catalogue target (%s)', (type, web) => {
    const path = notificationPath(type, ids)
    const expected: Record<string, string> = {
      propertyDetail: '/property/l-1',
      userProperties: '/app/listings',
      agentAssignments: '/app/leads',
      leads: '/app/leads',
      profile: '/app/profile',
      paymentHistory: '/app/payments',
      home: '/explorar',
      notifications: NOTIFICATIONS_PAGE_PATH,
      activity: '/app/actividad',
      contactos: '/app/visitas',
    }
    // The screen is the catalogue's; NEG-15c's ownerAsk adds which question opens there.
    expect(path.split('?')[0]).toBe(expected[web])
  })

  it('a new lead opens Visitas → Contactos (LEAD-07)', () => {
    expect(notificationPath('newLead', { leadId: 'd-1', listingId: 'l-1' })).toBe('/app/visitas')
  })

  it('the hand-over notices (LEAD-06 / ACC-13) open where the app opens them', () => {
    expect(notificationPath('visitInherited', {})).toBe('/app/visitas')
    expect(notificationPath('visitHandedOver', { listingId: 'L1' })).toBe('/property/L1')
    expect(notificationPath('agentLeftInmobiliaria', { listingId: 'L1' })).toBe('/app/listings')
    // NEG-15b: her asesor joined an inmobiliaria (the question is asked in the app).
    // NEG-15c: her reminders open that question (E10, the email's landing).
    expect(notificationPath('ownerAsk', { listingId: 'L1' })).toBe('/app/listings?tuAsesor=L1')
    expect(notificationPath('ownerAsk', {})).toBe('/app/listings')
    expect(notificationPath('ownerAskLapsed', { listingId: 'L1' })).toBe('/app/listings')
    expect(notificationPath('ownerAskAsesor', { listingId: 'L1' })).toBe('/app/leads')
    expect(notificationPath('memberLeft', {})).toBe('/app/notificaciones')
  })

  it('an unknown type opens the notifications list', () => {
    expect(notificationPath('somethingNew', {})).toBe(NOTIFICATIONS_PAGE_PATH)
    expect(notificationPath('', {})).toBe(NOTIFICATIONS_PAGE_PATH)
  })

  it('a listing notice without its id opens the list, never /property/undefined', () => {
    expect(notificationPath('listingSold', {})).toBe(NOTIFICATIONS_PAGE_PATH)
    expect(notificationPath('listingSold', { listingId: '' })).toBe(NOTIFICATIONS_PAGE_PATH)
  })

  it('boostLost without a listing id opens the owner’s listings, as on the app', () => {
    expect(notificationPath('boostLost', {})).toBe('/app/listings')
  })

  it('the listing id is URL-encoded', () => {
    expect(notificationPath('listingSold', { listingId: 'a/b' })).toBe('/property/a%2Fb')
  })

  describe('the nightly digest', () => {
    it('one listing opens it', () => {
      expect(notificationPath('newListingsDigest', { kind: 'returned', listingIds: 'l-9' })).toBe('/property/l-9')
    })
    it('a group opens the map', () => {
      expect(notificationPath('newListingsDigest', { kind: 'group', listingIds: 'l-1,l-2' })).toBe('/explorar')
    })
    it('no ids opens the map', () => {
      expect(notificationPath('newListingsDigest', { kind: 'group', listingIds: '' })).toBe('/explorar')
    })
  })
})

describe('IA-32: what your AI sends opens the screen it is about', () => {
  it('a waiting approval opens that approval; without its id, the list', () => {
    expect(notificationPath('approvalWaiting', { approvalId: 'ap_1' })).toBe('/ajustes/conexiones-ia/aprobaciones/ap_1')
    expect(notificationPath('approvalWaiting', {})).toBe('/ajustes/conexiones-ia/aprobaciones')
  })
  it('a permission asked, denied access, an ending or admin-changed connection open that connection', () => {
    for (const t of ['aiPermissionRequested', 'aiAccessDenied', 'aiConnectionExpiring', 'aiConnectionByAdmin', 'aiConnectionRoleChanged']) {
      expect(notificationPath(t, { connectionId: 'c1' })).toBe('/ajustes/conexiones-ia/c1')
    }
  })
  it('changes done open Actividad de tu IA', () => expect(notificationPath('aiChangesDone', { connectionId: 'c1' })).toBe('/ajustes/conexiones-ia/actividad'))
  it('an id that is not a plain id never becomes part of an address', () => {
    expect(notificationPath('approvalWaiting', { approvalId: '../../x' })).toBe('/ajustes/conexiones-ia/aprobaciones')
    expect(notificationPath('aiAccessDenied', { connectionId: 'a/b' })).toBe('/ajustes/conexiones-ia')
  })
})

describe('STU-WEB-PROJ: the video notices open the video page', () => {
  it('«Tu video está listo» and «No pudimos hacer tu video» open that project', () => {
    expect(notificationPath('studioProjectReady', { projectId: 'pj_1' })).toBe('/app/estudio/proyectos/pj_1')
    expect(notificationPath('studioProjectFailed', { projectId: 'pj_1' })).toBe('/app/estudio/proyectos/pj_1')
  })
  it('without a plain project id they open the notifications list, never a made-up path', () => {
    expect(notificationPath('studioProjectReady', {})).toBe('/app/notificaciones')
    expect(notificationPath('studioProjectReady', { projectId: '../../admin' })).toBe('/app/notificaciones')
  })
})
