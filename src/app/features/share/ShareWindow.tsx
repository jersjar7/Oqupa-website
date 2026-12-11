// IA-02 — the COMPARTIR window, opened from Mis propiedades ⋯ (concept board
// w15: w-share-sheet, -copied, -wa, -estado, -ig, -fb, -images, -pdf).
//
// One window, several pages. The first page holds the listing, the message the
// person can edit, and the destinations, each saying what really happens from
// a website:
//   - WhatsApp: wa.me with the text written and no number; the person picks the chat.
//   - Estado de WhatsApp / Instagram historia: a website cannot fill either in,
//     so the 9:16 image is saved and uploaded from the phone.
//   - Facebook: its share window takes only the link, so the text is copied
//     first and pasted there — three steps.
//   - Copiar texto, Ficha en PDF (Descargar / Imprimir), Imágenes para redes.
// Everything comes from getShareKit (LST-06). The window replaces
// ShareFormatModal when the `shareKit` switch is on; with it off, the old one opens.
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { ChevronRight, Copy, Download, Facebook, FileText, Images, Instagram, Printer, QrCode } from 'lucide-react'
import Modal from '@/app/components/ui/Modal'
import Button from '@/app/components/ui/Button'
import BackLink from '@/app/components/ui/BackLink'
import { ToastView } from '@/app/components/ui/Toast'
import { InlineSpinner, FOCUS_RING } from '@/app/components/ui/states'
import { card as cardImage } from '@/lib/imageUrl'
import { getPriceSuffix } from '@/lib/formatters'
import { AnalyticsLogger } from '@/lib/analytics'
import { CURRENCY_SYMBOLS, PROPERTY_TYPE_LABELS } from '@/types/enums'
import type { Listing } from '@/types/listing'
import type { Property } from '@/types/property'
import {
  copyText,
  downloadFile,
  facebookShareUrl,
  fetchShareKit,
  fileNameFor,
  messageFor,
  printPdf,
  shareKitErrorMessage,
  whatsAppShareUrl,
  type ShareKit,
} from './shareKit'

type View = 'sheet' | 'whatsapp' | 'estado' | 'instagram' | 'facebook' | 'images' | 'pdf'

interface ShareWindowProps {
  isOpen: boolean
  onClose: () => void
  listing: Listing
  property: Property
}

type Load = { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; kit: ShareKit }

const TOAST_MS = 4000

