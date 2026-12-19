// @vitest-environment jsdom
// COV-02 — Visitas as drawn (concept w-contactos F30, w-contactos-slot F31),
// behind `webConceptAlign`: two tabs, Agenda and Contactos; Contactos as a
// table (PERSONA, PROPIEDAD, QUÉ PASÓ, the action) with the person's initial;
// «hace 12 min» mid-line; Agendar visita with one green button and the times
// already taken crossed out. With the switch off, LEAD-07/ASI-02 as built.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import type { Contact, Slot } from '../contactosService'

const state = vi.hoisted(() => ({ align: true, agenda: 'on' as 'on' | 'off' }))
const svc = vi.hoisted(() => ({ listContacts: vi.fn(), offerVisitSlots: vi.fn(), bookVisit: vi.fn(), getAgenda: vi.fn() }))
vi.mock('@/lib/capabilitySwitches', () => ({
  useCapabilitySwitchState: (name: string) => (name === 'leads' ? true : name === 'webConceptAlign' ? state.align : false),
  useCapabilitySwitch: (name: string) => (name === 'webConceptAlign' ? state.align : false),
}))
vi.mock('@/app/components/shell/pageMetaContext', () => ({ useSetPageMeta: () => {} }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: (sel: (s: unknown) => unknown) => sel({ firebaseUser: { uid: 'me' } }) }))
vi.mock('@/hooks/useMediaQuery', () => ({ useIsDesktop: () => false, useMediaQuery: () => false }))
vi.mock('../contactosService', () => ({
  listContacts: (...a: unknown[]) => svc.listContacts(...a),
  offerVisitSlots: (...a: unknown[]) => svc.offerVisitSlots(...a),
  bookVisit: (...a: unknown[]) => svc.bookVisit(...a),
}))
vi.mock('@/app/features/visitas/visitasService', async (orig) => ({
  ...(await orig<typeof import('@/app/features/visitas/visitasService')>()),
  getAgenda: (...a: unknown[]) => svc.getAgenda(...a),
}))

import VisitasPage from '../pages/VisitasPage'

HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) { this.setAttribute('open', '') }
HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) { this.removeAttribute('open') }

// 12:00 in Lima, Saturday 12 December 2026.
const NOW = new Date('2026-12-12T17:00:00Z')

const contact = (over: Partial<Contact> = {}): Contact => ({
  leadId: 'lead-1', listingId: 'list-1', accountKey: 'acct-1',
  listing: { title: 'Casa en Los Ejidos', photo: 'property-photos/p1/1-0.webp', active: true },
  name: 'Rosa Medina', kinds: ['contact_gate'], arrival: 'direct',
  firstAt: '2026-12-12T16:48:00Z', lastAt: '2026-12-12T16:48:00Z',
  status: 'nuevo', hasVisit: false, canBook: true, agendaElsewhere: false,
  ...over,
})

const slots: Slot[] = [
  { token: 't-1130', local: '2026-12-14 11:30' },
  { token: 't-1200', local: '2026-12-14 12:00' },
]

const emptyAgenda = { ok: true, agenda: { hours: null, visits: [], remindersOn: false, truncated: false } }
const agendaWith = (locals: string[]) => ({
  ok: true,
  agenda: {
    hours: null, remindersOn: false, truncated: false,
    visits: locals.map((local, i) => ({
      visitId: `v${i}`, version: 1, accountKey: 'me', listingId: 'x', leadId: null,
      start: new Date(Date.parse(`${local.replace(' ', 'T')}:00-05:00`)).toISOString(),
      end: new Date(Date.parse(`${local.replace(' ', 'T')}:00-05:00`) + 1_800_000).toISOString(),
      local, buyerName: 'Otra persona', bookedVia: 'asesor', bookedAt: null, reminderAt: null, reminderSentAt: null, handover: null,
      listing: { title: 'Casa', photo: null, district: null, price: null, currency: null, propertyType: null, bedrooms: null, areaM2: null },
    })),
  },
})

const renderPage = () => render(
  <MemoryRouter initialEntries={['/app/visitas']}>
    <Routes>
      <Route path="/app/visitas" element={<VisitasPage />} />
      <Route path="/app" element={<div>PANEL</div>} />
    </Routes>
  </MemoryRouter>,
)

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
  state.align = true
  state.agenda = 'on'
  svc.listContacts.mockReset()
  svc.offerVisitSlots.mockReset()
  svc.bookVisit.mockReset()
  svc.getAgenda.mockReset()
  svc.getAgenda.mockImplementation(async () => (state.agenda === 'on' ? emptyAgenda : { ok: false, code: 'not_available', message: 'No disponible.' }))
})
afterEach(() => { vi.useRealTimers() })

describe('switch off: as built', () => {
  it('no tabs; the CONTACTOS heading and the card rows', async () => {
    state.align = false
    svc.listContacts.mockResolvedValue({ ok: true, contacts: [contact()] })
    renderPage()
    expect(await screen.findByRole('heading', { name: 'Contactos' })).toBeTruthy()
    expect(screen.queryByRole('radiogroup', { name: 'Visitas' })).toBeNull()
    expect(screen.queryByText('Persona')).toBeNull()
  })
})

