// @vitest-environment jsdom
// ASI-04 — Reportes on oqupa.com (concepts w-ai-report, w-ai-report-ask):
// his reports newest first with today's open; «Pedir un reporte» — what and
// from when → ENVIAR A MI CHAT DE OQUPA or DESCARGAR PDF; the PDF of any
// report. Gate: last week's PDF downloads and is the same one in the app chat
// (the server posts it there; asistente_chat_test.js proves that half).
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import type { Report } from '../reportesService'

const state = vi.hoisted(() => ({ on: true as boolean | 'loading', asesor: true, meta: null as null | { title: string; subtitle?: string } }))
const svc = vi.hoisted(() => ({ listReports: vi.fn(), askReport: vi.fn(), reportPdfUrl: vi.fn() }))
vi.mock('@/lib/capabilitySwitches', () => ({ useCapabilitySwitchState: (name: string) => (name === 'asistente' ? state.on : false) }))
vi.mock('@/app/components/shell/pageMetaContext', () => ({ useSetPageMeta: (m: { title: string; subtitle?: string }) => { state.meta = m } }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: (sel: (s: unknown) => unknown) => sel({ firebaseUser: { uid: 'me' }, user: { isVerifiedRealtor: state.asesor } }) }))
vi.mock('@/hooks/useMediaQuery', () => ({ useIsDesktop: () => true, useMediaQuery: () => true }))
vi.mock('../reportesService', async (orig) => ({
  ...(await orig<typeof import('../reportesService')>()),
  listReports: (...a: unknown[]) => svc.listReports(...a),
  askReport: (...a: unknown[]) => svc.askReport(...a),
  reportPdfUrl: (...a: unknown[]) => svc.reportPdfUrl(...a),
}))

import ReportesPage from '../pages/ReportesPage'

HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) { this.setAttribute('open', '') }
HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) { this.removeAttribute('open') }

const NOW = Date.parse('2026-12-14T15:00:00Z')
const TODAY: Report = {
  id: 'report_2026-12-14', atMs: Date.parse('2026-12-14T13:00:00Z'), asked: false, period: 'today',
  title: 'Resumen de tu asistente', dateLine: '14 de diciembre de 2026', greeting: 'Buenos días, Rita. Tu resumen de hoy:',
  lines: ['Desde ayer te escribieron 3 compradores; 1 es nuevo.', 'Hoy tienes 1 visita: 16:30, Rosa.'], doc: null,
}
const SAT: Report = {
  ...TODAY, id: 'report_2026-12-12', atMs: Date.parse('2026-12-12T13:00:00Z'), dateLine: '12 de diciembre de 2026',
  lines: ['Desde ayer no te escribió ningún comprador.'],
}
const WEEK: Report = {
  id: 'report_q_2026-12-14_abc', atMs: NOW, asked: true, period: 'week', title: 'Reporte de la semana',
  dateLine: '8 – 14 de diciembre de 2026', greeting: 'Tu semana, del 8 al 14 de diciembre:',
  lines: ['Tus 2 propiedades se mostraron 540 veces y las abrieron 61 veces.'], doc: 'Reporte 8 – 14 dic.pdf',
}

const list = (reports: Report[], o: { notSetUp?: boolean; morningTime?: string | null } = {}) =>
  svc.listReports.mockResolvedValue({ ok: true, list: { notSetUp: o.notSetUp ?? false, reports, morningTime: o.morningTime === undefined ? '08:00' : o.morningTime } })

function mount() {
  return render(
    <MemoryRouter initialEntries={['/app/asistente/reportes']}>
      <Routes>
        <Route path="/app/asistente/reportes" element={<ReportesPage />} />
        <Route path="/app" element={<p>Mi panel</p>} />
        <Route path="/app/asistente/configurar" element={<p>SET-UP PAGE</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

let opened: { location: { href: string }; opener: unknown; close: ReturnType<typeof vi.fn> }
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
  state.on = true
  state.asesor = true
  state.meta = null
  svc.listReports.mockReset(); svc.askReport.mockReset(); svc.reportPdfUrl.mockReset()
  opened = { location: { href: '' }, opener: {}, close: vi.fn() }
  vi.spyOn(window, 'open').mockImplementation(() => opened as unknown as Window)
})
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks() })

