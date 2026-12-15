// NEG-23 — «Imprimir QR» (concept F29): the agency's QR as an A4 poster, a
// sheet of business cards or the plain image, «Tu QR no cambia». Behind its
// own F-07 switch `qrPrint` (off by default, on staging only when someone
// turns it on); «Tu página y QR» shows the button only while it is on.
//
// Printing draws the chosen sheet into its own element at the end of <body>
// and asks the browser to print; while printing, the print style hides
// everything else, so the sheet comes out alone, at A4, with no browser
// margins. In Chrome's window «Guardar como PDF» gives the PDF.
// «Solo el QR» downloads the server's 1024 px PNG (`/qr/i/<code>.png`).
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Download, Printer } from 'lucide-react'
import Modal from '@/app/components/ui/Modal'
import Button from '@/app/components/ui/Button'
import ChoiceGroup, { type Choice } from '@/app/components/ui/ChoiceGroup'
import { FOCUS_RING } from '@/app/components/ui/states'
import { displayAddress, type PublicCompany } from '@/app/features/companyPages/lib/publicPages'
import { profilePhoto } from '@/lib/imageUrl'
import { CardSheetA4, PosterA4, type SheetCompany } from './QrSheets'

/** The F-07 switch (config/capabilities). Off: no «Imprimir QR» anywhere. */
export const QR_PRINT_SWITCH = 'qrPrint'

export type PrintFormat = 'a4' | 'tarjeta' | 'imagen'

export const PRINT_FORMATS: Choice<PrintFormat>[] = [
  { value: 'a4', title: 'Cartel A4', description: 'Para la vitrina de la oficina' },
  { value: 'tarjeta', title: 'Tarjeta', description: '9 × 5 cm, diez por hoja, para tarjetas de presentación' },
  { value: 'imagen', title: 'Solo el QR', description: 'Para tus propios diseños (PNG)' },
]

/**
 * Where a printed QR points: oqupa.com in a production build, the staging site
 * in any other — never the address the page happens to be open at (a
 * production deploy's web.app host, a laptop). The same site the server's
 * `/qr/i/<code>.png` names (functions lib/company-pages.js siteOf).
 */
export const PRINT_ORIGIN = import.meta.env.MODE === 'production' ? 'https://oqupa.com' : 'https://oqupa-staging.web.app'

/** What the printed QR encodes: the short link, the same text as the server's `/qr/i/<code>.png`. */
export const printedQrText = (shortCode: string) => `${PRINT_ORIGIN}/i/${shortCode}?qr=1`

const SHORT_CODE_RE = /^[2-9a-hjkmnp-z]{7}$/

/** The QR as an SVG string, made here (lazy: only this dialog loads the library). null until ready. */
export function useQrSvg(text: string): string | null {
  const [svg, setSvg] = useState<string | null>(null)
  useEffect(() => {
    let live = true
    import('qrcode')
      .then((q) => q.toString(text, { type: 'svg', margin: 0, errorCorrectionLevel: 'M', color: { dark: '#1A1A1A', light: '#FFFFFF' } }))
      .then((out) => { if (live) setSvg(out) })
      .catch(() => { if (live) setSvg(null) })
    return () => { live = false }
  }, [text])
  return svg
}

export const sheetCompanyOf = (origin: string, company: PublicCompany): SheetCompany => ({
  name: company.name,
  address: displayAddress(origin, company),
  logoUrl: company.logoKey ? profilePhoto(company.logoKey) : undefined,
})

// Only the sheet prints: the rest of the page is hidden, the page box is A4 with no margins.
const PRINT_CSS = `
@media screen { #qr-print-root { display: none; } }
@media print {
  @page { size: A4 portrait; margin: 0; }
  html, body { background: #fff !important; margin: 0 !important; padding: 0 !important; }
  body > *:not(#qr-print-root) { display: none !important; }
  #qr-print-root { display: block !important; }
}`

