// @vitest-environment jsdom
// LEAD-07 — Visitas → Contactos on the website (/app/visitas). Behind the
// `leads` server switch. The rows (who, which listing, how they came), VISITA
// AGENDADA, AGENDAR VISITA only where the server says canBook, the empty and
// failed states, not_available showing nothing, the refresh rule (open, focus,
// back to the tab, after a booking — no timers) and the Agendar visita window.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { StrictMode } from 'react'
import { render, screen, fireEvent, waitFor, within, act } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import type { Contact, Slot } from '../contactosService'

const state = vi.hoisted(() => ({
  switchState: true as boolean | 'loading',
  meta: null as unknown,
}))
const svc = vi.hoisted(() => ({
  listContacts: vi.fn(),
  offerVisitSlots: vi.fn(),
  bookVisit: vi.fn(),
}))
vi.mock('@/lib/capabilitySwitches', () => ({ useCapabilitySwitchState: (name: string) => (name === 'leads' ? state.switchState : false), useCapabilitySwitch: () => false }))
vi.mock('@/app/components/shell/pageMetaContext', () => ({ useSetPageMeta: (m: unknown) => { state.meta = m } }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: (sel: (s: unknown) => unknown) => sel({ firebaseUser: { uid: 'me' } }) }))
vi.mock('@/hooks/useMediaQuery', () => ({ useIsDesktop: () => false, useMediaQuery: () => false }))
vi.mock('../contactosService', () => ({
  listContacts: (...a: unknown[]) => svc.listContacts(...a),
  offerVisitSlots: (...a: unknown[]) => svc.offerVisitSlots(...a),
  bookVisit: (...a: unknown[]) => svc.bookVisit(...a),
}))

// ASI-02 put the week above Contactos; these LEAD-07 tests run with the
// `visits` switch off (the server answers not_available), the LEAD-07 page.
vi.mock('@/app/features/visitas/visitasService', async (orig) => ({
  ...(await orig<typeof import('@/app/features/visitas/visitasService')>()),
  getAgenda: vi.fn(async () => ({ ok: false, code: 'not_available', message: 'No disponible.' })),
}))

import VisitasPage from '../pages/VisitasPage'

// jsdom has no <dialog>.showModal / close.
HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) { this.setAttribute('open', '') }
HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) { this.removeAttribute('open') }

// 12:00 in Lima, Saturday 12 December 2026.
const NOW = new Date('2026-12-12T17:00:00Z')

const contact = (over: Partial<Contact> = {}): Contact => ({
  leadId: 'lead-1', listingId: 'list-1', accountKey: 'acct-1',
  listing: { title: 'Casa en Castilla', photo: 'property-photos/p1/1-0.webp', active: true },
  name: null, kinds: ['contact_gate'], arrival: 'facebook',
  firstAt: '2026-12-12T14:00:00Z', lastAt: '2026-12-12T14:00:00Z',
  status: 'nuevo', hasVisit: false, canBook: true, agendaElsewhere: false,
  ...over,
})

const slots: Slot[] = [
  { token: 't-hoy', local: '2026-12-12 16:00' },
  { token: 't-lun-10', local: '2026-12-14 10:00' },
  { token: 't-lun-11', local: '2026-12-14 11:30' },
  { token: 't-mie', local: '2026-12-16 09:00' },
]

const listOk = (contacts: Contact[], visitsOn = true) => ({ ok: true, contacts, visitsOn })

const renderPage = ({ strict = false } = {}) => {
  const tree = (
    <MemoryRouter initialEntries={['/app/visitas']}>
      <Routes>
        <Route path="/app/visitas" element={<VisitasPage />} />
        <Route path="/app" element={<div>PANEL</div>} />
      </Routes>
    </MemoryRouter>
  )
  return render(strict ? <StrictMode>{tree}</StrictMode> : tree)
}