export default function ShareWindow({ isOpen, onClose, listing, property }: ShareWindowProps) {
  const [load, setLoad] = useState<Load>({ status: 'loading' })
  const [view, setView] = useState<View>('sheet')
  const [text, setText] = useState('')
  const [toast, setToast] = useState<{ kind: 'done' | 'error'; message: string } | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [highlight, setHighlight] = useState<number | null>(null)
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const attempt = useRef(0)

  const loadKit = useCallback(() => {
    const mine = ++attempt.current
    setLoad({ status: 'loading' })
    fetchShareKit(listing.id).then(
      (kit) => {
        if (mine !== attempt.current) return
        setText(kit.destinations.copy.text)
        setLoad({ status: 'ready', kit })
      },
      (err) => {
        if (mine !== attempt.current) return
        setLoad({ status: 'error', message: shareKitErrorMessage(err) })
      },
    )
  }, [listing.id])

  // Each opening starts on the first page with a fresh kit (a changed price
  // draws new images on the server).
  useEffect(() => {
    if (!isOpen) {
      attempt.current++
      return
    }
    setView('sheet')
    setHighlight(null)
    setToast(null)
    loadKit()
  }, [isOpen, loadKit])

  useEffect(() => () => { if (toastTimer.current) clearTimeout(toastTimer.current) }, [])

  const showToast = (kind: 'done' | 'error', message: string) => {
    if (toastTimer.current) clearTimeout(toastTimer.current)
    setToast({ kind, message })
    toastTimer.current = setTimeout(() => setToast(null), TOAST_MS)
  }

  const copy = async (value: string) => {
    const ok = await copyText(value)
    showToast(ok ? 'done' : 'error', ok ? 'Texto copiado' : 'No se pudo copiar el texto.')
    return ok
  }

  const save = async (key: string, url: string, kind: string) => {
    setBusy(key)
    try {
      await downloadFile(url, fileNameFor(listing.id, kind, url))
    } finally {
      setBusy(null)
    }
  }

  const typeWord = PROPERTY_TYPE_LABELS[property.propertyType] ?? 'Propiedad'
  const distrito = property.location?.distrito?.trim() ?? ''
  const name = distrito ? `${typeWord} en ${distrito}` : typeWord
  const symbol = CURRENCY_SYMBOLS[listing.price.currency as keyof typeof CURRENCY_SYMBOLS] ?? listing.price.currency
  const suffix = getPriceSuffix(property.operationType, property.rentalDurationType)
  const price = `${symbol} ${listing.price.amount.toLocaleString('es-PE')}${suffix ? ` ${suffix}` : ''}`
  const photoRef = (listing.media?.photoKeys ?? listing.media?.propertyPhotoUrls ?? [])[0]
  const photo = photoRef ? cardImage(photoRef) : null
  const facts = { name, price, distrito, photo }

  const kit = load.status === 'ready' ? load.kit : null
  const back = <BackLink onClick={() => { setToast(null); setView('sheet') }}>Compartir</BackLink>

  let body: ReactNode
  if (!kit) {
    body = (
      <div className="flex flex-col gap-4">
        <ListingSummary {...facts} />
        {load.status === 'error' ? (
          <div role="alert" className="flex flex-col items-start gap-3 rounded-[14px] bg-surface-muted p-4">
            <p className="font-sans text-base text-ink">{load.message}</p>
            <Button variant="outline" size="sm" onClick={loadKit}>Reintentar</Button>
          </div>
        ) : (
          <div role="status" className="flex items-center gap-3 rounded-[14px] bg-surface-muted p-4 font-sans text-base text-ink">
            <InlineSpinner className="text-secondary" />
            Preparando tu mensaje y tus imágenes…
          </div>
        )}
      </div>
    )
  } else if (view === 'sheet') {
    const rows: { icon: ReactNode; title: string; sub: string; go: () => void }[] = [
      { icon: <WhatsAppGlyph />, title: 'WhatsApp', sub: 'Con tu mensaje y el enlace', go: () => setView('whatsapp') },
      { icon: <EstadoGlyph />, title: 'Estado de WhatsApp', sub: 'Guarda la imagen y súbela desde tu celular', go: () => setView('estado') },
      { icon: <Instagram aria-hidden="true" className="h-[22px] w-[22px]" strokeWidth={1.8} />, title: 'Instagram historia', sub: 'Guarda la imagen y súbela desde tu celular', go: () => setView('instagram') },
      { icon: <Facebook aria-hidden="true" className="h-[22px] w-[22px]" strokeWidth={1.8} />, title: 'Facebook', sub: 'Copia el texto y abre Facebook', go: () => setView('facebook') },
      {
        icon: <Copy aria-hidden="true" className="h-[22px] w-[22px]" strokeWidth={1.8} />,
        title: 'Copiar texto',
        sub: 'Mensaje y enlace',
        go: () => {
          setHighlight(4)
          void copy(messageFor('copy', text, kit)).then((ok) => {
            if (ok) AnalyticsLogger.shareListing(listing.id, property.operationType, 'clipboard')
          })
        },
      },
      { icon: <FileText aria-hidden="true" className="h-[22px] w-[22px]" strokeWidth={1.8} />, title: 'Ficha en PDF', sub: 'Para imprimir o enviar', go: () => setView('pdf') },
    ]
    body = (
      <div className="flex flex-col gap-5 md:flex-row md:items-start md:gap-6">
        <div className="flex flex-col md:w-[350px] md:flex-none">
          <ListingSummary {...facts} />
          <label htmlFor="share-message" className="sr-only">Mensaje</label>
          <textarea
            id="share-message"
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={7}
            className="mt-3 min-h-[180px] w-full resize-y rounded-[14px] bg-white px-4 py-3.5 font-sans text-[15px] leading-[22px] text-ink inset-ring-[1.5px] inset-ring-separator outline-none focus:inset-ring-2 focus:inset-ring-secondary"
          />
          <p className="mt-2.5 font-sans text-sm text-ink-secondary">Puedes cambiar el texto</p>
        </div>
        <div data-testid="share-destinations" className="flex min-w-0 grow flex-col">
          {rows.map((r, i) => (
            <DestinationRow key={r.title} icon={r.icon} title={r.title} sub={r.sub} onClick={r.go} selected={highlight === i} />
          ))}
          <div className="mx-3.5 my-1.5 h-px bg-border" />
          <DestinationRow
            icon={<Images aria-hidden="true" className="h-[22px] w-[22px]" strokeWidth={1.8} />}
            title="Imágenes para redes"
            sub="Historia, publicación y cuadrada"
            onClick={() => setView('images')}
          />
        </div>
      </div>
    )
  } else if (view === 'whatsapp') {
    const message = messageFor('whatsapp', text, kit)
    const headline = message.split('\n')[0]
    body = (
      <div className="flex flex-col">
        {back}
        <h3 className="mt-2 font-serif text-[22px] font-normal leading-7 text-ink">Enviar por WhatsApp</h3>
        <div className="mt-3.5 rounded-2xl bg-cream-strong p-4">
          <div className="ml-auto max-w-[380px] rounded-[14px_14px_4px_14px] bg-[color-mix(in_srgb,var(--color-green-soft)_70%,white)] p-1.5 shadow-light">
            <div className="overflow-hidden rounded-[10px] bg-white/60">
              {facts.photo && <img src={facts.photo} alt="" className="h-[120px] w-full object-cover" />}
              <div className="px-2.5 py-2">
                <p className="font-sans text-sm font-medium text-ink">{headline}</p>
                <p className="font-sans text-[12.5px] text-ink-secondary">oqupa.com</p>
              </div>
            </div>
            <p className="whitespace-pre-wrap break-words px-1.5 pt-1.5 pb-0.5 font-sans text-[14.5px] leading-5 text-ink">{message}</p>
          </div>
        </div>
        <p className="mt-2 font-sans text-sm text-ink-secondary">Así se verá. La tarjeta la arma WhatsApp con el enlace.</p>
        <Button
          variant="main"
          className="mt-[18px] w-full"
          onClick={() => {
            window.open(whatsAppShareUrl(message), '_blank', 'noopener')
            AnalyticsLogger.shareListing(listing.id, property.operationType, 'whatsapp')
          }}
        >
          <WhatsAppGlyph size={18} /> Abrir WhatsApp
        </Button>
        <p className="mt-2.5 text-center font-sans text-sm text-ink-secondary">
          Se abre WhatsApp con el mensaje listo. Tú eliges a quién se lo mandas.
        </p>
      </div>
    )
  } else if (view === 'estado' || view === 'instagram') {
    const estado = view === 'estado'
    const title = estado ? 'Estado de WhatsApp' : 'Instagram historia'
    const url = estado ? kit.images.estado.url : kit.images.story.url
    body = (
      <div className="flex flex-col">
        {back}
        <div className="mt-2.5 flex flex-col gap-5 sm:flex-row sm:items-start sm:gap-6">
          <KitImage src={url} alt={`Imagen para ${title}`} ratio="9 / 16" className="mx-auto w-[190px] sm:mx-0" />
          <div className="grow">
            <h3 className="font-serif text-[22px] font-normal leading-7 text-ink">{title}</h3>
            <Steps
              rows={[
                ['Guarda la imagen', 'La hacemos con tus fotos y los datos'],
                ['Súbela desde tu celular', 'Pásala a tu celular y ábrela desde ahí'],
                [estado ? 'En WhatsApp, Estado' : 'En Instagram, Historia', 'Elige la imagen y publícala'],
              ]}
            />
          </div>
        </div>
        <Button
          variant="main"
          className="mt-[18px] w-full"
          isLoading={busy === view}
          onClick={() => save(view, url, estado ? 'estado' : 'historia')}
        >
          <Download aria-hidden="true" className="h-[18px] w-[18px]" strokeWidth={2} /> Guardar imagen
        </Button>
      </div>
    )
  } else if (view === 'facebook') {
    const message = messageFor('facebook', text, kit)
    body = (
      <div className="flex flex-col">
        {back}
        <h3 className="mt-2 font-serif text-[22px] font-normal leading-7 text-ink">Compartir en Facebook</h3>
        <Steps
          rows={[
            ['Copia el texto', 'Facebook solo recibe el enlace, no el texto'],
            ['Abre Facebook', 'Se abre su ventana para compartir'],
            ['Pega el texto', 'Y publica'],
          ]}
        />
        <p className="mt-1.5 min-h-[140px] whitespace-pre-wrap break-words rounded-[14px] bg-white px-4 py-3.5 font-sans text-[14.5px] leading-[22px] text-ink inset-ring-[1.5px] inset-ring-separator">
          {message}
        </p>
        <div className="mt-[18px] flex flex-col gap-2.5 sm:flex-row">
          <Button variant="main" className="flex-1" onClick={() => { void copy(message) }}>
            <Copy aria-hidden="true" className="h-[18px] w-[18px]" strokeWidth={2} /> Copiar texto
          </Button>
          <Button
            variant="outline"
            className="flex-1"
            onClick={() => {
              // Copied again on the way out (before the new tab takes focus),
              // so the paste in Facebook never finds an empty clipboard.
              void copyText(message)
              window.open(facebookShareUrl(kit.destinations.facebook.link), '_blank', 'noopener')
              AnalyticsLogger.shareListing(listing.id, property.operationType, 'facebook')
            }}
          >
            <Facebook aria-hidden="true" className="h-[18px] w-[18px]" strokeWidth={2} /> Abrir Facebook
          </Button>
        </div>
      </div>
    )
  } else if (view === 'images') {
    const items: { kind: 'story' | 'post' | 'square'; title: string; sub: string; ratio: string; file: string }[] = [
      { kind: 'story', title: 'Historia', sub: 'Estado e historia · 9:16', ratio: '9 / 16', file: 'historia' },
      { kind: 'post', title: 'Publicación', sub: 'Feed · 4:5', ratio: '4 / 5', file: 'publicacion' },
      { kind: 'square', title: 'Cuadrada', sub: 'Mensajes · 1:1', ratio: '1 / 1', file: 'cuadrada' },
    ]
    body = (
      <div className="flex flex-col">
        {back}
        <h3 className="mt-2 font-serif text-[22px] font-normal leading-7 text-ink">Imágenes para redes</h3>
        <p className="mt-0.5 font-sans text-sm text-ink-secondary">Hechas con tus fotos y los datos de la propiedad.</p>
        <div className="mt-4 flex flex-col items-center gap-6 md:flex-row md:items-start md:justify-between md:gap-5">
          {items.map((it) => (
            <div key={it.kind} className="flex flex-col items-start gap-2">
              <KitImage src={kit.images[it.kind].url} alt={`Imagen ${it.title}`} ratio={it.ratio} className="h-[300px] md:h-[320px]" />
              <div>
                <p className="font-sans text-[15px] font-medium text-ink">{it.title}</p>
                <p className="font-sans text-sm text-ink-secondary">{it.sub}</p>
              </div>
              <Button
                variant="outline"
                size="sm"
                isLoading={busy === it.kind}
                onClick={() => save(it.kind, kit.images[it.kind].url, it.file)}
              >
                <Download aria-hidden="true" className="h-4 w-4" strokeWidth={2} /> Descargar
              </Button>
            </div>
          ))}
        </div>
      </div>
    )
  } else {
    body = (
      <div className="flex flex-col">
        {back}
        <div className="mt-2.5 flex flex-col gap-5 sm:flex-row sm:items-start sm:gap-6">
          <FichaPreview {...facts} />
          <div className="grow">
            <h3 className="font-serif text-[22px] font-normal leading-7 text-ink">Ficha en PDF</h3>
            <p className="mt-1.5 font-sans text-base text-ink">
              Una hoja con la foto, los datos y un código QR que lleva a la propiedad en Oqupa.
            </p>
            <div className="mt-[18px] flex flex-col gap-2.5">
              <Button variant="main" className="w-full" isLoading={busy === 'ficha'} onClick={() => save('ficha', kit.ficha.url, 'ficha')}>
                <Download aria-hidden="true" className="h-[18px] w-[18px]" strokeWidth={2} /> Descargar PDF
              </Button>
              <Button
                variant="outline"
                className="w-full"
                isLoading={busy === 'print'}
                onClick={async () => {
                  const phone = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches
                  setBusy('print')
                  try {
                    await printPdf(kit.ficha.url, { phone })
                  } finally {
                    setBusy(null)
                  }
                }}
              >
                <Printer aria-hidden="true" className="h-[18px] w-[18px]" strokeWidth={2} /> Imprimir
              </Button>
            </div>
          </div>
        </div>
      </div>
    )
  }

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={view === 'sheet' || !kit ? 'Compartir' : undefined} ariaLabel="Compartir" size="wide">
      <div data-share-window="" data-view={kit ? view : load.status}>
        {(view === 'sheet' || !kit) && <p className="-mt-3 mb-4 font-sans text-sm text-ink-secondary">{name}</p>}
        {body}
        {toast && (
          <div className="pointer-events-none sticky bottom-0 mt-4 flex justify-center" role="status" aria-live="polite">
            <ToastView kind={toast.kind} message={toast.message} className="pointer-events-auto" />
          </div>
        )}
      </div>
    </Modal>
  )
}

