// @vitest-environment jsdom
// ASI-02 — Visitas on oqupa.com: the week with visit chips (booked by la
// asistente vs by hand, board b-ai-chip), the visit drawer (w-ai-visit), a
// move through the shared slot sheet with the notice left ready and ENVIAR
// POR WHATSAPP (w-ai-visit-move), "Moviendo · esperando a…" (w-ai-visit-
// moving), a cancel with the notice pending (w-ai-visit-cancel). Contactos
// stays below. The server's `visits` switch off = the LEAD-07 page.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import type { Agenda, AgendaVisit } from '../visitasService'

const state = vi.hoisted(() => ({ desktop: true }))
const svc = vi.hoisted(() => ({
  listContacts: vi.fn(), offerVisitSlots: vi.fn(), bookVisit: vi.fn(),
  getAgenda: vi.fn(), offerMoveSlots: vi.fn(), moveVisit: vi.fn(), cancelVisit: vi.fn(),
  noticeMessage: vi.fn(), reminderMessage: vi.fn(), confirmHandover: vi.fn(),
}))
vi.mock('@/lib/capabilitySwitches', () => ({ useCapabilitySwitchState: (name: string) => name === 'leads', useCapabilitySwitch: () => false }))
vi.mock('@/app/components/shell/pageMetaContext', () => ({ useSetPageMeta: () => {} }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: (sel: (s: unknown) => unknown) => sel({ firebaseUser: { uid: 'me' } }) }))
vi.mock('@/hooks/useMediaQuery', () => ({ useIsDesktop: () => state.desktop, useMediaQuery: () => state.desktop }))
vi.mock('@/app/features/contactos/contactosService', () => ({
  listContacts: (...a: unknown[]) => svc.listContacts(...a),
  offerVisitSlots: (...a: unknown[]) => svc.offerVisitSlots(...a),
  bookVisit: (...a: unknown[]) => svc.bookVisit(...a),
}))
vi.mock('../visitasService', async (orig) => ({
  ...(await orig<typeof import('../visitasService')>()),
  getAgenda: (...a: unknown[]) => svc.getAgenda(...a),
  offerMoveSlots: (...a: unknown[]) => svc.offerMoveSlots(...a),
  moveVisit: (...a: unknown[]) => svc.moveVisit(...a),
  cancelVisit: (...a: unknown[]) => svc.cancelVisit(...a),
  noticeMessage: (...a: unknown[]) => svc.noticeMessage(...a),
  reminderMessage: (...a: unknown[]) => svc.reminderMessage(...a),
  confirmHandover: (...a: unknown[]) => svc.confirmHandover(...a),
}))

import VisitasPage from '@/app/features/contactos/pages/VisitasPage'

HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) { this.setAttribute('open', '') }
HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) { this.removeAttribute('open') }

// 12:00 Lima, Saturday 12 December 2026: this week is Monday 7 – Sunday 13.
const NOW = new Date('2026-12-12T17:00:00Z')

const listing = {
  title: 'Casa en Castilla', photo: null, active: true, district: 'Castilla', operationType: 'venta',
  price: 333330, currency: 'PEN', propertyType: 'casa', bedrooms: 3, areaM2: 120,
}
const visit = (over: Partial<AgendaVisit> = {}): AgendaVisit => ({
  visitId: 'v-mine', version: 1, accountKey: 'me', listingId: 'l1', leadId: 'lead-1',
  start: '2026-12-13T15:00:00.000Z', end: '2026-12-13T15:30:00.000Z', local: '2026-12-13 10:00',
  buyerName: 'Daniel Prueba', bookedVia: 'asesor', bookedAt: '2026-12-12T07:20:00.000Z',
  reminderAt: '2026-12-13T13:00:00.000Z', reminderSentAt: null, handover: null, listing,
  ...over,
})
const hers = visit({
  visitId: 'v-hers', start: '2026-12-12T21:00:00.000Z', end: '2026-12-12T21:30:00.000Z', local: '2026-12-12 16:00',
  buyerName: 'Rosa Prueba', bookedVia: 'asistente',
})
const hours = {
  weekly: { mon: [{ from: '16:00', to: '19:00' }], tue: [], wed: [], thu: [], fri: [], sat: [{ from: '09:00', to: '18:00' }], sun: [{ from: '09:00', to: '13:00' }] },
  slotMinutes: 30, bufferMinutes: 0, version: 2,
}
const agenda = (over: Partial<Agenda> = {}) => ({ ok: true, agenda: { hours, visits: [visit(), hers], remindersOn: true, truncated: false, ...over } })