const rows = () => within(screen.getByRole('list', { name: 'Contactos' })).getAllByRole('listitem')
const dialog = () => screen.getByRole('dialog')
/** A line drawn in parts (spans), matched by its whole text. */
const line = (text: string) => (_: string, el: Element | null) => el?.tagName === 'P' && el.textContent === text

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
  state.switchState = true
  svc.listContacts.mockReset()
  svc.offerVisitSlots.mockReset()
  svc.bookVisit.mockReset()
})
afterEach(() => {
  vi.useRealTimers()
})

describe('the page', () => {
  it('waits for the switch, and sends the person to Mi panel when it is off', async () => {
    state.switchState = 'loading'
    const { unmount } = renderPage()
    expect(screen.getByRole('status')).toBeTruthy()
    expect(svc.listContacts).not.toHaveBeenCalled()
    unmount()
    state.switchState = false
    renderPage()
    expect(screen.getByText('PANEL')).toBeTruthy()
    expect(svc.listContacts).not.toHaveBeenCalled()
  })

  it('is titled Visitas, with one CONTACTOS section', async () => {
    svc.listContacts.mockResolvedValue(listOk([contact()]))
    renderPage()
    expect(state.meta).toMatchObject({ title: 'Visitas' })
    expect(await screen.findByRole('heading', { name: 'Contactos' })).toBeTruthy()
    expect(svc.listContacts).toHaveBeenCalledWith('me')
  })

  it('a row: the person (or Persona interesada), the listing, how they came', async () => {
    svc.listContacts.mockResolvedValue(listOk([
      contact(),
      contact({ leadId: 'lead-2', name: 'Nombre Ficticio', kinds: ['whatsapp_tap'], arrival: 'other', lastAt: '2026-12-11T05:30:00Z' }),
    ]))
    renderPage()
    await screen.findByRole('list', { name: 'Contactos' })
    const [a, b] = rows()
    expect(within(a!).getByText('Persona interesada')).toBeTruthy()
    expect(within(a!).getByText('Casa en Castilla')).toBeTruthy()
    expect(within(a!).getByText(line('Pidió tu contacto · Desde Facebook · Hace 3 h'))).toBeTruthy()
    expect(within(b!).getByText('Nombre Ficticio')).toBeTruthy()
    expect(within(b!).getByText(line('Abrió WhatsApp · Ayer'))).toBeTruthy()
  })

  it('the listing photo through the image CDN, or a muted tile with a house', async () => {
    svc.listContacts.mockResolvedValue(listOk([
      contact(),
      contact({ leadId: 'lead-2', listing: { title: 'Depa', photo: null, active: true } }),
    ]))
    const { container } = renderPage()
    await screen.findByRole('list', { name: 'Contactos' })
    const img = container.querySelector('img')!
    expect(img.getAttribute('src')).toContain('property-photos/p1/1-0.webp')
    expect(container.querySelectorAll('img')).toHaveLength(1)
    expect(within(rows()[1]!).getByTestId('no-photo')).toBeTruthy()
  })

  it('a legacy https photo is used as it is; a photo that fails to load falls back to the house tile', async () => {
    const legacy = 'https://firebasestorage.googleapis.com/v0/b/x/o/property-photos%2Fa.webp?alt=media&token=t'
    svc.listContacts.mockResolvedValue(listOk([contact({ listing: { title: 'Depa', photo: legacy, active: true } })]))
    const { container } = renderPage()
    await screen.findByRole('list', { name: 'Contactos' })
    const img = container.querySelector('img')!
    expect(img.getAttribute('src')).toBe(legacy)
    expect(within(rows()[0]!).queryByTestId('no-photo')).toBeNull()
    fireEvent.error(img)
    expect(container.querySelector('img')).toBeNull()
    const tile = within(rows()[0]!).getByTestId('no-photo')
    expect(tile.querySelector('svg')).toBeTruthy()
  })

  it('each part of how they came stays on one line ("Hace 3 min" never splits)', async () => {
    svc.listContacts.mockResolvedValue(listOk([contact({ lastAt: '2026-12-12T16:57:00Z' })]))
    renderPage()
    const when = await screen.findByText('Hace 3 min')
    expect(when.className).toContain('whitespace-nowrap')
    expect(screen.getByText('Desde Facebook ·').className).toContain('whitespace-nowrap')
  })

  it('works under StrictMode (effects run twice in dev): rows, then the booking window leaves its spinner', async () => {
    svc.listContacts.mockResolvedValue(listOk([contact()]))
    svc.offerVisitSlots.mockResolvedValue({ ok: true, slots })
    renderPage({ strict: true })
    await screen.findByRole('list', { name: 'Contactos' })
    fireEvent.click(within(rows()[0]!).getByRole('button', { name: /agendar visita/i }))
    const days = await within(dialog()).findByRole('group', { name: 'Día' })
    expect(within(days).getAllByRole('button').map((b) => b.textContent)).toEqual(['Hoy', 'Lunes 14', 'Miércoles 16'])
    expect(within(dialog()).queryByRole('status')).toBeNull()
  })

  it('a deleted listing reads "Publicación eliminada"', async () => {
    svc.listContacts.mockResolvedValue(listOk([contact({ listing: { title: null, photo: null, active: false }, canBook: false })]))
    renderPage()
    expect(await screen.findByText('Publicación eliminada')).toBeTruthy()
  })

  it('a booked row keeps VISITA AGENDADA and offers AGENDAR OTRA VISITA', async () => {
    svc.listContacts.mockResolvedValue(listOk([contact({ hasVisit: true, canBook: true })]))
    renderPage()
    await screen.findByRole('list', { name: 'Contactos' })
    const [a] = rows()
    expect(within(a!).getByText(/visita agendada/i)).toBeTruthy()
    expect(within(a!).getByRole('button', { name: /^agendar otra visita$/i })).toBeTruthy()
    expect(within(a!).queryByRole('button', { name: /^agendar visita$/i })).toBeNull()
  })

  it('on a computer every row button has the same width, so the column lines up', async () => {
    svc.listContacts.mockResolvedValue(listOk([
      contact({ hasVisit: true, canBook: true }),
      contact({ leadId: 'lead-2', canBook: true }),
    ]))
    renderPage()
    await screen.findByRole('list', { name: 'Contactos' })
    const [a, b] = rows()
    const otra = within(a!).getByRole('button', { name: /^agendar otra visita$/i })
    const una = within(b!).getByRole('button', { name: /^agendar visita$/i })
    // The shared Button moves width classes onto its outer wrapper.
    const widthOf = (el: HTMLElement) => el.closest('[class*="lg:w-["]')?.className.match(/lg:w-\[\d+px\]/)?.[0]
    expect(widthOf(otra)).toBeTruthy()
    expect(widthOf(otra)).toBe(widthOf(una))
  })

  it('a listing that exists but is not active: no button and "Publicación no activa"', async () => {
    svc.listContacts.mockResolvedValue(listOk([
      contact({ listing: { title: 'Casa en Castilla', photo: null, active: false }, canBook: false }),
      contact({ leadId: 'lead-2', listing: { title: null, photo: null, active: false }, canBook: false }),
    ]))
    renderPage()
    await screen.findByRole('list', { name: 'Contactos' })
    const [a, b] = rows()
    expect(within(a!).getByText('Publicación no activa')).toBeTruthy()
    expect(within(a!).queryByRole('button')).toBeNull()
    expect(within(b!).queryByText('Publicación no activa')).toBeNull()
  })

  it('a listing whose visits someone else agendas: no button and "Las visitas las agenda quien la atiende"', async () => {
    svc.listContacts.mockResolvedValue(listOk([
      contact({ canBook: false, agendaElsewhere: true }),
      contact({ leadId: 'lead-2' }),
    ]))
    renderPage()
    await screen.findByRole('list', { name: 'Contactos' })
    const [a, b] = rows()
    expect(within(a!).getByText('Las visitas las agenda quien la atiende')).toBeTruthy()
    expect(within(a!).queryByRole('button')).toBeNull()
    expect(within(b!).queryByText('Las visitas las agenda quien la atiende')).toBeNull()
    expect(within(b!).getByRole('button', { name: /agendar visita/i })).toBeTruthy()
  })

  it('every visit cancelled (server: hasVisit false again): no VISITA AGENDADA, AGENDAR VISITA again', async () => {
    svc.listContacts.mockResolvedValue(listOk([contact({ status: 'nuevo', hasVisit: false, canBook: true })]))
    renderPage()
    await screen.findByRole('list', { name: 'Contactos' })
    const [a] = rows()
    expect(within(a!).queryByText(/visita agendada/i)).toBeNull()
    expect(within(a!).getByRole('button', { name: 'Agendar visita' })).toBeTruthy()
  })

  it('a line never starts with "·": the separator stays with the part before it', async () => {
    svc.listContacts.mockResolvedValue(listOk([contact({ kinds: ['contact_gate', 'whatsapp_tap'] })]))
    renderPage()
    const when = await screen.findByText('Hace 3 h')
    const parts = [...when.parentElement!.querySelectorAll('span')].map((x) => x.textContent)
    expect(parts).toEqual(['Pidió tu contacto ·', 'Abrió WhatsApp ·', 'Desde Facebook ·', 'Hace 3 h'])
    for (const x of when.parentElement!.querySelectorAll('span')) expect(x.className).toContain('whitespace-nowrap')
  })

  it('photos load at once (no lazy loading a screenshot or a short list never triggers)', async () => {
    svc.listContacts.mockResolvedValue(listOk([contact()]))
    const { container } = renderPage()
    await screen.findByRole('list', { name: 'Contactos' })
    expect(container.querySelector('img')!.getAttribute('loading')).not.toBe('lazy')
  })

  it('the content column lines up with the page title (left, not centred)', async () => {
    svc.listContacts.mockResolvedValue(listOk([]))
    renderPage()
    const section = await screen.findByRole('region', { name: 'Contactos' })
    const column = section.parentElement!
    expect(column.className).not.toContain('mx-auto')
    expect(column.className).toContain('max-w-3xl')
  })

  it('AGENDAR VISITA only where the server says canBook; VISITA AGENDADA where one was booked', async () => {
    svc.listContacts.mockResolvedValue(listOk([
      contact({ canBook: true }),
      contact({ leadId: 'lead-2', canBook: false, hasVisit: true }),
    ]))
    renderPage()
    await screen.findByRole('list', { name: 'Contactos' })
    const [a, b] = rows()
    expect(within(a!).getByRole('button', { name: /agendar visita/i })).toBeTruthy()
    expect(within(a!).queryByText(/visita agendada/i)).toBeNull()
    expect(within(b!).queryByRole('button', { name: /agendar visita/i })).toBeNull()
    expect(within(b!).getByText(/visita agendada/i)).toBeTruthy()
  })

  it('empty: one line', async () => {
    svc.listContacts.mockResolvedValue(listOk([]))
    renderPage()
    expect(await screen.findByText('Aquí verás a quien pida tu contacto en tus publicaciones.')).toBeTruthy()
    expect(screen.queryByRole('list', { name: 'Contactos' })).toBeNull()
  })

  it('failed: the message and REINTENTAR, which loads again', async () => {
    svc.listContacts.mockResolvedValueOnce({ ok: false, code: 'error', message: 'No pudimos cargar tus contactos. Vuelve a intentarlo.' })
    svc.listContacts.mockResolvedValueOnce(listOk([contact()]))
    renderPage()
    expect(await screen.findByText('No pudimos cargar tus contactos. Vuelve a intentarlo.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /reintentar/i }))
    expect(await screen.findByText('Persona interesada')).toBeTruthy()
    expect(svc.listContacts).toHaveBeenCalledTimes(2)
  })

  it('not_available: no section and no error — back to Mi panel', async () => {
    svc.listContacts.mockResolvedValue({ ok: false, code: 'not_available', message: 'No disponible.' })
    renderPage()
    expect(await screen.findByText('PANEL')).toBeTruthy()
    expect(screen.queryByText('No disponible.')).toBeNull()
  })

  it('loads again when the window gets focus or the tab comes back — never on a timer', async () => {
    svc.listContacts.mockResolvedValue(listOk([contact()]))
    renderPage()
    await screen.findByText('Persona interesada')
    expect(svc.listContacts).toHaveBeenCalledTimes(1)
    await act(async () => { window.dispatchEvent(new Event('focus')) })
    await waitFor(() => expect(svc.listContacts).toHaveBeenCalledTimes(2))

    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' })
    await act(async () => { document.dispatchEvent(new Event('visibilitychange')) })
    expect(svc.listContacts).toHaveBeenCalledTimes(2)
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' })
    await act(async () => { document.dispatchEvent(new Event('visibilitychange')) })
    await waitFor(() => expect(svc.listContacts).toHaveBeenCalledTimes(3))
  })

  it('a refresh asked for while one is out is read once more when it comes back', async () => {
    svc.listContacts.mockResolvedValueOnce(listOk([contact()]))
    let release: (v: unknown) => void = () => {}
    svc.listContacts.mockReturnValueOnce(new Promise((r) => { release = r }))
    svc.listContacts.mockResolvedValue(listOk([contact({ hasVisit: true })]))
    renderPage()
    await screen.findByText('Persona interesada')
    await act(async () => { window.dispatchEvent(new Event('focus')) })
    await act(async () => { window.dispatchEvent(new Event('focus')) })
    expect(svc.listContacts).toHaveBeenCalledTimes(2)
    await act(async () => { release(listOk([contact()])) })
    await waitFor(() => expect(svc.listContacts).toHaveBeenCalledTimes(3))
    expect(await screen.findByText(/visita agendada/i)).toBeTruthy()
  })

  it('a failed refresh keeps the rows on screen', async () => {
    svc.listContacts.mockResolvedValueOnce(listOk([contact()]))
    svc.listContacts.mockResolvedValueOnce({ ok: false, code: 'error', message: 'No pudimos cargar tus contactos. Vuelve a intentarlo.' })
    renderPage()
    await screen.findByText('Persona interesada')
    await act(async () => { window.dispatchEvent(new Event('focus')) })
    await waitFor(() => expect(svc.listContacts).toHaveBeenCalledTimes(2))
    expect(screen.getByText('Persona interesada')).toBeTruthy()
    expect(screen.queryByText('No pudimos cargar tus contactos. Vuelve a intentarlo.')).toBeNull()
  })
})

describe('Agendar visita', () => {
  async function openFor(c: Contact = contact()) {
    svc.listContacts.mockResolvedValue(listOk([c]))
    renderPage()
    await screen.findByRole('list', { name: 'Contactos' })
    fireEvent.click(within(rows()[0]!).getByRole('button', { name: /agendar visita/i }))
  }

  it('asks the server for this row’s slots, titled with who and which listing', async () => {
    svc.offerVisitSlots.mockResolvedValue({ ok: true, slots })
    await openFor()
    expect(within(dialog()).getByRole('heading', { name: 'Agendar visita' })).toBeTruthy()
    expect(within(dialog()).getByText('Persona interesada · Casa en Castilla')).toBeTruthy()
    await waitFor(() => expect(svc.offerVisitSlots).toHaveBeenCalledTimes(1))
    expect(svc.offerVisitSlots.mock.calls[0]![0]).toMatchObject({ leadId: 'lead-1', listingId: 'list-1', accountKey: 'acct-1' })
  })

  it('day chips only for days with slots (Hoy, Lun 14, Mié 16); the first day is chosen', async () => {
    svc.offerVisitSlots.mockResolvedValue({ ok: true, slots })
    await openFor()
    const days = await within(dialog()).findByRole('group', { name: 'Día' })
    expect(within(days).getAllByRole('button').map((b) => b.textContent)).toEqual(['Hoy', 'Lunes 14', 'Miércoles 16'])
    expect(within(days).getByRole('button', { name: 'Hoy' }).getAttribute('aria-pressed')).toBe('true')
    const times = within(dialog()).getByRole('group', { name: 'Hora' })
    expect(within(times).getAllByRole('button').map((b) => b.textContent)).toEqual(['16:00'])
    fireEvent.click(within(days).getByRole('button', { name: 'Lunes 14' }))
    expect(within(times).getAllByRole('button').map((b) => b.textContent)).toEqual(['10:00', '11:30'])
  })

  it('the button says ELIGE UN HORARIO until a slot is chosen, then AGENDAR LUN 14, 10:00', async () => {
    svc.offerVisitSlots.mockResolvedValue({ ok: true, slots })
    await openFor()
    const days = await within(dialog()).findByRole('group', { name: 'Día' })
    const book = within(dialog()).getByRole('button', { name: 'ELIGE UN HORARIO' })
    expect(book.getAttribute('aria-disabled')).toBe('true')
    fireEvent.click(book)
    expect(svc.bookVisit).not.toHaveBeenCalled()
    fireEvent.click(within(days).getByRole('button', { name: 'Lunes 14' }))
    fireEvent.click(within(dialog()).getByRole('button', { name: '10:00' }))
    expect(within(dialog()).getByRole('button', { name: '10:00' }).getAttribute('aria-pressed')).toBe('true')
    expect(within(dialog()).getByRole('button', { name: 'AGENDAR LUNES 14, 10:00' }).getAttribute('aria-disabled')).toBeNull()
  })

  it('an anonymous row has an optional name field; a named row has none', async () => {
    svc.offerVisitSlots.mockResolvedValue({ ok: true, slots })
    await openFor()
    const field = await within(dialog()).findByLabelText('Nombre (opcional)')
    expect(field.getAttribute('placeholder')).toBe('Cómo se llama')
  })

  it('a named row: no name field', async () => {
    svc.offerVisitSlots.mockResolvedValue({ ok: true, slots })
    await openFor(contact({ name: 'Nombre Ficticio' }))
    await within(dialog()).findByRole('group', { name: 'Día' })
    expect(within(dialog()).queryByLabelText('Nombre (opcional)')).toBeNull()
    expect(within(dialog()).getByText('Nombre Ficticio · Casa en Castilla')).toBeTruthy()
  })

  it('books: sends the slot and the typed name, closes, says so in a toast and loads the list again', async () => {
    svc.offerVisitSlots.mockResolvedValue({ ok: true, slots })
    svc.bookVisit.mockResolvedValue({ ok: true })
    await openFor()
    await within(dialog()).findByRole('group', { name: 'Día' })
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Lunes 14' }))
    fireEvent.click(within(dialog()).getByRole('button', { name: '10:00' }))
    fireEvent.change(within(dialog()).getByLabelText('Nombre (opcional)'), { target: { value: 'Persona Ficticia' } })
    fireEvent.click(within(dialog()).getByRole('button', { name: 'AGENDAR LUNES 14, 10:00' }))
    await waitFor(() => expect(svc.bookVisit).toHaveBeenCalledTimes(1))
    const arg = svc.bookVisit.mock.calls[0]![0]
    expect(arg).toMatchObject({ slotToken: 't-lun-10', buyerName: 'Persona Ficticia' })
    expect(arg.row).toMatchObject({ leadId: 'lead-1' })
    expect(typeof arg.idempotencyKey).toBe('string')
    expect(await screen.findByText('Visita agendada: lun 14 dic, 10:00')).toBeTruthy()
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await waitFor(() => expect(svc.listContacts).toHaveBeenCalledTimes(2))
  })

  it('the slots refused: the server’s message and nothing else to do', async () => {
    svc.offerVisitSlots.mockResolvedValue({ ok: false, code: 'invalid', message: 'Primero configura tu horario de visitas.' })
    await openFor()
    expect(await within(dialog()).findByText('Primero configura tu horario de visitas.')).toBeTruthy()
    expect(within(dialog()).queryByRole('group', { name: 'Día' })).toBeNull()
    expect(within(dialog()).queryByRole('button', { name: /elige un horario/i })).toBeNull()
  })

  it('no free slots: one line', async () => {
    svc.offerVisitSlots.mockResolvedValue({ ok: true, slots: [] })
    await openFor()
    expect(await within(dialog()).findByText('No hay horarios libres en los próximos 14 días.')).toBeTruthy()
    expect(within(dialog()).queryByRole('button', { name: /elige un horario/i })).toBeNull()
  })

  it('a booking refusal is shown above the button, as it is; the window stays', async () => {
    svc.offerVisitSlots.mockResolvedValue({ ok: true, slots })
    svc.bookVisit.mockResolvedValue({ ok: false, code: 'invalid', message: 'Escribe solo el nombre de la persona (sin teléfono ni correo).' })
    await openFor()
    await within(dialog()).findByRole('group', { name: 'Día' })
    fireEvent.click(within(dialog()).getByRole('button', { name: '16:00' }))
    fireEvent.click(within(dialog()).getByRole('button', { name: 'AGENDAR HOY, 16:00' }))
    expect(await within(dialog()).findByText('Escribe solo el nombre de la persona (sin teléfono ni correo).')).toBeTruthy()
    expect(svc.offerVisitSlots).toHaveBeenCalledTimes(1)
    expect(svc.listContacts).toHaveBeenCalledTimes(1)
  })

  it('a slot refusal offers the slots again', async () => {
    svc.offerVisitSlots.mockResolvedValueOnce({ ok: true, slots })
    svc.offerVisitSlots.mockResolvedValueOnce({ ok: true, slots: slots.slice(1) })
    svc.bookVisit.mockResolvedValue({ ok: false, code: 'invalid', message: 'Ese horario ya no está disponible. Elige otro.' })
    await openFor()
    await within(dialog()).findByRole('group', { name: 'Día' })
    fireEvent.click(within(dialog()).getByRole('button', { name: '16:00' }))
    fireEvent.click(within(dialog()).getByRole('button', { name: 'AGENDAR HOY, 16:00' }))
    await waitFor(() => expect(svc.offerVisitSlots).toHaveBeenCalledTimes(2))
    expect(await within(dialog()).findByText('Ese horario ya no está disponible. Elige otro.')).toBeTruthy()
    const days = await within(dialog()).findByRole('group', { name: 'Día' })
    expect(within(days).getAllByRole('button').map((b) => b.textContent)).toEqual(['Lunes 14', 'Miércoles 16'])
    expect(within(dialog()).getByRole('button', { name: 'ELIGE UN HORARIO' })).toBeTruthy()
  })

  it('a lost request is retried with the same key; after a server answer the key is new', async () => {
    svc.offerVisitSlots.mockResolvedValue({ ok: true, slots })
    svc.bookVisit
      .mockResolvedValueOnce({ ok: false, code: 'error', message: 'No pudimos agendar la visita. Vuelve a intentarlo.' })
      .mockResolvedValueOnce({ ok: false, code: 'invalid', message: 'Escribe solo el nombre de la persona (sin teléfono ni correo).' })
      .mockResolvedValueOnce({ ok: true })
    await openFor()
    await within(dialog()).findByRole('group', { name: 'Día' })
    fireEvent.click(within(dialog()).getByRole('button', { name: '16:00' }))
    const press = async (n: number) => {
      fireEvent.click(within(dialog()).getByRole('button', { name: 'AGENDAR HOY, 16:00' }))
      await waitFor(() => expect(svc.bookVisit).toHaveBeenCalledTimes(n))
    }
    await press(1)
    expect(await within(dialog()).findByText('No pudimos agendar la visita. Vuelve a intentarlo.')).toBeTruthy()
    await press(2)
    await within(dialog()).findByText('Escribe solo el nombre de la persona (sin teléfono ni correo).')
    await press(3)
    const keys = svc.bookVisit.mock.calls.map((c) => c[0].idempotencyKey)
    expect(keys[1]).toBe(keys[0])
    expect(keys[2]).not.toBe(keys[1])
  })
})
