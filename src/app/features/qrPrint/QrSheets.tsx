// NEG-23 — the printed QR (concept F29): an A4 poster for the office window and
// a sheet of business cards (9 × 5 cm, ten to an A4, with light cut lines).
// Drawn in millimetres, on white (a printer leaves the background blank unless
// told otherwise; only the logo tile asks for its colour), in the brand type:
// Roboto Serif Regular for the name, Gotham for the rest. The QR is the
// server's printed QR text, `https://oqupa.com/i/<code>?qr=1` — always this
// site's own address, never one from data.
import Avatar from '@/app/components/ui/Avatar'
import { initialsName } from '@/app/features/companyPages/lib/publicPages'
import logo from '@/assets/images/Oqupa_FullLogo_multicolor.webp'

export interface SheetCompany {
  name: string
  /** The address people read: oqupa.com/sol-del-norte. */
  address: string
  logoUrl?: string
}

/** The QR as an SVG string (our own text through the qrcode library). */
function Qr({ svg, sizeMm, label }: { svg: string; sizeMm: number; label: string }) {
  return (
    <div
      role="img"
      aria-label={label}
      className="bg-white [&_svg]:h-full [&_svg]:w-full"
      style={{ width: `${sizeMm}mm`, height: `${sizeMm}mm` }}
      // Our own string, turned into an SVG by the qrcode library: no outside HTML.
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  )
}

const EXACT = { printColorAdjust: 'exact', WebkitPrintColorAdjust: 'exact' } as const

/** A4 portrait, 210 × 297 mm. */
export function PosterA4({ company, svg }: { company: SheetCompany; svg: string }) {
  return (
    <div
      className="qr-sheet relative flex flex-col items-center bg-white text-center text-ink"
      style={{ width: '210mm', height: '297mm', padding: '24mm 20mm 18mm', boxSizing: 'border-box', ...EXACT }}
      data-testid="qr-poster"
    >
      <div style={{ width: '24mm', height: '24mm' }} className="flex items-center justify-center">
        <Avatar name={initialsName(company.name)} photoUrl={company.logoUrl} size={91} square className="rounded-[14px]!" />
      </div>
      <p className="font-serif font-normal leading-tight" style={{ fontSize: '30pt', marginTop: '7mm', maxWidth: '170mm', overflowWrap: 'anywhere' }}>{company.name}</p>
      <p className="font-sans" style={{ fontSize: '15pt', marginTop: '3mm', color: 'var(--color-ink-secondary)' }}>Mira todas nuestras propiedades</p>
      <div style={{ marginTop: 'auto' }}>
        <Qr svg={svg} sizeMm={132} label={`Código QR de la página de ${company.name}`} />
      </div>
      <p className="font-sans font-medium" style={{ fontSize: '18pt', marginTop: '8mm', whiteSpace: 'nowrap' }}>{company.address}</p>
      <p className="font-sans" style={{ fontSize: '16pt', marginTop: '3mm' }}>Escanea el código con la cámara de tu celular.</p>
      <img src={logo} alt="Oqupa" style={{ marginTop: 'auto', height: '13mm', width: 'auto' }} />
    </div>
  )
}

/**
 * The card's address on one line: about 220 pt·characters fit beside the QR
 * (measured on the A4 sheet), so a long address gets smaller type, never below
 * 6 pt; one too long even then breaks rather than running into the cut line.
 */
export function cardAddressStyle(address: string) {
  const pt = Math.max(6, Math.min(8.5, 220 / Math.max(1, address.length)))
  const fits = pt * address.length <= 220
  return { fontSize: `${pt.toFixed(1)}pt`, marginTop: '1.5mm', whiteSpace: fits ? 'nowrap' : 'normal', overflowWrap: 'anywhere' } as const
}

/** One card, 90 × 50 mm. */
export function BusinessCard({ company, svg }: { company: SheetCompany; svg: string }) {
  return (
    <div
      className="flex items-center bg-white text-left text-ink"
      style={{ width: '90mm', height: '50mm', padding: '5mm', gap: '4.5mm', boxSizing: 'border-box', ...EXACT }}
      data-testid="qr-card"
    >
      <Qr svg={svg} sizeMm={36} label={`Código QR de la página de ${company.name}`} />
      <div className="flex min-w-0 flex-1 flex-col self-stretch">
        <p className="font-serif font-normal leading-tight" style={{ fontSize: '12.5pt', overflowWrap: 'anywhere' }}>{company.name}</p>
        <p className="font-sans" style={{ fontSize: '8pt', marginTop: '1.5mm' }}>Mira todas nuestras propiedades</p>
        <p className="font-sans font-medium" style={cardAddressStyle(company.address)}>{company.address}</p>
        <img src={logo} alt="Oqupa" className="mt-auto self-start" style={{ height: '6mm', width: 'auto' }} />
      </div>
    </div>
  )
}

export const CARDS_PER_SHEET = 10

/** Ten cards on an A4, 2 × 5, each with a light cut line around it. */
export function CardSheetA4({ company, svg }: { company: SheetCompany; svg: string }) {
  return (
    <div
      className="qr-sheet flex items-center justify-center bg-white"
      style={{ width: '210mm', height: '297mm', boxSizing: 'border-box', ...EXACT }}
      data-testid="qr-card-sheet"
    >
      <div className="grid" style={{ gridTemplateColumns: 'repeat(2, 90mm)', gridAutoRows: '50mm' }}>
        {Array.from({ length: CARDS_PER_SHEET }, (_, i) => (
          <div key={i} style={{ outline: '0.2mm dashed var(--color-border)', outlineOffset: '-0.1mm' }}>
            <BusinessCard company={company} svg={svg} />
          </div>
        ))}
      </div>
    </div>
  )
}