const renderPage = () => render(
  <MemoryRouter initialEntries={['/app/visitas']}>
    <Routes>
      <Route path="/app/visitas" element={<VisitasPage />} />
      <Route path="/app/visitas/horario" element={<div>HORARIO</div>} />
    </Routes>
  </MemoryRouter>,
)

const chip = (name: RegExp) => screen.getByRole('button', { name })
const drawer = () => screen.getByRole('dialog', { name: 'Visita' })
const winOpen = () => {
  const win = { location: { href: '' }, close: vi.fn(), opener: {} as unknown }
  const open = vi.spyOn(window, 'open').mockReturnValue(win as unknown as Window)
  return { win, open }
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
  state.desktop = true
  localStorage.clear()
  for (const f of Object.values(svc)) f.mockReset()
  svc.listContacts.mockResolvedValue({ ok: true, contacts: [], visitsOn: true })
  svc.getAgenda.mockResolvedValue(agenda())
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('the week', () => {
  it('reads this week from Monday, as himself, and shows Contactos below', async () => {
    renderPage()
    expect(await screen.findByText('Esta semana · 2 visitas, 1 la agendó tu asistente')).toBeTruthy()
    expect(svc.getAgenda).toHaveBeenCalledWith('me', '2026-12-07')
    expect(screen.getByText('7 – 13 dic')).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Contactos' })).toBeTruthy()
  })

  it('a computer sees seven columns; each visit a chip with time, buyer and place', async () => {
    renderPage()
    await screen.findByText(/Esta semana/)
    for (const d of ['Lun 7', 'Mar 8', 'Mié 9', 'Jue 10', 'Vie 11', 'Sáb 12 · hoy', 'Dom 13']) expect(screen.getByText(d)).toBeTruthy()
    const mine = chip(/^10:00, Daniel Prueba/)
    const asis = chip(/^16:00, Rosa Prueba/)
    expect(mine.getAttribute('data-kind')).toBe('mine')
    expect(asis.getAttribute('data-kind')).toBe('asistente')
    expect(within(mine).getByText('Daniel Prueba')).toBeTruthy()
    expect(within(mine).getByText('Casa en Castilla')).toBeTruthy()
  })

  it('the legend names la asistente only when she booked a visit that week', async () => {
    renderPage()
    await screen.findByText(/Esta semana/)
    const legend = screen.getByRole('list', { name: 'Leyenda' })
    expect(within(legend).getByText('La agendó tu asistente')).toBeTruthy()
    expect(within(legend).getByText('La agendaste tú')).toBeTruthy()
    expect(within(legend).getByText('Tus horas de visita')).toBeTruthy()
  })

  it('a phone sees the week strip and one day — today first', async () => {
    state.desktop = false
    renderPage()
    await screen.findByText(/Esta semana/)
    const strip = screen.getByRole('group', { name: 'Días de la semana' })
    expect(within(strip).getByRole('button', { name: /Sáb 12/ }).getAttribute('aria-pressed')).toBe('true')
    expect(chip(/^16:00, Rosa Prueba/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: /^10:00, Daniel Prueba/ })).toBeNull()
    fireEvent.click(within(strip).getByRole('button', { name: /Dom 13/ }))
    expect(chip(/^10:00, Daniel Prueba/)).toBeTruthy()
  })

  it('next week, and back; never before this week', async () => {
    renderPage()
    await screen.findByText(/Esta semana/)
    expect((screen.getByRole('button', { name: 'Semana anterior' }) as HTMLButtonElement).disabled).toBe(true)
    svc.getAgenda.mockResolvedValueOnce(agenda({ visits: [] }))
    fireEvent.click(screen.getByRole('button', { name: 'Semana siguiente' }))
    expect(await screen.findByText('Semana del 14 dic · Sin visitas')).toBeTruthy()
    expect(svc.getAgenda).toHaveBeenLastCalledWith('me', '2026-12-14')
    fireEvent.click(screen.getByRole('button', { name: 'Semana anterior' }))
    await screen.findByText(/Esta semana/)
    expect(svc.getAgenda).toHaveBeenLastCalledWith('me', '2026-12-07')
  })

  it('with no hours yet: the line and CONFIGURAR HORARIO; the gear always opens Horario de visitas', async () => {
    svc.getAgenda.mockResolvedValue(agenda({ hours: null, visits: [] }))
    renderPage()
    expect(await screen.findByText('Aún no tienes horario de visitas.')).toBeTruthy()
    fireEvent.click(screen.getByRole('link', { name: 'Configurar horario' }))
    expect(screen.getByText('HORARIO')).toBeTruthy()
  })

  it('switch off (not_available): no agenda, Contactos alone — the LEAD-07 page', async () => {
    svc.getAgenda.mockResolvedValue({ ok: false, code: 'not_available', message: 'x' })
    renderPage()
    expect(await screen.findByRole('heading', { name: 'Contactos' })).toBeTruthy()
    await waitFor(() => expect(svc.getAgenda).toHaveBeenCalled())
    expect(screen.queryByText(/Esta semana/)).toBeNull()
    expect(screen.queryByRole('link', { name: 'Horario de visitas' })).toBeNull()
  })

  it('a failure says so, with Reintentar', async () => {
    svc.getAgenda.mockResolvedValueOnce({ ok: false, code: 'error', message: 'No pudimos cargar tu agenda. Vuelve a intentarlo.' })
    renderPage()
    expect(await screen.findByText('No pudimos cargar tu agenda. Vuelve a intentarlo.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByText(/Esta semana/)).toBeTruthy()
  })
})

describe('one visit — the drawer', () => {
  it('the day and time, 30 minutos and the district, the listing, the buyer and who booked, the reminder', async () => {
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: /^10:00, Daniel Prueba/ }))
    const d = drawer()
    expect(within(d).getByText('Domingo 13 dic · 10:00')).toBeTruthy()
    expect(within(d).getByText('30 minutos · Castilla')).toBeTruthy()
    expect(within(d).getByText('S/. 333,330')).toBeTruthy()
    expect(within(d).getByText('Casa · 3 hab. · 120 m²')).toBeTruthy()
    expect(within(d).getByText('Daniel Prueba')).toBeTruthy()
    expect(within(d).getByText('La agendaste tú · Hoy, 2:20')).toBeTruthy()
    expect(within(d).getByText('Mañana, 8:00')).toBeTruthy()
    expect(within(d).getByRole('button', { name: 'Cancelar' })).toBeTruthy()
    expect(within(d).getByRole('button', { name: 'Cambiar hora' })).toBeTruthy()
    expect(chip(/^10:00, Daniel Prueba/).getAttribute('aria-current')).toBe('true')
  })

  it('la asistente’s visit says so; no phone and no WhatsApp on the buyer before AS-01', async () => {
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: /^16:00, Rosa Prueba/ }))
    expect(within(drawer()).getAllByText(/La agendó tu asistente|Agendó tu asistente/).length).toBeGreaterThan(0)
    expect(within(drawer()).queryByText(/\+51/)).toBeNull()
  })

  it('a visit that has started cannot be changed', async () => {
    svc.getAgenda.mockResolvedValue(agenda({ visits: [visit({ start: '2026-12-12T16:30:00.000Z', end: '2026-12-12T17:00:00.000Z', local: '2026-12-12 11:30' })] }))
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: /^11:30, Daniel Prueba/ }))
    expect(within(drawer()).queryByRole('button', { name: 'Cambiar hora' })).toBeNull()
    expect(within(drawer()).queryByRole('button', { name: 'Cancelar' })).toBeNull()
  })

  it('Enviar on the reminder opens his WhatsApp with the server’s text', async () => {
    const { win } = winOpen()
    svc.reminderMessage.mockResolvedValue({ ok: true, text: 'Hola, Daniel. Le recuerdo', phone: null })
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: /^10:00, Daniel Prueba/ }))
    fireEvent.click(within(drawer()).getByRole('button', { name: 'Enviar' }))
    await waitFor(() => expect(win.location.href).toBe('https://wa.me/?text=Hola%2C%20Daniel.%20Le%20recuerdo'))
    expect(svc.reminderMessage).toHaveBeenCalledWith(expect.objectContaining({ visitId: 'v-mine' }))
  })
})