interface Facts { name: string; price: string; distrito: string; photo: string | null }

function ListingSummary({ name, price, distrito, photo }: Facts) {
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-surface-muted p-3">
      {photo ? (
        <img src={photo} alt="" className="h-[54px] w-16 flex-none rounded-[10px] object-cover" />
      ) : (
        <div className="h-[54px] w-16 flex-none rounded-[10px] bg-surface-strong" />
      )}
      <div className="min-w-0 grow">
        <p className="truncate font-sans text-base font-medium text-ink">{name}</p>
        <p className="truncate font-sans text-sm text-ink-secondary">{distrito ? `${price} · ${distrito}` : price}</p>
      </div>
    </div>
  )
}

function DestinationRow({ icon, title, sub, onClick, selected = false }: { icon: ReactNode; title: string; sub: string; onClick: () => void; selected?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex w-full cursor-pointer items-center gap-3.5 rounded-[14px] px-3.5 py-[11px] text-left transition-colors hover:bg-green-soft ${selected ? 'bg-green-soft' : ''} ${FOCUS_RING}`}
    >
      <span className={`flex h-10 w-10 flex-none items-center justify-center rounded-xl text-secondary ${selected ? 'bg-white' : 'bg-green-soft'}`}>
        {icon}
      </span>
      <span className="min-w-0 grow">
        <span className="block font-sans text-[15.5px] font-medium text-ink">{title}</span>
        <span className="block font-sans text-sm text-ink-secondary">{sub}</span>
      </span>
      <ChevronRight aria-hidden="true" className="h-5 w-5 flex-none text-ink-secondary" />
    </button>
  )
}

function Steps({ rows }: { rows: [string, string][] }) {
  return (
    <ol className="mt-3.5 flex flex-col">
      {rows.map(([t, s], i) => (
        <li key={t} className={`flex items-start gap-3 py-2.5 ${i ? 'border-t border-border' : ''}`}>
          <span aria-hidden="true" className="h-7 w-7 flex-none rounded-full bg-green-soft text-center font-sans text-sm font-medium leading-7 text-green-d">
            {i + 1}
          </span>
          <span className="grow">
            <span className="block font-sans text-[15.5px] font-medium text-ink">{t}</span>
            <span className="block font-sans text-sm text-ink-secondary">{s}</span>
          </span>
        </li>
      ))}
    </ol>
  )
}

/** A kit image at its own shape, with a quiet fill while it loads. */
function KitImage({ src, alt, ratio, className = '' }: { src: string; alt: string; ratio: string; className?: string }) {
  return (
    <img
      src={src}
      alt={alt}
      style={{ aspectRatio: ratio }}
      className={`flex-none rounded-lg bg-surface-muted object-cover shadow-[0_0_0_1px_var(--color-border)] ${className}`}
    />
  )
}

/** A small drawing of the ficha's page (the PDF itself is the server's). */
function FichaPreview({ name, price, photo }: Facts) {
  return (
    <div aria-hidden="true" className="relative mx-auto h-[340px] w-[240px] flex-none overflow-hidden rounded-md bg-white p-3.5 shadow-[0_6px_24px_rgba(0,0,0,.18),0_0_0_1px_var(--color-border)] sm:mx-0">
      {photo ? <img src={photo} alt="" className="h-[150px] w-full rounded-[5px] object-cover" /> : <div className="h-[150px] rounded-[5px] bg-surface-muted" />}
      <p className="mt-2.5 font-serif text-xl leading-tight font-normal text-secondary">{price}</p>
      <p className="mt-1 font-sans text-[11px] font-medium text-ink">{name}</p>
      <div className="absolute right-3.5 bottom-3.5 left-3.5 flex items-end gap-2">
        <p className="flex-1 font-sans text-[10px] leading-tight text-ink-secondary">Escanea para ver las fotos y escribir en Oqupa</p>
        <QrCode className="h-14 w-14 flex-none text-ink" strokeWidth={1.4} />
      </div>
    </div>
  )
}

function WhatsAppGlyph({ size = 22 }: { size?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="currentColor" className="flex-none">
      <path d="M17.47 14.38c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.03-.52-.07-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.21 3.08c.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.62.71.23 1.36.2 1.87.12.57-.08 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.41-.07-.13-.27-.2-.57-.35ZM12.05 21.5h-.01a9.4 9.4 0 0 1-4.8-1.31l-.34-.2-3.57.93.95-3.48-.22-.36a9.43 9.43 0 0 1-1.45-5.02c0-5.2 4.24-9.44 9.45-9.44a9.38 9.38 0 0 1 6.68 2.77 9.38 9.38 0 0 1 2.76 6.68c0 5.21-4.24 9.44-9.45 9.44Zm8.04-17.48A11.3 11.3 0 0 0 12.05.69C5.78.69.68 5.79.68 12.06c0 2 .52 3.96 1.52 5.68L.58 23.62l6.02-1.58a11.33 11.33 0 0 0 5.44 1.39h.01c6.27 0 11.37-5.1 11.37-11.37 0-3.04-1.18-5.9-3.33-8.04Z" />
    </svg>
  )
}

/** Estado: a dashed ring around the WhatsApp mark, as the board draws it. */
function EstadoGlyph() {
  return (
    <span className="relative inline-flex">
      <svg aria-hidden="true" width={24} height={24} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round">
        <circle cx="12" cy="12" r="10" strokeDasharray="3.2 2.6" />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center"><WhatsAppGlyph size={11} /></span>
    </span>
  )
}
