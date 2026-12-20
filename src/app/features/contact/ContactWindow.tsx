// DISC-21 — Contactar (board w-contact on a computer, m-w-contact on a phone).
//
// Opens only after the server has handed the number over (getListingContact:
// signed in, email confirmed, phone linked — ADR-015), and is cleared when
// another person signs in. The number and the QR that carries it live only
// here, never on the public page.
//
// Computer: a QR that opens WhatsApp on the person's phone with the message
// ready, WhatsApp Web with the same message, and the number (Ver / Copiar).
// Phone: WhatsApp (the app), Llamar, Copiar número.
import { useEffect, useState } from 'react'
import { Copy, Eye, Phone } from 'lucide-react'
import { toast } from 'sonner'
import Modal from '@/app/components/ui/Modal'
import { WhatsAppGlyph } from '@/app/features/share/WhatsAppGlyph'
import { FOCUS_RING } from '@/app/components/ui/states'
import { displayPhone, telHref } from '@/app/features/listings/contactReveal'
import { usePhoneContact, drawnReadyLine } from '@/app/features/phoneContact/phoneContact'
import { readyMessageLine, waMeUrl, whatsappWebUrl } from './contactFlow'

export interface ContactWindowProps {
  open: boolean
  onClose: () => void
  device: 'phone' | 'computer'
  /** Who answers: the server's name, else "Dueño directo" / the asesor. */
  name: string
  /** "Dueño directo", "Asesor"… */
  line: string
  listingTitle: string
  /** "US$ 1,200 · 3 hab. · 120 m²" */
  listingFacts: string
  photoUrl: string | null
  /** The asesor's own photo (concept B10); an owner has none shown. */
  personPhotoUrl?: string | null
  phone: string
  greeting: string
  /** Told when the person opens WhatsApp from a button. */
  onWhatsApp?: () => void
}

const BTN = `flex min-h-12 w-full items-center justify-center gap-2 rounded-full px-4 font-sans text-sm font-bold uppercase tracking-[1px] whitespace-nowrap transition-colors ${FOCUS_RING}`
const MAIN = `${BTN} bg-secondary text-white hover:bg-green-d`
const OUTLINE = `${BTN} bg-white text-secondary inset-ring-[1.5px] inset-ring-secondary hover:bg-green-soft`
const GHOST = `${BTN} bg-transparent text-secondary hover:bg-green-soft`

/** The QR, drawn by us from the wa.me address (lazy: only this window needs the library). */
function WhatsAppQr({ text }: { text: string }) {
  const [svg, setSvg] = useState<string | null>(null)
  useEffect(() => {
    let live = true
    import('qrcode')
      .then((q) => q.toString(text, { type: 'svg', margin: 0, errorCorrectionLevel: 'M' }))
      .then((out) => { if (live) setSvg(out) })
      .catch(() => { if (live) setSvg(null) })
    return () => { live = false }
  }, [text])
  return (
    <div
      role="img"
      aria-label="Código QR para abrir WhatsApp en tu celular"
      data-qr-text={text}
      className="h-[120px] w-[120px] flex-none [&_svg]:h-full [&_svg]:w-full"
      // Our own string, turned into an SVG by the qrcode library: no outside HTML.
      dangerouslySetInnerHTML={svg ? { __html: svg } : undefined}
    />
  )
}