const moved = visit({ version: 2, start: '2026-12-14T21:00:00.000Z', end: '2026-12-14T21:30:00.000Z', local: '2026-12-14 16:00', reminderAt: null })

async function moveIt() {
  svc.offerMoveSlots.mockResolvedValue({ ok: true, slots: [{ token: 't-dom-11', local: '2026-12-13 11:00' }, { token: 't-lun-16', local: '2026-12-14 16:00' }] })
  svc.moveVisit.mockResolvedValue({ ok: true, version: 2 })
  svc.noticeMessage.mockResolvedValue({ ok: true, text: 'Hola, Daniel. Le aviso que su visita pasó al lunes 14 a las 16:00. ¿Le queda bien?', phone: null })
  renderPage()
  fireEvent.click(await screen.findByRole('button', { name: /^10:00, Daniel Prueba/ }))
  fireEvent.click(within(drawer()).getByRole('button', { name: 'Cambiar hora' }))
  const sheet = await screen.findByRole('dialog', { name: 'Cambiar la visita de Daniel' })
  return sheet
}

describe('moving a visit', () => {
  it('the shared slot sheet: its title, the visit’s own time crossed out, the WhatsApp note, MOVER naming the choice', async () => {
    const sheet = await moveIt()
    await within(sheet).findByRole('group', { name: 'Hora' })
    expect(svc.offerMoveSlots).toHaveBeenCalledWith(expect.objectContaining({ visitId: 'v-mine' }))
    expect(within(sheet).getByLabelText('10:00, ocupado')).toBeTruthy()
    expect(within(sheet).getByText('Te dejo el aviso listo para que se lo envíes por WhatsApp.')).toBeTruthy()
    expect(within(sheet).getByRole('button', { name: 'ELIGE UN HORARIO' })).toBeTruthy()
    fireEvent.click(within(sheet).getByRole('button', { name: '11:00' }))
    expect(within(sheet).getByRole('button', { name: 'MOVER A MAÑANA, 11:00' })).toBeTruthy()
  })

  it('times taken in the next two weeks are crossed out too, not only this week’s (one read of 14 days)', async () => {
    const other = visit({ visitId: 'v-other', start: '2026-12-14T21:30:00.000Z', end: '2026-12-14T22:00:00.000Z', local: '2026-12-14 16:30', buyerName: 'Raúl Prueba' })
    svc.getAgenda.mockImplementation(async (_uid: string, _from: string, days?: number) => (days === 14 ? agenda({ visits: [visit(), hers, other] }) : agenda()))
    const sheet = await moveIt()
    await waitFor(() => expect(svc.getAgenda).toHaveBeenCalledWith('me', '2026-12-12', 14))
    fireEvent.click(await within(sheet).findByRole('button', { name: 'Lunes 14' }))
    expect(await within(sheet).findByLabelText('16:30, ocupado')).toBeTruthy()
  })

  it('moves at once, follows the visit to its new week, and leaves the notice ready with ENVIAR POR WHATSAPP', async () => {
    const sheet = await moveIt()
    fireEvent.click(await within(sheet).findByRole('button', { name: 'Lunes 14' }))
    fireEvent.click(within(sheet).getByRole('button', { name: '16:00' }))
    svc.getAgenda.mockResolvedValue(agenda({ visits: [moved] }))
    fireEvent.click(within(sheet).getByRole('button', { name: 'MOVER AL LUNES 14, 16:00' }))
    await waitFor(() => expect(svc.moveVisit).toHaveBeenCalledWith(expect.objectContaining({ slotToken: 't-lun-16', visit: expect.objectContaining({ visitId: 'v-mine', version: 1 }) })))
    expect(await screen.findByText('Visita movida al lunes 14, 16:00')).toBeTruthy()
    await waitFor(() => expect(svc.getAgenda).toHaveBeenLastCalledWith('me', '2026-12-14'))
    const d = drawer()
    expect(await within(d).findByText('Lunes 14 dic · 16:00')).toBeTruthy()
    expect(within(d).getByText('Te dejo el aviso listo para Daniel')).toBeTruthy()
    // While the notice waits it is the one filled button: CAMBIAR HORA goes outline, the reminder steps aside.
    expect(within(d).getByRole('button', { name: 'Cambiar hora' }).getAttribute('data-variant')).toBe('outline')
    expect(within(d).queryByRole('region', { name: 'Recordatorios' })).toBeNull()
    expect(await within(d).findByText(/Le aviso que su visita pasó al lunes 14/)).toBeTruthy()
    expect(svc.noticeMessage).toHaveBeenCalledWith(expect.objectContaining({ version: 2 }), 'moved')
    expect(within(d).getByRole('button', { name: 'Enviar por WhatsApp' })).toBeTruthy()
  })

  it('ENVIAR POR WHATSAPP opens his WhatsApp; then "Moviendo · esperando a Daniel" until he says the buyer answered', async () => {
    const { win, open } = winOpen()
    const sheet = await moveIt()
    fireEvent.click(await within(sheet).findByRole('button', { name: 'Lunes 14' }))
    fireEvent.click(within(sheet).getByRole('button', { name: '16:00' }))
    svc.getAgenda.mockResolvedValue(agenda({ visits: [moved] }))
    fireEvent.click(within(sheet).getByRole('button', { name: 'MOVER AL LUNES 14, 16:00' }))
    const send = await within(drawer()).findByRole('button', { name: 'Enviar por WhatsApp' })
    await within(drawer()).findByText(/Le aviso que su visita pasó/)
    fireEvent.click(send)
    expect(open).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(win.location.href).toMatch(/^https:\/\/wa\.me\/\?text=Hola%2C%20Daniel/))
    expect(await within(drawer()).findByText('Moviendo · esperando a Daniel')).toBeTruthy()
    expect(within(drawer()).getByText('La moviste al lunes 14 a las 16:00. Cuando Daniel te conteste, toca Ya respondió.')).toBeTruthy()
    const c = chip(/^16:00, Daniel Prueba/)
    expect(c.getAttribute('data-kind')).toBe('moving')
    // The chip keeps the buyer's name; amber and dashed say it waits (its name says so too).
    expect(within(c).getByText('Daniel Prueba')).toBeTruthy()
    expect(c.getAttribute('aria-label')).toMatch(/esperando a Daniel/)
    // Still there after a reload of the page (this browser remembers).
    fireEvent.click(within(drawer()).getByRole('button', { name: 'Ya respondió' }))
    expect(within(drawer()).queryByText('Moviendo · esperando a Daniel')).toBeNull()
    expect(chip(/^16:00, Daniel Prueba/).getAttribute('data-kind')).toBe('mine')
  })

  it('the drawer shows the new time at once, even when the read after the move fails', async () => {
    const sheet = await moveIt()
    fireEvent.click(await within(sheet).findByRole('button', { name: '11:00' }))
    svc.getAgenda.mockResolvedValue({ ok: false, code: 'rate_limited', message: 'Demasiados pedidos seguidos.' })
    fireEvent.click(within(sheet).getByRole('button', { name: 'MOVER A MAÑANA, 11:00' }))
    expect(await within(drawer()).findByText('Domingo 13 dic · 11:00')).toBeTruthy()
    expect(chip(/^11:00, Daniel Prueba/)).toBeTruthy()
    expect(svc.noticeMessage).toHaveBeenCalledWith(expect.objectContaining({ version: 2 }), 'moved')
  })

  it('times that could not be read: the sheet says so and offers REINTENTAR', async () => {
    svc.offerMoveSlots.mockResolvedValueOnce({ ok: false, code: 'rate_limited', message: 'Demasiados pedidos seguidos. Intenta en un momento.' })
    const sheet = await moveIt()
    expect(await within(sheet).findByText('Demasiados pedidos seguidos. Intenta en un momento.')).toBeTruthy()
    fireEvent.click(within(sheet).getByRole('button', { name: 'Reintentar' }))
    expect(await within(sheet).findByRole('button', { name: '11:00' })).toBeTruthy()
  })

  it('a refusal stays in the sheet, in the server’s words', async () => {
    const sheet = await moveIt()
    svc.moveVisit.mockResolvedValue({ ok: false, code: 'invalid', message: 'Ese horario ya no está dentro del horario de visitas. Elige otro.' })
    fireEvent.click(await within(sheet).findByRole('button', { name: '11:00' }))
    fireEvent.click(within(sheet).getByRole('button', { name: 'MOVER A MAÑANA, 11:00' }))
    expect(await within(sheet).findByText('Ese horario ya no está dentro del horario de visitas. Elige otro.')).toBeTruthy()
    expect(svc.offerMoveSlots).toHaveBeenCalledTimes(2)
  })
})

