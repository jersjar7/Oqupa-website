// The page's link and QR (concept w-store: "un enlace y un QR que puede
// compartir en cualquier lado"). The QR is the printed one's text
// (`/i/<code>?qr=1`), drawn here; DESCARGAR QR fetches the server's 1024 px
// PNG of the same text. With the Negocio extras, Modo vitrina opens from here.
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Copy, Download, Tv } from 'lucide-react'
import Modal from '@/app/components/ui/Modal'
import Button from '@/app/components/ui/Button'
import { FOCUS_RING } from '@/app/components/ui/states'
import { copyText, whatsAppShareUrl } from '@/app/features/share/shareKit'
import { WhatsAppGlyph } from '@/app/features/share/WhatsAppGlyph'
import QrCode from './QrCode'
import { pageQrText, shareLink, vitrinaPath, type CompanyFeed, type PublicCompany } from '../lib/publicPages'

const BTN = `flex min-h-12 w-full items-center justify-center gap-2 rounded-full px-4 font-sans text-sm font-bold uppercase tracking-[1px] whitespace-nowrap transition-colors ${FOCUS_RING}`
const OUTLINE = `${BTN} bg-white text-secondary inset-ring-[1.5px] inset-ring-secondary hover:bg-green-soft`

export default function ShareCompanyDialog({
  open, onClose, company, feed, origin,
}: { open: boolean; onClose: () => void; company: PublicCompany; feed: CompanyFeed; origin: string }) {
  const [copied, setCopied] = useState(false)
  const link = shareLink(origin, company, feed)
  const shown = link.replace(/^https?:\/\//, '')
  const copy = async () => {
    setCopied(await copyText(link))
    window.setTimeout(() => setCopied(false), 2500)
  }
  return (
    <Modal isOpen={open} onClose={onClose} title="Compartir" placement="sheet">
      <div className="flex flex-col gap-5">
        <div className="flex items-center gap-4">
          <QrCode text={pageQrText(origin, company, feed)} label={`Código QR de la página de ${company.name}`} className="h-[132px] w-[132px] rounded-lg p-2 inset-ring-1 inset-ring-border" />
          <div className="min-w-0">
            <p className="font-sans text-sm font-medium uppercase tracking-[0.6px] text-ink-secondary">Enlace</p>
            <p className="mt-1 break-all font-sans text-base text-ink">{shown}</p>
          </div>
        </div>
        <div className="flex flex-col gap-2.5">
          <Button variant="main" onClick={() => void copy()}>
            <Copy aria-hidden="true" className="h-[18px] w-[18px]" />
            {copied ? 'Enlace copiado' : 'Copiar enlace'}
          </Button>
          <a className={OUTLINE} href={whatsAppShareUrl(`${company.name} en Oqupa: ${link}`)} target="_blank" rel="noopener noreferrer">
            <WhatsAppGlyph size={18} /> Enviar por WhatsApp
          </a>
          {feed.shortCode && (
            <a className={OUTLINE} href={`/qr/i/${feed.shortCode}.png`} download={`qr-${company.slug ?? company.id}.png`}>
              <Download aria-hidden="true" className="h-[18px] w-[18px]" /> Descargar QR
            </a>
          )}
        </div>
        {feed.extras && (
          <div className="rounded-card bg-cream-strong p-4">
            <p className="flex items-center gap-2 font-sans text-base font-medium text-ink"><Tv aria-hidden="true" className="h-5 w-5 text-secondary" /> Modo vitrina</p>
            <p className="mt-1 font-sans text-sm text-ink-secondary">Para un televisor: el mapa y las casas de {company.name}, una tras otra, con un QR para verlas en el celular.</p>
            <Link to={vitrinaPath(company)} className={`${OUTLINE} mt-3`}>Abrir modo vitrina</Link>
          </div>
        )}
      </div>
    </Modal>
  )
}
