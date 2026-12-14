// @vitest-environment jsdom
// ASI-02 — Horario de visitas on oqupa.com (/app/visitas/horario; boards
// w-ai-setup3, w-ai-setup3-pick): a row per day with its switch, its ranges
// as pills, "+ Agregar", and the picker (Desde / Hasta, "Quitar este
// horario", LISTO). Copiar de lunes a viernes with Deshacer, GUARDAR with the
// version read, a stale save reloaded, "¿Salir sin guardar?".
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

const svc = vi.hoisted(() => ({ getAgenda: vi.fn(), saveHours: vi.fn() }))
vi.mock('@/lib/capabilitySwitches', () => ({ useCapabilitySwitchState: (name: string) => name === 'leads' }))
vi.mock('@/app/components/shell/pageMetaContext', () => ({ useSetPageMeta: () => {} }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: (sel: (s: unknown) => unknown) => sel({ firebaseUser: { uid: 'me' } }) }))
vi.mock('@/hooks/useMediaQuery', () => ({ useIsDesktop: () => true }))
vi.mock('../visitasService', async (orig) => ({
  ...(await orig<typeof import('../visitasService')>()),
  getAgenda: (...a: unknown[]) => svc.getAgenda(...a),
  saveHours: (...a: unknown[]) => svc.saveHours(...a),
}))

import VisitHoursPage from '../pages/VisitHoursPage'

HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) { this.setAttribute('open', '') }
HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) { this.removeAttribute('open') }

const NOW = new Date('2026-12-12T17:00:00Z')
const hours = {
  weekly: { mon: [{ from: '16:00', to: '19:00' }], tue: [], wed: [], thu: [], fri: [], sat: [{ from: '09:00', to: '13:00' }], sun: [] },
  slotMinutes: 30, bufferMinutes: 0, version: 2,
}
const agendaWith = (h: unknown) => ({ ok: true, agenda: { hours: h, visits: [], remindersOn: false, truncated: false } })

const renderPage = () => render(
  <MemoryRouter initialEntries={['/app/visitas/horario']}>
    <Routes>
      <Route path="/app/visitas/horario" element={<VisitHoursPage />} />
      <Route path="/app/visitas" element={<div>VISITAS</div>} />
    </Routes>
  </MemoryRouter>,
)
const row = (day: string) => screen.getByRole('group', { name: day })

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
  svc.getAgenda.mockReset().mockResolvedValue(agendaWith(hours))
  svc.saveHours.mockReset()
})
afterEach(() => { vi.useRealTimers() })