describe('cancelling a visit', () => {
  async function openCancel() {
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: /^10:00, Daniel Prueba/ }))
    fireEvent.click(within(drawer()).getByRole('button', { name: 'Cancelar' }))
    return screen.findByRole('dialog', { name: '¿Cancelar la visita de Daniel?' })
  }

  it('the sheet: the visit’s line, Avisarle on, CANCELAR VISITA and VOLVER', async () => {
    const sheet = await openCancel()
    expect(within(sheet).getByText('Mañana, 10:00 · Casa en Castilla')).toBeTruthy()
    expect(within(sheet).getByRole('switch', { name: 'Avisarle a Daniel' }).getAttribute('aria-checked')).toBe('true')
    expect(within(sheet).getByText('Te dejo el aviso listo para que se lo envíes por WhatsApp.')).toBeTruthy()
    fireEvent.click(within(sheet).getByRole('button', { name: 'Volver' }))
    expect(svc.cancelVisit).not.toHaveBeenCalled()
  })

  it('cancels; the visit stays struck through on its week with the notice pending and ENVIAR POR WHATSAPP', async () => {
    const sheet = await openCancel()
    svc.cancelVisit.mockResolvedValue({ ok: true, version: 2 })
    svc.noticeMessage.mockResolvedValue({ ok: true, text: 'Hola, Daniel. Su visita quedó cancelada.', phone: null })
    svc.getAgenda.mockResolvedValue(agenda({ visits: [hers] }))
    fireEvent.click(within(sheet).getByRole('button', { name: 'Cancelar visita' }))
    await waitFor(() => expect(svc.cancelVisit).toHaveBeenCalledWith(expect.objectContaining({ visit: expect.objectContaining({ visitId: 'v-mine', version: 1 }) })))
    expect(await screen.findByText('Visita cancelada · Falta enviarle el aviso a Daniel.')).toBeTruthy()
    const d = drawer()
    expect(within(d).getByText('Cancelada')).toBeTruthy()
    expect(within(d).queryByRole('button', { name: 'Cambiar hora' })).toBeNull()
    expect(await within(d).findByText('Hola, Daniel. Su visita quedó cancelada.')).toBeTruthy()
    expect(svc.noticeMessage).toHaveBeenCalledWith(expect.objectContaining({ visitId: 'v-mine' }), 'cancelled')
    expect(within(d).getByRole('button', { name: 'Enviar por WhatsApp' })).toBeTruthy()
    await waitFor(() => expect(chip(/^10:00, Daniel Prueba/).getAttribute('data-kind')).toBe('cancelled'))
  })

  it('with Avisarle off: just "Visita cancelada", no notice', async () => {
    const sheet = await openCancel()
    svc.cancelVisit.mockResolvedValue({ ok: true, version: 2 })
    fireEvent.click(within(sheet).getByRole('switch', { name: 'Avisarle a Daniel' }))
    fireEvent.click(within(sheet).getByRole('button', { name: 'Cancelar visita' }))
    expect(await screen.findByText('Visita cancelada')).toBeTruthy()
    expect(within(drawer()).queryByRole('button', { name: 'Enviar por WhatsApp' })).toBeNull()
    expect(svc.noticeMessage).not.toHaveBeenCalled()
  })

  it('inside the last hour it asks who wanted it, and sends that', async () => {
    const sheet = await openCancel()
    svc.cancelVisit
      .mockResolvedValueOnce({ ok: false, code: 'invalid', message: 'Falta menos de una hora: indica si la cancelación la pidió el comprador.' })
      .mockResolvedValueOnce({ ok: true, version: 2 })
    svc.noticeMessage.mockResolvedValue({ ok: true, text: 'Hola.', phone: null })
    fireEvent.click(within(sheet).getByRole('button', { name: 'Cancelar visita' }))
    const ask = await screen.findByRole('dialog', { name: '¿Lo pidió Daniel?' })
    fireEvent.click(within(ask).getByRole('button', { name: 'Sí, lo pidió' }))
    await waitFor(() => expect(svc.cancelVisit).toHaveBeenLastCalledWith(expect.objectContaining({ requestedBy: 'buyer' })))
  })
})