export default function ImprimirQrDialog({
  open, onClose, company, shortCode,
}: { open: boolean; onClose: () => void; company: PublicCompany; shortCode: string }) {
  const [format, setFormat] = useState<PrintFormat>('a4')
  const [printing, setPrinting] = useState<'a4' | 'tarjeta' | null>(null)
  const valid = SHORT_CODE_RE.test(shortCode)
  const svg = useQrSvg(printedQrText(valid ? shortCode : 'invalid'))
  const sheet = sheetCompanyOf(PRINT_ORIGIN, company)

  // Print once the sheet is in the page; clean up when the print window closes.
  useEffect(() => {
    if (!printing) return
    const done = () => setPrinting(null)
    window.addEventListener('afterprint', done)
    // Let the sheet (and its logo) reach the page first.
    const t = window.setTimeout(() => { window.print() }, 300)
    return () => {
      window.clearTimeout(t)
      window.removeEventListener('afterprint', done)
    }
  }, [printing])

  if (!valid) return null

  return (
    <>
      <Modal isOpen={open} onClose={onClose} title="Imprimir QR" size="wide">
        <div className="flex max-h-[calc(100dvh-160px)] flex-col gap-6 overflow-y-auto md:max-h-none md:flex-row md:overflow-visible" data-testid="imprimir-qr">
          <div className="order-last flex flex-none items-center justify-center rounded-[16px] bg-cream-strong p-4 md:order-none md:w-[300px]">
            {svg ? <Preview format={format} sheet={sheet} svg={svg} /> : <div className="h-[260px] w-[184px] animate-pulse rounded bg-surface-muted" />}
          </div>
          <div className="flex min-w-0 flex-1 flex-col gap-4">
            <ChoiceGroup label="Tamaño" options={PRINT_FORMATS} value={format} onChange={setFormat} wide />
            <p className="font-sans text-sm text-ink-secondary">Tu QR no cambia.</p>
            {format === 'imagen' ? (
              <a
                href={`${PRINT_ORIGIN}/qr/i/${shortCode}.png`}
                download={`qr-${company.slug ?? company.id}.png`}
                className={`flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-secondary px-4 font-sans text-sm font-bold uppercase tracking-[1px] text-white transition-colors hover:bg-green-d ${FOCUS_RING}`}
              >
                <Download aria-hidden="true" className="h-[18px] w-[18px]" /> Descargar imagen
              </a>
            ) : (
              <>
                <Button variant="main" className="w-full" disabled={!svg} onClick={() => setPrinting(format)}>
                  <Printer aria-hidden="true" className="h-[18px] w-[18px]" /> Imprimir
                </Button>
                <p className="font-sans text-sm text-ink-secondary">Para guardarlo como PDF, elige «Guardar como PDF» en la ventana de impresión.</p>
              </>
            )}
          </div>
        </div>
      </Modal>
      {printing && svg && createPortal(
        <div id="qr-print-root">
          <style>{PRINT_CSS}</style>
          {printing === 'a4' ? <PosterA4 company={sheet} svg={svg} /> : <CardSheetA4 company={sheet} svg={svg} />}
        </div>,
        document.body,
      )}
    </>
  )
}

/** The chosen sheet, small. */
function Preview({ format, sheet, svg }: { format: PrintFormat; sheet: SheetCompany; svg: string }) {
  if (format === 'imagen') {
    return (
      <div className="h-[200px] w-[200px] bg-white p-3 [&_svg]:h-full [&_svg]:w-full" role="img" aria-label="Vista previa del QR"
        dangerouslySetInnerHTML={{ __html: svg }} />
    )
  }
  // 210 mm ≈ 794 px; shown at a quarter, inside a box of the scaled size.
  const scale = 0.33
  return (
    <div className="overflow-hidden rounded-[6px] shadow-card" style={{ width: 794 * scale, height: 1123 * scale }} aria-label="Vista previa" role="img">
      <div className="origin-top-left" style={{ transform: `scale(${scale})` }} aria-hidden="true">
        {format === 'a4' ? <PosterA4 company={sheet} svg={svg} /> : <CardSheetA4 company={sheet} svg={svg} />}
      </div>
    </div>
  )
}