describe('Horario de visitas', () => {
  it('reads his hours (one day of the agenda) and shows a row per day', async () => {
    renderPage()
    expect(await screen.findByRole('heading', { name: '¿Cuándo puedes mostrar casas?' })).toBeTruthy()
    expect(svc.getAgenda).toHaveBeenCalledWith('me', '2026-12-12', 1)
    expect(within(row('Lunes')).getByRole('button', { name: '16:00–19:00' })).toBeTruthy()
    expect(within(row('Sábado')).getByRole('button', { name: '9:00–13:00' })).toBeTruthy()
    expect(within(row('Domingo')).getByText('Sin visitas')).toBeTruthy()
    expect(within(row('Lunes')).getByRole('switch', { name: 'Lunes' }).getAttribute('aria-checked')).toBe('true')
    expect(within(row('Domingo')).getByRole('switch', { name: 'Domingo' }).getAttribute('aria-checked')).toBe('false')
    expect(screen.getByRole('button', { name: 'Guardar' }).getAttribute('aria-disabled')).toBe('true')
  })

  it('ASI-11: on its own page the editor keeps its back link and GUARDAR, none of the set-up\'s buttons', async () => {
    renderPage()
    await screen.findByRole('heading', { name: '¿Cuándo puedes mostrar casas?' })
    expect(screen.getByRole('button', { name: 'Guardar' })).toBeTruthy()
    expect(screen.getByRole('button', { name: /Visitas/ })).toBeTruthy()
    expect(screen.getByText('Solo se ofrecerán estos horarios a tus compradores.')).toBeTruthy()
    for (const name of ['SIGUIENTE', 'ATRÁS', 'Ahora no']) expect(screen.queryByRole('button', { name })).toBeNull()
  })

  it('a pill opens the picker: Desde and Hasta on the half hour, LISTO keeps it', async () => {
    renderPage()
    fireEvent.click(await within(await screen.findByRole('group', { name: 'Lunes' })).findByRole('button', { name: '16:00–19:00' }))
    const picker = screen.getByRole('group', { name: 'Editar 16:00–19:00' })
    const to = within(picker).getByLabelText('Hasta') as HTMLSelectElement
    expect([...to.options].map((o) => o.value)).toContain('21:00')
    expect([...to.options].map((o) => o.value)).not.toContain('16:00')
    fireEvent.change(to, { target: { value: '20:00' } })
    fireEvent.click(within(picker).getByRole('button', { name: 'Listo' }))
    expect(within(row('Lunes')).getByRole('button', { name: '16:00–20:00' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Guardar' }).getAttribute('aria-disabled')).toBeNull()
  })

  it('a start after the end moves the end along', async () => {
    renderPage()
    fireEvent.click(await within(await screen.findByRole('group', { name: 'Lunes' })).findByRole('button', { name: '16:00–19:00' }))
    const picker = screen.getByRole('group', { name: 'Editar 16:00–19:00' })
    fireEvent.change(within(picker).getByLabelText('Desde'), { target: { value: '19:30' } })
    expect((within(picker).getByLabelText('Hasta') as HTMLSelectElement).value).toBe('20:00')
  })

  it('the switch opens a day at 9:00–13:00; Agregar adds 16:00–19:00; Quitar este horario', async () => {
    renderPage()
    await screen.findByRole('group', { name: 'Martes' })
    expect(within(row('Martes')).queryByRole('button', { name: 'Agregar' })).toBeNull()
    fireEvent.click(within(row('Martes')).getByRole('switch', { name: 'Martes' }))
    expect(within(row('Martes')).getByRole('button', { name: '9:00–13:00' })).toBeTruthy()
    fireEvent.click(within(row('Martes')).getByRole('button', { name: 'Agregar' }))
    expect(within(row('Martes')).getByRole('button', { name: '16:00–19:00' })).toBeTruthy()
    fireEvent.click(within(row('Martes')).getByRole('button', { name: '16:00–19:00' }))
    fireEvent.click(screen.getByRole('button', { name: 'Quitar este horario' }))
    fireEvent.click(within(row('Martes')).getByRole('button', { name: '9:00–13:00' }))
    fireEvent.click(screen.getByRole('button', { name: 'Quitar este horario' }))
    expect(within(row('Martes')).getByText('Sin visitas')).toBeTruthy()
    fireEvent.click(within(row('Domingo')).getByRole('switch', { name: 'Domingo' }))
    expect(within(row('Domingo')).getByRole('button', { name: '9:00–13:00' })).toBeTruthy()
    fireEvent.click(within(row('Lunes')).getByRole('switch', { name: 'Lunes' }))
    expect(within(row('Lunes')).getByText('Sin visitas'))
    fireEvent.click(within(row('Lunes')).getByRole('switch', { name: 'Lunes' }))
    expect(within(row('Lunes')).getByRole('button', { name: '16:00–19:00' })).toBeTruthy()
  })

  it('Copiar de lunes a viernes, with Deshacer', async () => {
    renderPage()
    await screen.findByRole('group', { name: 'Lunes' })
    fireEvent.click(screen.getByRole('button', { name: 'Copiar de lunes a viernes' }))
    for (const d of ['Martes', 'Miércoles', 'Jueves', 'Viernes']) expect(within(row(d)).getByRole('button', { name: '16:00–19:00' })).toBeTruthy()
    expect(within(row('Sábado')).getByRole('button', { name: '9:00–13:00' })).toBeTruthy()
    expect(screen.getByText('Copiado de lunes a viernes')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Deshacer' }))
    expect(within(row('Martes')).getByText('Sin visitas')).toBeTruthy()
  })

  it('GUARDAR sends the week, 30-minute visits, at the version read; "Horario guardado"', async () => {
    svc.saveHours.mockResolvedValue({ ok: true, version: 3 })
    renderPage()
    await screen.findByRole('group', { name: 'Lunes' })
    fireEvent.click(screen.getByRole('button', { name: 'Copiar de lunes a viernes' }))
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }))
    await waitFor(() => expect(svc.saveHours).toHaveBeenCalledTimes(1))
    const sent = svc.saveHours.mock.calls[0]![0]
    expect(sent).toMatchObject({ uid: 'me', expectedVersion: 2 })
    expect(sent.weekly.fri).toEqual([{ from: '16:00', to: '19:00' }])
    expect(sent.weekly.sun).toEqual([])
    expect(await screen.findByText('Horario guardado')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Guardar' }).getAttribute('aria-disabled')).toBe('true')
  })

  it('a first save is at version 0', async () => {
    svc.getAgenda.mockResolvedValue(agendaWith(null))
    svc.saveHours.mockResolvedValue({ ok: true, version: 1 })
    renderPage()
    await screen.findByRole('group', { name: 'Lunes' })
    fireEvent.click(within(row('Lunes')).getByRole('switch', { name: 'Lunes' }))
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }))
    await waitFor(() => expect(svc.saveHours).toHaveBeenCalledWith(expect.objectContaining({ expectedVersion: 0 })))
  })

  it('changed elsewhere: reloads the hours and says so', async () => {
    svc.saveHours.mockResolvedValue({ ok: false, code: 'stale', message: 'x' })
    renderPage()
    await screen.findByRole('group', { name: 'Lunes' })
    fireEvent.click(screen.getByRole('button', { name: 'Copiar de lunes a viernes' }))
    svc.getAgenda.mockResolvedValue(agendaWith({ ...hours, version: 5 }))
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }))
    expect(await screen.findByText('Tu horario cambió en otro lugar. Lo volvimos a cargar.')).toBeTruthy()
    expect(svc.getAgenda).toHaveBeenCalledTimes(2)
    await waitFor(() => expect(within(row('Martes')).getByText('Sin visitas')).toBeTruthy())
  })

  it('leaving with changes asks first', async () => {
    renderPage()
    await screen.findByRole('group', { name: 'Lunes' })
    fireEvent.click(screen.getByRole('button', { name: 'Copiar de lunes a viernes' }))
    fireEvent.click(screen.getByRole('button', { name: 'Visitas' }))
    const ask = screen.getByRole('dialog', { name: '¿Salir sin guardar?' })
    fireEvent.click(within(ask).getByRole('button', { name: 'Salir' }))
    expect(screen.getByText('VISITAS')).toBeTruthy()
  })

  it('leaving without changes just goes', async () => {
    renderPage()
    await screen.findByRole('group', { name: 'Lunes' })
    fireEvent.click(screen.getByRole('button', { name: 'Visitas' }))
    expect(screen.getByText('VISITAS')).toBeTruthy()
  })

  it('the visits switch off: back to Visitas', async () => {
    svc.getAgenda.mockResolvedValue({ ok: false, code: 'not_available', message: 'x' })
    renderPage()
    expect(await screen.findByText('VISITAS')).toBeTruthy()
  })
})