export default function ContactWindow({
  open, onClose, device, name, line, listingTitle, listingFacts, photoUrl, personPhotoUrl = null, phone, greeting, onWhatsApp,
}: ContactWindowProps) {
  const [numberShown, setNumberShown] = useState(false)
  useEffect(() => { if (!open) setNumberShown(false) }, [open])
  // The window is the confirmation: an earlier toast would sit unreadable under its backdrop (design review #2).
  useEffect(() => { if (open) toast.dismiss() }, [open])

  async function copy() {
    try {
      await navigator.clipboard.writeText(phone.replace(/[^\d+]/g, ''))
      toast.success('Número copiado')
    } catch {
      toast.error('No se pudo copiar. Selecciona el número para copiarlo.')
    }
  }

  const appUrl = waMeUrl(phone, greeting)
  const phoneDevice = device === 'phone'
  // VAR-08 (switch phoneContact): the sheet as drawn on a phone (m-w-contact).
  const drawn = usePhoneContact() && phoneDevice

  return (
    <Modal isOpen={open} onClose={onClose} title={personPhotoUrl || drawn ? undefined : name} ariaLabel={name} placement="sheet" grabber={drawn} hideClose={drawn} dataAttributes={{ 'data-window': 'contact' }}>
      {drawn ? (
        // m-w-contact: the person at full size under the grab bar; no × is drawn.
        <div className="flex items-center gap-3.5">
          {personPhotoUrl ? (
            <img src={personPhotoUrl} alt="" className="h-[52px] w-[52px] flex-none rounded-full object-cover" />
          ) : null}
          <div className="min-w-0">
            <h2 className="truncate font-serif text-[24px] font-normal leading-snug text-text-primary">{name}</h2>
            <p className="font-sans text-base leading-5 text-ink-secondary">{line}</p>
          </div>
        </div>
      ) : personPhotoUrl ? (
        // Concept B10: the photo left of the name and the line, on the close button's row.
        <div className="-mt-10 flex items-center gap-3 pr-10">
          <img src={personPhotoUrl} alt="" className="h-10 w-10 flex-none rounded-full object-cover" />
          <div className="min-w-0">
            <h2 className="truncate font-serif text-[22px] font-normal leading-snug text-text-primary">{name}</h2>
            <p className="font-sans text-[15px] leading-5 text-ink-secondary">{line}</p>
          </div>
        </div>
      ) : (
        <p className="-mt-1 font-sans text-[15px] leading-5 text-ink-secondary">{line}</p>
      )}

      <div className="mt-4 flex items-center gap-3 rounded-xl bg-surface-muted p-3">
        {photoUrl ? (
          <img src={photoUrl} alt="" className="h-[54px] w-[54px] flex-none rounded-[10px] object-cover" />
        ) : null}
        <div className="min-w-0">
          <p className="truncate font-sans text-[15px] font-medium leading-5 text-ink">{listingTitle}</p>
          <p className="truncate font-sans text-sm leading-5 text-ink-secondary">{listingFacts}</p>
        </div>
      </div>

      {phoneDevice ? (
        <>
          <a href={appUrl} aria-label="WhatsApp" onClick={onWhatsApp} className={`mt-5 ${MAIN}`}>
            <WhatsAppGlyph size={20} /> WhatsApp
          </a>
          <a href={telHref(phone)} aria-label="Llamar" className={`mt-2.5 ${OUTLINE}`}>
            <Phone aria-hidden="true" className="h-[18px] w-[18px]" /> Llamar
          </a>
          <button type="button" onClick={copy} aria-label="Copiar número" className={`mt-1.5 ${GHOST}`}>
            <Copy aria-hidden="true" className="h-[17px] w-[17px]" /> Copiar número
          </button>
          <p className="mt-2 text-center font-sans text-sm leading-5 text-ink-secondary">{drawn ? drawnReadyLine(greeting) : readyMessageLine(greeting)}</p>
        </>
      ) : (
        <>
          <div className="mt-5 flex items-center gap-4">
            <div className="rounded-[14px] bg-white p-2 inset-ring-1 inset-ring-border">
              <WhatsAppQr text={appUrl} />
            </div>
            <div className="min-w-0">
              <p className="font-sans text-base font-medium leading-6 text-ink">Escanea con tu celular</p>
              <p className="mt-1 font-sans text-sm leading-5 text-ink-secondary">{readyMessageLine(greeting)}</p>
            </div>
          </div>
          <a
            href={whatsappWebUrl(phone, greeting)}
            target="_blank"
            rel="noopener noreferrer"
            onClick={onWhatsApp}
            className={`mt-5 ${MAIN}`}
          >
            <WhatsAppGlyph size={19} /> Abrir WhatsApp Web
          </a>
          <div className="mt-2.5 flex gap-2.5">
            {numberShown ? (
              <p className="flex min-h-12 flex-1 select-all items-center justify-center rounded-full bg-surface-muted px-3 font-sans text-base font-medium whitespace-nowrap text-ink">
                {displayPhone(phone)}
              </p>
            ) : (
              <button type="button" onClick={() => setNumberShown(true)} className={`flex-1 ${OUTLINE}`}>
                <Eye aria-hidden="true" className="h-[17px] w-[17px]" /> Ver número
              </button>
            )}
            <button type="button" onClick={copy} className={`flex-1 ${OUTLINE}`}>
              <Copy aria-hidden="true" className="h-[17px] w-[17px]" /> Copiar número
            </button>
          </div>
        </>
      )}
    </Modal>
  )
}
