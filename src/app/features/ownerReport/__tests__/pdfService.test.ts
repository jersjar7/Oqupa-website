// REP-01 — the website asks the server for the owner report's A4 PDF
// (`ownerReportPdf`, oqupa/functions lib/owner-report-pdf.js): the report id and
// 7, 30 or 90 days, nothing else; the PDF comes back in the answer.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const callable = vi.fn()
const httpsCallable = vi.fn((..._args: unknown[]) => callable)
vi.mock('firebase/functions', () => ({
  getFunctions: (_app: unknown, region: string) => ({ region }),
  httpsCallable: (...args: unknown[]) => httpsCallable(...args),
}))

import { PDF_FAILED, fetchOwnerReportPdf, sharePdf } from '../pdfService'

const PDF = btoa('%PDF-1.3 fake')

beforeEach(() => {
  callable.mockReset()
  httpsCallable.mockClear()
})
afterEach(() => {
  vi.unstubAllGlobals()
})

describe('fetchOwnerReportPdf', () => {
  it.each([7, 30, 90] as const)('asks for %i days in southamerica-east1, and turns the answer into a PDF file', async (period) => {
    callable.mockResolvedValue({ data: { status: 'ok', pdfBase64: PDF, fileName: 'Informe Casa en Castilla 2026-12-07.pdf', brandName: 'Sol del Norte', from: '2026-11-07', to: '2026-12-06' } })
    const r = await fetchOwnerReportPdf({ reportId: 'R1', period })
    expect(httpsCallable).toHaveBeenCalledWith({ region: 'southamerica-east1' }, 'ownerReportPdf', expect.anything())
    expect(callable).toHaveBeenCalledWith({ reportId: 'R1', period })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.blob.type).toBe('application/pdf')
    expect(await r.blob.text()).toBe('%PDF-1.3 fake')
    expect(r).toMatchObject({ fileName: 'Informe Casa en Castilla 2026-12-07.pdf', brandName: 'Sol del Norte', from: '2026-11-07', to: '2026-12-06' })
  })

  it('the server\'s own Spanish words for a refusal it explains; ours for anything else', async () => {
    callable.mockRejectedValueOnce(Object.assign(new Error('No encontramos este informe.'), { code: 'functions/not-found' }))
    expect(await fetchOwnerReportPdf({ reportId: 'R1', period: 30 })).toEqual({ ok: false, message: 'No encontramos este informe.' })
    callable.mockRejectedValueOnce(Object.assign(new Error('INTERNAL'), { code: 'functions/internal' }))
    expect(await fetchOwnerReportPdf({ reportId: 'R1', period: 30 })).toEqual({ ok: false, message: PDF_FAILED })
    callable.mockResolvedValueOnce({ data: { status: 'ok' } })
    expect(await fetchOwnerReportPdf({ reportId: 'R1', period: 30 })).toEqual({ ok: false, message: PDF_FAILED })
  })

  it('a file name never carries a path', async () => {
    callable.mockResolvedValue({ data: { status: 'ok', pdfBase64: PDF, fileName: '../../x/Informe.pdf' } })
    const r = await fetchOwnerReportPdf({ reportId: 'R1', period: 30 })
    expect(r.ok && r.fileName).toBe('....xInforme.pdf')
  })
})

describe('sharePdf', () => {
  it('a browser that cannot share files says so, and the caller saves it', async () => {
    vi.stubGlobal('navigator', { ...(globalThis.navigator ?? {}), share: undefined, canShare: undefined })
    expect(await sharePdf(new Blob(['x']), 'a.pdf', 'Casa')).toBe('unsupported')
  })
  it('hands the file to the device\'s share sheet', async () => {
    const share = vi.fn(async () => {})
    vi.stubGlobal('navigator', { ...(globalThis.navigator ?? {}), share, canShare: () => true })
    expect(await sharePdf(new Blob(['x']), 'a.pdf', 'Casa')).toBe('shared')
    expect(share).toHaveBeenCalledWith({ files: [expect.any(File)], title: 'Casa' })
  })
  it('closing the sheet is not a failure', async () => {
    vi.stubGlobal('navigator', { ...(globalThis.navigator ?? {}), share: vi.fn(async () => { throw Object.assign(new Error('x'), { name: 'AbortError' }) }), canShare: () => true })
    expect(await sharePdf(new Blob(['x']), 'a.pdf', 'Casa')).toBe('cancelled')
  })
})
