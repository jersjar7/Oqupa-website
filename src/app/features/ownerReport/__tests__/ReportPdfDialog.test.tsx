// @vitest-environment jsdom
// REP-01 — «Informe en PDF» (concept web G19): 7, 30 or 90 días, the first
// page, DESCARGAR PDF and COMPARTIR. Each period is asked for once.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'

const svc = vi.hoisted(() => ({ fetch: vi.fn(), download: vi.fn(), share: vi.fn() }))
vi.mock('../pdfService', () => ({
  fetchOwnerReportPdf: (...a: unknown[]) => svc.fetch(...a),
  downloadPdf: (...a: unknown[]) => svc.download(...a),
  sharePdf: (...a: unknown[]) => svc.share(...a),
}))
vi.mock('../PdfFirstPage', () => ({ default: ({ blob }: { blob: Blob | null }) => <div data-testid="page" data-has={blob ? 'yes' : 'no'} /> }))

import ReportPdfDialog, { carriesText } from '../ReportPdfDialog'

const blob = new Blob(['%PDF'], { type: 'application/pdf' })
const ok = (from: string) => ({ ok: true, blob, fileName: 'Informe.pdf', brandName: 'Sol del Norte', from, to: '2026-12-06' })
const say = vi.fn()

beforeEach(() => {
  svc.fetch.mockReset()
  svc.download.mockReset()
  svc.share.mockReset()
  say.mockReset()
  HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) { this.open = true }
  HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) { this.open = false }
})

const renderDialog = () => render(
  <ReportPdfDialog open onClose={() => {}} reportId="R1" title="Casa en Los Ejidos" ownerName="Carlos Ruiz" propertyType="casa" initialPeriod={30} say={say} />,
)

describe('ReportPdfDialog', () => {
  it('opens on the report\'s own period, shows its dates and whose name it carries', async () => {
    svc.fetch.mockResolvedValue(ok('2026-11-07'))
    renderDialog()
    expect(screen.getByRole('heading', { name: 'Informe en PDF' })).toBeTruthy()
    expect(screen.getByText('Casa en Los Ejidos · para Carlos Ruiz')).toBeTruthy()
    expect(svc.fetch).toHaveBeenCalledWith({ reportId: 'R1', period: 30 })
    expect(screen.getByRole('radio', { name: '30 días' }).getAttribute('aria-checked')).toBe('true')
    await screen.findByText('3 páginas A4 · con el nombre de Sol del Norte')
    expect(screen.getByText(/^Del 7 nov al 6 dic\. El PDF guarda los números de hoy\. El enlace sigue al día\.$/)).toBeTruthy()
    expect(screen.getByText(carriesText('casa'))).toBeTruthy()
  })

  it('7 and 90 días each ask the server once; going back uses the one already made', async () => {
    svc.fetch.mockImplementation(async ({ period }: { period: number }) => ok(period === 7 ? '2026-11-30' : period === 90 ? '2026-09-08' : '2026-11-07'))
    renderDialog()
    await screen.findByText(/Del 7 nov/)
    fireEvent.click(screen.getByRole('radio', { name: '7 días' }))
    await screen.findByText(/Del 30 nov/)
    fireEvent.click(screen.getByRole('radio', { name: '90 días' }))
    await screen.findByText(/Del 8 set/)
    fireEvent.click(screen.getByRole('radio', { name: '30 días' }))
    await screen.findByText(/Del 7 nov/)
    expect(svc.fetch.mock.calls.map((c) => (c[0] as { period: number }).period)).toEqual([30, 7, 90])
  })

  it('DESCARGAR PDF saves the file the server made', async () => {
    svc.fetch.mockResolvedValue(ok('2026-11-07'))
    renderDialog()
    await screen.findByText(/Del 7 nov/)
    fireEvent.click(screen.getByRole('button', { name: /Descargar PDF/ }))
    expect(svc.download).toHaveBeenCalledWith(blob, 'Informe.pdf')
  })

  it('COMPARTIR uses the device\'s share sheet; where it cannot, it saves it and says so', async () => {
    svc.fetch.mockResolvedValue(ok('2026-11-07'))
    svc.share.mockResolvedValueOnce('shared').mockResolvedValueOnce('unsupported')
    renderDialog()
    await screen.findByText(/Del 7 nov/)
    fireEvent.click(screen.getByRole('button', { name: /Compartir/ }))
    await waitFor(() => expect(svc.share).toHaveBeenCalledWith(blob, 'Informe.pdf', 'Casa en Los Ejidos'))
    expect(svc.download).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: /Compartir/ }))
    await waitFor(() => expect(svc.download).toHaveBeenCalledWith(blob, 'Informe.pdf'))
    expect(say).toHaveBeenCalledWith({ kind: 'done', message: 'PDF descargado. Compártelo desde tus archivos.' })
  })

  it('a refusal shows the server\'s words and can be tried again; the buttons wait', async () => {
    svc.fetch.mockResolvedValueOnce({ ok: false, message: 'No encontramos este informe.' }).mockResolvedValueOnce(ok('2026-11-07'))
    renderDialog()
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toContain('No encontramos este informe.')
    fireEvent.click(screen.getByRole('button', { name: /Descargar PDF/ }))
    expect(screen.getByRole('button', { name: /Descargar PDF/ }).getAttribute('aria-disabled')).toBe('true')
    expect(svc.download).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    await screen.findByText(/Del 7 nov/)
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('says «lo» and «parecidos» for a departamento', () => {
    expect(carriesText('departamento')).toBe('Los números y la línea por día, a qué hora lo abren y desde dónde, y cómo está frente a departamentos parecidos.')
  })
})