describe('ReportesPage', () => {
  it('today\'s report is open: her title, greeting and lines; the list names each day; his morning hour under the title', async () => {
    list([TODAY, SAT])
    mount()
    const report = await screen.findByRole('article', { name: 'Resumen de tu asistente' })
    expect(within(report).getByText('Buenos días, Rita. Tu resumen de hoy.')).toBeTruthy()
    expect(within(report).getByText('Hoy tienes 1 visita: 16:30, Rosa.')).toBeTruthy()
    expect(within(report).getByText('14 de diciembre de 2026')).toBeTruthy()
    const nav = screen.getByRole('list', { name: 'Tus reportes' })
    expect(within(nav).getByText('Hoy')).toBeTruthy()
    expect(within(nav).getByText('Sábado')).toBeTruthy()
    expect(state.meta).toEqual({ title: 'Asistente', subtitle: 'Tu asistente te deja uno cada mañana a las 8:00.' })
    expect(svc.listReports).toHaveBeenCalledWith('me')
  })

  it('choosing another day shows that report', async () => {
    list([TODAY, SAT])
    mount()
    fireEvent.click(await screen.findByRole('button', { name: /Sábado/ }))
    expect(await screen.findByText('Desde ayer no te escribió ningún comprador.')).toBeTruthy()
    expect(screen.getByRole('button', { name: /Sábado/ }).getAttribute('aria-current')).toBe('true')
  })

  it('the gate, website half: last 7 days → DESCARGAR PDF opens the PDF and the report joins the list, «Pedido»', async () => {
    list([TODAY])
    svc.askReport.mockResolvedValue({ ok: true, report: WEEK })
    svc.reportPdfUrl.mockResolvedValue({ ok: true, url: 'https://images-staging.oqupa.com/p/x.pdf' })
    mount()
    fireEvent.click((await screen.findAllByRole('button', { name: 'Pedir un reporte' }))[0]!)
    const dialog = await screen.findByRole('dialog', { name: 'Pedir un reporte' })
    // The last 7 days are chosen first: today's already came this morning.
    expect(within(dialog).getByRole('radio', { name: /Reporte de la semana/ }).getAttribute('aria-checked')).toBe('true')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Descargar PDF' }))
    // The tab opens on the click itself, so no pop-up blocker stops it.
    expect(window.open).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(opened.location.href).toBe('https://images-staging.oqupa.com/p/x.pdf'))
    expect(opened.opener).toBeNull()
    expect(svc.askReport).toHaveBeenCalledWith('me', 'week', expect.stringMatching(/^[A-Za-z0-9_-]{8,64}$/))
    expect(svc.reportPdfUrl).toHaveBeenCalledWith('me', WEEK.id)
    expect(await screen.findByRole('article', { name: 'Reporte de la semana' })).toBeTruthy()
    expect(within(screen.getByRole('list', { name: 'Tus reportes' })).getByText(/^Pedido · Hoy/)).toBeTruthy()
    expect(await screen.findByText('Listo. También está en tu chat con la asistente en la app.')).toBeTruthy()
  })

  it('ENVIAR A MI CHAT DE OQUPA: today\'s, into the app chat; no PDF tab', async () => {
    list([SAT])
    svc.askReport.mockResolvedValue({ ok: true, report: { ...WEEK, period: 'today', title: 'Resumen de tu asistente', id: 'report_q_x' } })
    mount()
    fireEvent.click((await screen.findAllByRole('button', { name: 'Pedir un reporte' }))[0]!)
    const dialog = await screen.findByRole('dialog', { name: 'Pedir un reporte' })
    fireEvent.click(within(dialog).getByRole('radio', { name: /Resumen de hoy/ }))
    fireEvent.click(within(dialog).getByRole('button', { name: 'Enviar a mi chat de Oqupa' }))
    await waitFor(() => expect(svc.askReport).toHaveBeenCalledWith('me', 'today', expect.any(String)))
    expect(window.open).not.toHaveBeenCalled()
    expect(svc.reportPdfUrl).not.toHaveBeenCalled()
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Pedir un reporte' })).toBeNull())
  })

  it('a failed ask stays open with the reason; trying again is the same ask (one report, not two)', async () => {
    list([TODAY])
    svc.askReport.mockResolvedValueOnce({ ok: false, code: 'error', message: 'No pudimos preparar el reporte. Vuelve a intentarlo.' })
      .mockResolvedValueOnce({ ok: true, report: WEEK })
    mount()
    fireEvent.click((await screen.findAllByRole('button', { name: 'Pedir un reporte' }))[0]!)
    const dialog = await screen.findByRole('dialog', { name: 'Pedir un reporte' })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Enviar a mi chat de Oqupa' }))
    expect(await within(dialog).findByRole('alert')).toBeTruthy()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Enviar a mi chat de Oqupa' }))
    await waitFor(() => expect(svc.askReport).toHaveBeenCalledTimes(2))
    expect(svc.askReport.mock.calls[1]![2]).toBe(svc.askReport.mock.calls[0]![2])
  })

  it('the day\'s limit says so plainly; a failed download closes the blank tab', async () => {
    list([TODAY])
    svc.askReport.mockResolvedValue({ ok: false, code: 'limit', message: 'Ya pediste 5 reportes hoy. Mañana puedes pedir más.' })
    mount()
    fireEvent.click((await screen.findAllByRole('button', { name: 'Pedir un reporte' }))[0]!)
    const dialog = await screen.findByRole('dialog', { name: 'Pedir un reporte' })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Descargar PDF' }))
    expect(await within(dialog).findByText('Ya pediste 5 reportes hoy. Mañana puedes pedir más.')).toBeTruthy()
    expect(opened.close).toHaveBeenCalled()
  })

  it('PDF on any report opens its PDF', async () => {
    list([TODAY])
    svc.reportPdfUrl.mockResolvedValue({ ok: true, url: 'https://images-staging.oqupa.com/p/t.pdf' })
    mount()
    const report = await screen.findByRole('article', { name: 'Resumen de tu asistente' })
    fireEvent.click(within(report).getByRole('button', { name: /PDF/ }))
    await waitFor(() => expect(opened.location.href).toBe('https://images-staging.oqupa.com/p/t.pdf'))
    expect(svc.reportPdfUrl).toHaveBeenCalledWith('me', TODAY.id)
  })

  it('no reports yet: when the first comes, and PEDIR UN REPORTE', async () => {
    list([], { morningTime: '07:00' })
    mount()
    expect(await screen.findByText('Aún no tienes reportes')).toBeTruthy()
    expect(screen.getByText('El primero llega mañana a las 7:00. También puedes pedir uno ahora.')).toBeTruthy()
    expect(screen.getAllByRole('button', { name: 'Pedir un reporte' }).length).toBeGreaterThan(0)
  })

  it('not set up: CONFIGURAR opens her set-up here on the website (ASI-11), and nothing to ask', async () => {
    list([], { notSetUp: true })
    mount()
    expect(await screen.findByText('Primero activa tu asistente')).toBeTruthy()
    expect(screen.queryByText('En la app: menú → Tu asistente.')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Pedir un reporte' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'CONFIGURAR' }))
    expect(await screen.findByText('SET-UP PAGE')).toBeTruthy()
  })

  it('refused (no plan): the server\'s own Spanish sentence, nothing else', async () => {
    svc.listReports.mockResolvedValue({ ok: false, code: 'forbidden', message: 'Tu plan no incluye la asistente.' })
    mount()
    expect(await screen.findByText('Tu plan no incluye la asistente.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Pedir un reporte' })).toBeNull()
  })

  it('a failed load offers REINTENTAR', async () => {
    svc.listReports.mockResolvedValueOnce({ ok: false, code: 'error', message: 'No pudimos cargar tus reportes. Vuelve a intentarlo.' })
    list([TODAY])
    mount()
    fireEvent.click(await screen.findByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByRole('article', { name: 'Resumen de tu asistente' })).toBeTruthy()
  })

  it('a browser that blocks even the tab: the PDF waits behind ABRIR PDF, the page stays', async () => {
    list([TODAY])
    svc.reportPdfUrl.mockResolvedValue({ ok: true, url: 'https://images-staging.oqupa.com/p/t.pdf' })
    vi.mocked(window.open).mockImplementationOnce(() => null)
    mount()
    const report = await screen.findByRole('article', { name: 'Resumen de tu asistente' })
    fireEvent.click(within(report).getByRole('button', { name: /PDF/ }))
    fireEvent.click(await screen.findByRole('button', { name: 'Abrir PDF' }))
    expect(window.open).toHaveBeenLastCalledWith('https://images-staging.oqupa.com/p/t.pdf', '_blank', 'noopener')
  })

  it('not an asesor (an old link): back to Mi panel, nothing asked of the server', async () => {
    state.asesor = false
    mount()
    expect(await screen.findByText('Mi panel')).toBeTruthy()
    expect(svc.listReports).not.toHaveBeenCalled()
  })

  it('the asistente switch off: back to Mi panel', async () => {
    state.on = false
    mount()
    expect(await screen.findByText('Mi panel')).toBeTruthy()
    expect(svc.listReports).not.toHaveBeenCalled()
  })
})