describe('a visit handed over to him (LEAD-06)', () => {
  const inherited = visit({
    visitId: 'v-inh', version: 3, handover: { state: 'unconfirmed', confirmBy: '2026-12-13T17:00:00.000Z', overdue: false, fromName: 'Jorge Paz' },
  })
  it('the chip says sin confirmar, and the legend names it', async () => {
    svc.getAgenda.mockResolvedValue(agenda({ visits: [inherited] }))
    renderPage()
    expect(await screen.findByRole('button', { name: /^10:00, Daniel Prueba.*, sin confirmar$/ })).toBeTruthy()
    expect(within(screen.getByRole('list', { name: 'Leyenda' })).getByText('Sin confirmar')).toBeTruthy()
  })
  it('a visit that already started is not offered for confirming: no sin confirmar chip', async () => {
    svc.getAgenda.mockResolvedValue(agenda({ visits: [{ ...inherited, start: '2026-12-12T16:30:00.000Z', end: '2026-12-12T17:00:00.000Z', local: '2026-12-12 11:30' }] }))
    renderPage()
    expect(await screen.findByRole('button', { name: /^11:30, Daniel Prueba/ })).toBeTruthy()
    expect(screen.queryByRole('button', { name: /sin confirmar$/ })).toBeNull()
  })
  it('the drawer says who had it and until when; CONFIRMAR VISITA confirms at the version read', async () => {
    svc.getAgenda.mockResolvedValueOnce(agenda({ visits: [inherited] }))
      .mockResolvedValue(agenda({ visits: [{ ...inherited, version: 4, handover: { state: 'confirmed' } }] }))
    svc.confirmHandover.mockResolvedValue({ ok: true, version: 4 })
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: /sin confirmar$/ }))
    const d = drawer()
    expect(within(d).getByText('Te pasaron esta visita de Jorge Paz. Tienes hasta mañana, 12:00 para confirmarla.')).toBeTruthy()
    fireEvent.click(within(d).getByRole('button', { name: 'Confirmar visita' }))
    await waitFor(() => expect(svc.confirmHandover).toHaveBeenCalledTimes(1))
    expect(svc.confirmHandover.mock.calls[0]![0]).toMatchObject({ visit: { visitId: 'v-inh', version: 3 } })
    await waitFor(() => expect(within(drawer()).queryByRole('button', { name: 'Confirmar visita' })).toBeNull())
  })
})

