// DISC-04 — Compartir on a computer (concept board w-x-share): the listing,
// its link with COPIAR, then WhatsApp and Correo. A buyer shares a link; the
// owner's share kit (images, ficha) stays in Mis propiedades (IA-02). In a
// phone browser this window never opens: the phone's own share sheet does
// (w-x-share-phone; see shareMode).
import { useState } from 'react'
import { Check, Copy, Mail } from 'lucide-react'
import Modal from '@/app/components/ui/Modal'
import Button from '@/app/components/ui/Button'
import { FOCUS_RING } from '@/app/components/ui/states'
import { AnalyticsLogger } from '@/lib/analytics'
import { WhatsAppGlyph } from '@/app/features/share/WhatsAppGlyph'
import { copyText, whatsAppShareUrl } from '@/app/features/share/shareKit'
import { listingShareLink, mailtoFor, linkForReading } from './listingPageWords'

interface Props {
  isOpen: boolean
  onClose: () => void
  listingId: string
  operationType: string
  /** "Casa en Los Ejidos" */
  title: string
  /** "US$ 182,000", with its suffix for a rental. */
  price: string
  photoUrl: string | null
  /** The site the link points at: oqupa.com in production, staging on staging. */
  origin?: string
}

const OUTLINE_LINK = `inline-flex h-[52px] min-w-0 flex-1 items-center justify-center gap-2 rounded-full bg-white px-4 font-sans text-button font-bold uppercase tracking-[1px] text-secondary no-underline inset-ring-[1.5px] inset-ring-secondary transition-colors hover:bg-green-soft active:bg-green-soft2 ${FOCUS_RING}`

export default function ShareListingWindow({
  isOpen, onClose, listingId, operationType, title, price, photoUrl, origin = window.location.origin,
}: Props) {
  const [copy, setCopy] = useState<'idle' | 'copied' | 'failed'>('idle')
  const copyLink = listingShareLink(origin, listingId, 'copy')
  const waLink = listingShareLink(origin, listingId, 'whatsapp')
  const mailLink = listingShareLink(origin, listingId, 'email')

  const close = () => {
    setCopy('idle')
    onClose()
  }

  async function onCopy() {
    const ok = await copyText(copyLink)
    setCopy(ok ? 'copied' : 'failed')
    if (ok) AnalyticsLogger.shareListing(listingId, operationType, 'clipboard')
  }

  return (
    <Modal isOpen={isOpen} onClose={close} title="Compartir">
      <div className="flex items-center gap-3 rounded-2xl bg-surface-muted p-3">
        {photoUrl ? (
          <img src={photoUrl} alt="" className="h-[54px] w-16 flex-none rounded-[10px] object-cover" />
        ) : (
          <div className="h-[54px] w-16 flex-none rounded-[10px] bg-surface-strong" />
        )}
        <div className="min-w-0 grow">
          <p className="truncate font-sans text-base font-medium text-ink">{title}</p>
          <p className="truncate font-sans text-sm text-ink-secondary">{price}</p>
        </div>
      </div>

      <div className="mt-4 flex gap-2.5">
        <label htmlFor="share-link" className="sr-only">Enlace de la propiedad</label>
        <input
          id="share-link"
          readOnly
          value={linkForReading(copyLink)}
          onFocus={(e) => e.currentTarget.select()}
          className={`h-[52px] min-w-0 flex-1 truncate rounded-[14px] border border-border bg-white px-4 font-sans text-base text-ink-secondary ${FOCUS_RING}`}
        />
        <Button variant="main" onClick={() => void onCopy()} className="flex-none">
          {copy === 'copied' ? <Check aria-hidden="true" className="h-[18px] w-[18px]" /> : <Copy aria-hidden="true" className="h-[18px] w-[18px]" />}
          {copy === 'copied' ? 'Copiado' : 'Copiar'}
        </Button>
      </div>
      {copy === 'failed' && (
        <p role="status" className="mt-2 font-sans text-sm text-ink">No pudimos copiar. Selecciona el enlace y cópialo.</p>
      )}

      <div className="mt-3 flex gap-2.5">
        <a
          href={whatsAppShareUrl(`${title} · ${price}\n${waLink}`)}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => AnalyticsLogger.shareListing(listingId, operationType, 'whatsapp')}
          className={OUTLINE_LINK}
        >
          <WhatsAppGlyph size={18} /> WhatsApp
        </a>
        <a
          href={mailtoFor(title, mailLink)}
          onClick={() => AnalyticsLogger.shareListing(listingId, operationType, 'email')}
          className={OUTLINE_LINK}
        >
          <Mail aria-hidden="true" className="h-[18px] w-[18px]" /> Correo
        </a>
      </div>
    </Modal>
  )
}
