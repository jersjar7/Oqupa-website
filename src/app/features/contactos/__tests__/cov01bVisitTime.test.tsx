// @vitest-environment jsdom
// COV-01b — a Contactos row with a booked visit reads «VISITA AGENDADA · LUN
// 7 DIC, 17:00» (concept w-contactos): `lead.list` sends `visit.local`.
import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import type { Contact } from '../contactosService'

const call = vi.hoisted(() => vi.fn())
vi.mock('firebase/functions', () => ({ getFunctions: vi.fn(() => ({})), httpsCallable: vi.fn(() => call) }))

import ContactsTable from '../components/ContactsTable'
import { listContacts } from '../contactosService'
import { bookedLine } from '../contactosWords'

const NOW = new Date('2026-12-07T14:41:00Z')
const contact = (over: Partial<Contact> = {}): Contact => ({
  leadId: 'lead-1', listingId: 'list-1', accountKey: 'acct-1',
  listing: { title: 'Depto. en Castilla', photo: null, active: true },
  name: 'Daniel Vega', kinds: ['asistente_chat'], arrival: 'whatsapp',
  firstAt: '2026-12-05T16:48:00Z', lastAt: '2026-12-05T16:48:00Z',
  status: 'visita', hasVisit: true, canBook: true, agendaElsewhere: false, visitLocal: null,
  ...over,
})

describe('the booked line', () => {
  it('with the day and time when sent; the words alone otherwise', () => {
    expect(bookedLine('2026-12-07 17:00')).toBe('Visita agendada · lun 7 dic, 17:00')
    expect(bookedLine(null)).toBe('Visita agendada')
  })

  it('in the drawn table (shown in capitals)', () => {
    render(<ContactsTable contacts={[contact({ visitLocal: '2026-12-07 17:00' })]} now={NOW} onBook={() => {}} />)
    const line = screen.getByTestId('contact-booked')
    expect(line.textContent).toBe('Visita agendada · lun 7 dic, 17:00')
    expect(line.className).toContain('uppercase')
    // The day and time stay on one line (design review r1).
    expect(screen.getByText('lun 7 dic, 17:00').className).toContain('whitespace-nowrap')
  })
})

describe('lead.list', () => {
  it('reads visit.local; anything malformed is no time', async () => {
    const raw = (visit: unknown) => ({
      leadId: 'lead-1', listingId: 'list-1', accountKey: 'acct-1', listing: { title: 'Casa', photo: null, active: true },
      name: null, kinds: [], arrival: null, firstAt: '2026-12-05T16:48:00Z', lastAt: '2026-12-05T16:48:00Z',
      status: 'visita', hasVisit: true, canBook: true, agendaElsewhere: false, visit,
    })
    call.mockResolvedValueOnce({ data: { status: 'ok', visitsOn: true, contacts: [
      raw({ start: '2026-12-07T22:00:00.000Z', local: '2026-12-07 17:00' }), raw(null), raw({ local: '<b>' }), raw('2026-12-07 17:00'),
    ] } })
    const out = await listContacts('me')
    expect(out.ok && out.contacts.map((c) => c.visitLocal ?? null)).toEqual(['2026-12-07 17:00', null, null, null])
  })
})