describe('switch on: the two tabs', () => {
  it('Agenda first; Contactos shows the table', async () => {
    svc.listContacts.mockResolvedValue({ ok: true, contacts: [contact()] })
    renderPage()
    const tabs = await screen.findByRole('radiogroup', { name: 'Visitas' })
    const agenda = within(tabs).getByRole('radio', { name: 'Agenda' })
    expect(agenda.getAttribute('aria-checked')).toBe('true')
    // The Contactos panel waits behind its tab.
    expect(screen.queryByRole('list', { name: 'Contactos' })).toBeNull()
    fireEvent.click(within(tabs).getByRole('radio', { name: 'Contactos' }))
    expect(await screen.findByRole('list', { name: 'Contactos' })).toBeTruthy()
    for (const h of ['Persona', 'Propiedad', 'Qué pasó']) expect(screen.getByText(h)).toBeTruthy()
  })

  it('with the agenda off on the server: Contactos alone, no tabs', async () => {
    state.agenda = 'off'
    svc.listContacts.mockResolvedValue({ ok: true, contacts: [contact()] })
    renderPage()
    expect(await screen.findByRole('list', { name: 'Contactos' })).toBeTruthy()
    expect(screen.queryByRole('radiogroup', { name: 'Visitas' })).toBeNull()
  })
})

describe('switch on: a Contactos row', () => {
  const openContactos = async () => {
    renderPage()
    fireEvent.click(within(await screen.findByRole('radiogroup', { name: 'Visitas' })).getByRole('radio', { name: 'Contactos' }))
    return screen.findAllByRole('listitem')
  }

  it('the initial, the name, the listing, what happened with «hace 12 min» mid-line', async () => {
    svc.listContacts.mockResolvedValue({ ok: true, contacts: [contact()] })
    const [row] = await openContactos()
    const r = within(row!)
    expect(r.getByTestId('contact-initial').textContent).toBe('R')
    expect(r.getByText('Rosa Medina')).toBeTruthy()
    expect(r.getByText('Casa en Los Ejidos')).toBeTruthy()
    expect(row!.textContent).toContain('Pidió tu contacto · Desde Oqupa · hace 12 min')
    expect(r.getByRole('button', { name: 'Agendar visita' })).toBeTruthy()
  })

  it('an unnamed person: a person icon and «Persona interesada»; a booked one: VISITA AGENDADA and AGENDAR OTRA VISITA', async () => {
    svc.listContacts.mockResolvedValue({ ok: true, contacts: [
      contact({ leadId: 'a', name: null, kinds: ['whatsapp_tap'], arrival: 'share', lastAt: '2026-12-11T15:00:00Z' }),
      contact({ leadId: 'b', name: 'Daniel Vega', kinds: ['asistente_chat'], arrival: 'whatsapp', hasVisit: true }),
    ] })
    const [anon, booked] = await openContactos()
    expect(within(anon!).getByTestId('contact-person-icon')).toBeTruthy()
    expect(within(anon!).queryByTestId('contact-initial')).toBeNull()
    expect(within(anon!).getByText('Persona interesada')).toBeTruthy()
    expect(anon!.textContent).toContain('Abrió WhatsApp · Desde un enlace compartido · Ayer')
    expect(within(booked!).getByText('Visita agendada')).toBeTruthy()
    expect(within(booked!).getByRole('button', { name: 'Agendar otra visita' })).toBeTruthy()
  })

  it('a listing no longer active: «Publicación no activa», no button', async () => {
    svc.listContacts.mockResolvedValue({ ok: true, contacts: [contact({ listing: { title: 'Casa en Miraflores', photo: null, active: false } })] })
    const [row] = await openContactos()
    expect(within(row!).getByText('Publicación no activa')).toBeTruthy()
    expect(within(row!).queryByRole('button')).toBeNull()
  })
})

describe('switch on: Agendar visita', () => {
  it('one green button, and his taken times crossed out', async () => {
    svc.listContacts.mockResolvedValue({ ok: true, contacts: [contact({ name: null })] })
    svc.offerVisitSlots.mockResolvedValue({ ok: true, slots })
    svc.getAgenda.mockImplementation(async (_uid: string, _from: string, days?: number) => (days === 14 ? agendaWith(['2026-12-14 10:00', '2026-12-14 10:30']) : emptyAgenda))
    renderPage()
    fireEvent.click(within(await screen.findByRole('radiogroup', { name: 'Visitas' })).getByRole('radio', { name: 'Contactos' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Agendar visita' }))
    const dialog = await screen.findByRole('dialog')
    expect(await within(dialog).findByLabelText('10:00, ocupado')).toBeTruthy()
    expect(within(dialog).getByLabelText('10:30, ocupado')).toBeTruthy()
    expect(within(dialog).getByText('Persona interesada · Casa en Los Ejidos')).toBeTruthy()
    fireEvent.click(within(dialog).getByRole('button', { name: '12:00' }))
    const go = within(dialog).getByRole('button', { name: 'AGENDAR LUNES 14, 12:00' })
    expect(go.getAttribute('data-variant')).toBe('main')
  })

  it('switch off: the orange button as built, nothing crossed out from his agenda', async () => {
    state.align = false
    svc.listContacts.mockResolvedValue({ ok: true, contacts: [contact()] })
    svc.offerVisitSlots.mockResolvedValue({ ok: true, slots })
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Agendar visita' }))
    const dialog = await screen.findByRole('dialog')
    fireEvent.click(await within(dialog).findByRole('button', { name: '12:00' }))
    expect(within(dialog).getByRole('button', { name: 'AGENDAR LUNES 14, 12:00' }).getAttribute('data-variant')).toBe('publish')
    expect(svc.getAgenda.mock.calls.some((c) => c[2] === 14)).toBe(false)
  })
})
