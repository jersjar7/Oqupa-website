// REP-01 — the owner report as the designed A4 PDF (concept web G19–G22). The
// server makes it (oqupa/functions lib/owner-report-pdf.js, the callable
// `ownerReportPdf`) for the report's own sending side only, and answers the
// PDF itself: nothing is stored anywhere, so the file exists only on the
// sender's device. The app (REP-02) calls the same function.
import { getFunctions, httpsCallable } from 'firebase/functions'
import type { Period } from './sender'

export const PDF_FAILED = 'No pudimos preparar el informe. Vuelve a intentarlo.'

export type PdfResult =
  | { ok: true; blob: Blob; fileName: string; brandName: string | null; from: string | null; to: string | null }
  | { ok: false; message: string }

interface PdfAnswer {
  status?: unknown
  pdfBase64?: unknown
  fileName?: unknown
  brandName?: unknown
  from?: unknown
  to?: unknown
}

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/
const text = (v: unknown): string | null => (typeof v === 'string' && v ? v : null)

/** The server's Spanish message for the refusals it explains; ours for everything else. */
function messageOf(err: unknown): string {
  const e = err as { code?: unknown; message?: unknown } | null
  const code = typeof e?.code === 'string' ? e.code.replace(/^functions\//, '') : ''
  if (['not-found', 'failed-precondition', 'resource-exhausted', 'unauthenticated'].includes(code) && typeof e?.message === 'string' && e.message) {
    return e.message
  }
  return PDF_FAILED
}

function blobOf(base64: string): Blob {
  const bin = atob(base64)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i)
  return new Blob([bytes], { type: 'application/pdf' })
}

/** The report's PDF for 7, 30 or 90 days. Never throws. */
export async function fetchOwnerReportPdf({ reportId, period }: { reportId: string; period: Period }): Promise<PdfResult> {
  const call = httpsCallable<unknown, PdfAnswer>(getFunctions(undefined, 'southamerica-east1'), 'ownerReportPdf', { timeout: 70_000 })
  let data: PdfAnswer | undefined
  try {
    ;({ data } = await call({ reportId, period }))
  } catch (err) {
    return { ok: false, message: messageOf(err) }
  }
  const base64 = text(data?.pdfBase64)
  if (data?.status !== 'ok' || !base64) return { ok: false, message: PDF_FAILED }
  let blob: Blob
  try {
    blob = blobOf(base64)
  } catch {
    return { ok: false, message: PDF_FAILED }
  }
  const day = (v: unknown) => (typeof v === 'string' && DAY_RE.test(v) ? v : null)
  return {
    ok: true,
    blob,
    fileName: (text(data.fileName) ?? 'Informe.pdf').replace(/[\\/:*?"<>|]/g, ''),
    brandName: text(data.brandName),
    from: day(data.from),
    to: day(data.to),
  }
}

/** Saves the PDF on the device, with its own name. */
export function downloadPdf(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  a.rel = 'noopener'
  document.body.appendChild(a)
  a.click()
  a.remove()
  // Long enough for the browser to start the save.
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

/**
 * Hands the PDF to the device's own share sheet (WhatsApp, mail…). 'shared',
 * 'cancelled' (the person closed the sheet) or 'unsupported' (this browser
 * cannot share files: the caller saves it instead).
 */
export async function sharePdf(blob: Blob, fileName: string, title: string): Promise<'shared' | 'cancelled' | 'unsupported'> {
  let file: File
  try {
    file = new File([blob], fileName, { type: 'application/pdf' })
  } catch {
    return 'unsupported'
  }
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean }
  if (typeof nav.share !== 'function' || typeof nav.canShare !== 'function' || !nav.canShare({ files: [file] })) return 'unsupported'
  try {
    await nav.share({ files: [file], title })
    return 'shared'
  } catch (err) {
    return (err as { name?: string } | null)?.name === 'AbortError' ? 'cancelled' : 'unsupported'
  }
}
