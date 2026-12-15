// @vitest-environment jsdom
// PUB-05: the bandeja — every open Hoja with its 15-business-day plazo bar
// (red at 3 days), the queja note, Respondidas, and Exportar para Indecopi.
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, waitFor, within, fireEvent } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { list, row } from './fixtures'

const api = vi.hoisted(() => ({
  list: vi.fn(), open: vi.fn(), answer: vi.fn(), exportOne: vi.fn(), exportPeriod: vi.fn(), refund: vi.fn(), take: vi.fn(),
}))
const download = vi.hoisted(() => vi.fn())
vi.mock('../libroApi', async (orig) => ({ ...(await orig<typeof import('../libroApi')>()), libroApi: api, downloadPdf: download }))
vi.mock('@/stores/authStore', () => ({ useAuthStore: (sel?: (s: unknown) => unknown) => { const s = { user: { email: 'admin@oqupa.com' } }; return sel ? sel(s) : s } }))

import LibroBandejaPage from '../pages/LibroBandejaPage'
import { LibroError } from '../libroApi'

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/app/reclamos']}>
      <Routes>
        <Route path="/app/reclamos" element={<LibroBandejaPage />} />
        <Route path="/app/reclamos/:number" element={<div data-testid="hoja-page" />} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  for (const f of Object.values(api)) f.mockReset()
  download.mockReset()
})

describe('the bandeja', () => {
  it('lists the open Hojas with who, what, the plazo and the due date', async () => {
    api.list.mockResolvedValue(list())
    renderPage()
    expect(api.list).toHaveBeenCalledWith('open')
    const r = await screen.findByRole('row', { name: /000000124-2026/ })
    const cells = within(r)
    expect(cells.getByText('Persona De Prueba Uno')).toBeDefined()
    expect(cells.getByText('Destacado 30 días')).toBeDefined()
    expect(cells.getByText('31 dic')).toBeDefined()
    expect(cells.getByText('Quedan 11 días hábiles')).toBeDefined()
    expect(screen.getByText('Respuesta por escrito en 15 días hábiles. Cada hoja se guarda 2 años.')).toBeDefined()
  })

  it('the plazo bar is red with 3 days or fewer left, green before', async () => {
    api.list.mockResolvedValue(list())
    renderPage()
    const late = await screen.findByRole('row', { name: /000000127-2026/ })
    expect(late.querySelector('[data-plazo]')!.getAttribute('data-urgent')).toBe('true')
    const early = screen.getByRole('row', { name: /000000124-2026/ })
    expect(early.querySelector('[data-plazo]')!.getAttribute('data-urgent')).toBe('false')
  })

  it('says a queja about a service is answered as a reclamo, and shows the mark the person made', async () => {
    api.list.mockResolvedValue(list({ rows: [row({ number: '000000127-2026', type: 'queja', handledAs: 'reclamo' })] }))
    renderPage()
    const r = await screen.findByRole('row', { name: /000000127-2026/ })
    expect(within(r).getByText('Reclamo')).toBeDefined()
    expect(within(r).getByText('marcó «queja»')).toBeDefined()
    expect(screen.getByText(/se responde como reclamo/)).toBeDefined()
  })

  it('Respondidas lists answered Hojas with the answer date', async () => {
    api.list.mockResolvedValueOnce(list())
    api.list.mockResolvedValueOnce(list({ view: 'answered', rows: [row({ number: '000000120-2026', status: 'answered', daysLeft: null, answerDate: '2026-12-18', onTime: true })] }))
    renderPage()
    await screen.findByRole('row', { name: /000000124-2026/ })
    fireEvent.click(screen.getByRole('radio', { name: /Respondidas/ }))
    await waitFor(() => expect(api.list).toHaveBeenLastCalledWith('answered'))
    const r = await screen.findByRole('row', { name: /000000120-2026/ })
    expect(within(r).getByText('18 dic · a tiempo')).toBeDefined()
  })

  it('opening a row goes to that Hoja', async () => {
    api.list.mockResolvedValue(list())
    renderPage()
    fireEvent.click(await screen.findByRole('row', { name: /000000124-2026/ }))
    expect(await screen.findByTestId('hoja-page')).toBeDefined()
  })

  it('no open Hojas: says so, plainly', async () => {
    api.list.mockResolvedValue(list({ rows: [], counts: { open: 0, answered: 0, all: 0 } }))
    renderPage()
    expect(await screen.findByText('No hay hojas abiertas')).toBeDefined()
  })

  it('refused by the server: shows why and no rows', async () => {
    api.list.mockRejectedValue(new LibroError('permission-denied', 'No tienes acceso al Libro de Reclamaciones.'))
    renderPage()
    expect(await screen.findByText('No tienes acceso al Libro de Reclamaciones.')).toBeDefined()
    expect(screen.queryByRole('row', { name: /000000/ })).toBeNull()
  })

  it('TOMAR takes a free Hoja when the team queues are on', async () => {
    api.list.mockResolvedValue(list({ opsOn: true, rows: [row({ case: { caseId: 'libro.hoja_000000124-2026', version: 1, holder: null } })] }))
    api.take.mockResolvedValue({ status: 'taken', caseId: 'libro.hoja_000000124-2026', version: 2 })
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: /Tomar/i }))
    await waitFor(() => expect(api.take).toHaveBeenCalledWith('libro.hoja_000000124-2026', {}))
    await waitFor(() => expect(api.list).toHaveBeenCalledTimes(2))
  })

  it('no TOMAR while the team queues are off', async () => {
    api.list.mockResolvedValue(list({ opsOn: false, rows: [row({ case: { caseId: 'libro.hoja_000000124-2026', version: 1, holder: null } })] }))
    renderPage()
    await screen.findByRole('row', { name: /000000124-2026/ })
    expect(screen.queryByRole('button', { name: /Tomar/i })).toBeNull()
  })
})

describe('Exportar para Indecopi', () => {
  it('asks for the period and downloads one PDF with every Hoja filed in it', async () => {
    api.list.mockResolvedValue(list())
    api.exportPeriod.mockResolvedValue({ status: 'ok', count: 3, numbers: [], filename: 'libro-de-reclamaciones-2026-12-01-a-2026-12-31.pdf', pdfBase64: 'JVBERi0=' })
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: /Exportar para Indecopi/i }))
    fireEvent.change(screen.getByLabelText('Desde'), { target: { value: '2026-12-01' } })
    fireEvent.change(screen.getByLabelText('Hasta'), { target: { value: '2026-12-31' } })
    fireEvent.click(screen.getByRole('button', { name: /^Descargar PDF$/i }))
    await waitFor(() => expect(api.exportPeriod).toHaveBeenCalledWith('2026-12-01', '2026-12-31'))
    expect(download).toHaveBeenCalledWith('libro-de-reclamaciones-2026-12-01-a-2026-12-31.pdf', 'JVBERi0=')
  })

  it('an empty period says so instead of downloading', async () => {
    api.list.mockResolvedValue(list())
    api.exportPeriod.mockResolvedValue({ status: 'empty', count: 0 })
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: /Exportar para Indecopi/i }))
    fireEvent.click(screen.getByRole('button', { name: /^Descargar PDF$/i }))
    expect(await screen.findByText('No hay hojas en ese periodo.')).toBeDefined()
    expect(download).not.toHaveBeenCalled()
  })
})
