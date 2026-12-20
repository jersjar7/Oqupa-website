// VAR-03 (concept m-w-share, W-L19) — Oqupa's own Compartir sheet at phone
// width: the listing, then four round choices — WhatsApp first, Mensaje (an
// sms: link, phones only), Copiar enlace, and Más, which opens the phone's own
// share sheet through the browser's Web Share where it exists.
import { useState } from 'react'
import { Copy, Ellipsis, MessageCircle } from 'lucide-react'
import Modal from '@/app/components/ui/Modal'
import { FOCUS_RING } from '@/app/components/ui/states'
import { AnalyticsLogger, type LinkShareMethod } from '@/lib/analytics'
import { WhatsAppGlyph } from '@/app/features/share/WhatsAppGlyph'
import { copyText, whatsAppShareUrl } from '@/app/features/share/shareKit'
import { listingShareLink } from '@/app/features/listings/detail/listingPageWords'
import { PHONE_LISTING_WORDS, shareChoices, smsShareUrl, type ShareChoiceId } from './phoneListing'

interface Props {
  isOpen: boolean
  onClose: () => void
  listingId: string
  operationType: string
  /** "Casa en Los Ejidos" */
  title: string
  /** "US$ 182,000" */
  price: string
  photoUrl: string | null
  origin?: string
}

const ROUND = 'flex size-[54px] items-center justify-center rounded-full'

function Choice({ id, label, children, onClick, href, on }: {
  id: ShareChoiceId; label: string; children: React.ReactNode; onClick?: () => void; href?: string; on?: boolean
}) {
  const inner = (
    <>
      <span className={`${ROUND} ${on ? 'bg-secondary text-white' : 'bg-green-soft text-secondary'}`}>{children}</span>
      <span className="whitespace-nowrap font-sans text-[13px] text-ink">{label}</span>
    </>
  )
  const cls = `flex w-[78px] flex-col items-center gap-[7px] rounded-xl no-underline ${FOCUS_RING}`
  return href
    ? <a data-share={id} href={href} onClick={onClick} target={id === 'whatsapp' ? '_blank' : undefined} rel={id === 'whatsapp' ? 'noopener noreferrer' : undefined} className={cls}>{inner}</a>
    : <button data-share={id} type="button" onClick={onClick} className={cls}>{inner}</button>
}

export default function PhoneShareSheet({ isOpen, onClose, listingId, operationType, title, price, photoUrl, origin = window.location.origin }: Props) {
  const [note, setNote] = useState<string | null>(null)
  const webShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function'
  const choices = shareChoices({ phone: true, webShare })
  const text = (dest: 'whatsapp' | 'copy') => `${title} · ${price}\n${listingShareLink(origin, listingId, dest)}`

  const close = () => { setNote(null); onClose() }
  const log = (how: LinkShareMethod) => AnalyticsLogger.shareListing(listingId, operationType, how)

  async function onCopy() {
    const ok = await copyText(listingShareLink(origin, listingId, 'copy'))
    setNote(ok ? PHONE_LISTING_WORDS.copied : PHONE_LISTING_WORDS.copyFailed)
    if (ok) log('clipboard')
  }

  async function onMore() {
    try {
      await navigator.share({ title: `${title} · Oqupa`, url: listingShareLink(origin, listingId, 'copy') })
      log('native')
      close()
    } catch (err) {
      if (!(err instanceof Error && err.name === 'AbortError')) setNote(PHONE_LISTING_WORDS.copyFailed)
    }
  }

  return (
    <Modal isOpen={isOpen} onClose={close} title={PHONE_LISTING_WORDS.share} placement="sheet" surface="white" grabber>
      <div className="flex items-center gap-3 rounded-2xl bg-surface-muted p-2.5">
        {photoUrl
          ? <img src={photoUrl} alt="" className="h-12 w-14 flex-none rounded-[10px] object-cover" />
          : <div className="h-12 w-14 flex-none rounded-[10px] bg-surface-strong" />}
        <div className="min-w-0 grow">
          <p className="truncate font-sans text-base font-medium text-ink">{title}</p>
          <p className="truncate font-sans text-sm text-ink-secondary">{price} · oqupa.com</p>
        </div>
      </div>
      <div className="mt-[18px] flex justify-between pb-1">
        {choices.map((c) => {
          if (c.id === 'whatsapp') return <Choice key={c.id} id={c.id} label={c.label} on href={whatsAppShareUrl(text('whatsapp'))} onClick={() => log('whatsapp')}><WhatsAppGlyph size={26} /></Choice>
          if (c.id === 'sms') return <Choice key={c.id} id={c.id} label={c.label} href={smsShareUrl(text('copy'))} onClick={() => log('sms')}><MessageCircle aria-hidden="true" className="h-[23px] w-[23px]" /></Choice>
          if (c.id === 'copy') return <Choice key={c.id} id={c.id} label={c.label} onClick={() => void onCopy()}><Copy aria-hidden="true" className="h-[23px] w-[23px]" /></Choice>
          return <Choice key={c.id} id={c.id} label={c.label} onClick={() => void onMore()}><Ellipsis aria-hidden="true" className="h-[23px] w-[23px]" /></Choice>
        })}
      </div>
      {note && <p role="status" className="mt-3 text-center font-sans text-sm text-ink">{note}</p>}
    </Modal>
  )
}
