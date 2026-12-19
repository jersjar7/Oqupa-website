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
vi.mock('../PdfFirstPage', () => ({
  default: ({ blob, preparing }: { blob: Blob | null; preparing?: boolean }) => <div data-testid="page" data-has={blob ? 'yes' : 'no'} data-preparing={preparing ? 'yes' : 'no'} />,
}))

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
    // The first share may still be settling (the button ignores clicks while busy;
    // slower CI machines hit that window), so keep clicking until it is free again.
    await waitFor(() => {
      fireEvent.click(screen.getByRole('button', { name: /Compartir/ }))
      expect(svc.download).toHaveBeenCalledWith(blob, 'Informe.pdf')
    })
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

  // COV-07 — w-an-ownerreport-pdf-loading (G24) and m-w-ownerreport-pdf-loading
  // (L113): while it is prepared the page is the grey shape with «Preparando
  // tu informe…», and both buttons are off with their own spinner.
  it('COV-07: while it is prepared, the page says so and both buttons wait', async () => {
    let finish: (v: unknown) => void = () => {}
    svc.fetch.mockReturnValue(new Promise((r) => { finish = r }))
    renderDialog()
    for (const page of screen.getAllByTestId('page')) expect(page.getAttribute('data-preparing')).toBe('yes')
    for (const name of [/Descargar PDF/, /Compartir/]) {
      const b = screen.getByRole('button', { name })
      expect(b.getAttribute('aria-disabled') === 'true' || (b as HTMLButtonElement).disabled).toBe(true)
      expect(b.getAttribute('aria-busy')).toBe('true')
    }
    fireEvent.click(screen.getByRole('button', { name: /Descargar PDF/ }))
    expect(svc.download).not.toHaveBeenCalled()
    finish(ok('2026-11-07'))
    await screen.findByText(/Del 7 nov/)
    for (const page of screen.getAllByTestId('page')) expect(page.getAttribute('data-preparing')).toBe('no')
  })

  // COV-07 — m-w-ownerreport-pdf (L112): on a phone the title and whose name it
  // carries come first, then the page, then the period, «Lleva todo: …» as one
  // sentence, and the two buttons one under the other.
  it('COV-07: the phone reading order: title, then the page, then the period', async () => {
    svc.fetch.mockResolvedValue(ok('2026-11-07'))
    renderDialog()
    await screen.findByText(/Del 7 nov/)
    const title = screen.getByRole('heading', { name: 'Informe en PDF' })
    const page = screen.getAllByTestId('page')[0]!
    const period = screen.getByRole('radio', { name: '30 días' })
    expect(title.compareDocumentPosition(page) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(page.compareDocumentPosition(period) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.getByText('Lleva todo: los números y la línea por día, a qué hora la abren y desde dónde, y cómo está frente a casas parecidas.')).toBeTruthy()
  })
})
