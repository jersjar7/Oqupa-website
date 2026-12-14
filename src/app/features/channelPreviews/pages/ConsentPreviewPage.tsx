// IA-17 — w-ch-consent (Instagram) and w-ch-consent-fb (Facebook): the
// channel's consent window, preview only. Same pattern as the WhatsApp sheet
// before Meta's screen (IA-10): what la asistente will and will not do, and no
// checkbox — the one acceptance is at sign-up (Jerson's clickwrap rule, spec 06
// §16.1), so the board's «Aceptación expresa» box is dropped. Continuar con
// Meta is off and no Meta window is promised or opened; «Avísame cuando esté»
// records interest in this channel. It sits over the accounts
// preview, as on the board.
import { useNavigate } from 'react-router-dom'
import { Check, X } from 'lucide-react'
import { useSetPageMeta } from '@/app/components/shell/pageMetaContext'
import { Button, Modal } from '@/app/components/ui'
import { CHANNEL_PREVIEW_ROUTES, COPY } from '../channelPreviewWords'
import { PreviewGate, PreviewStrip, SoonBadge } from '../components/PreviewParts'
import NotifyMeButton from '../components/NotifyMeButton'
import AccountsPreviewPage from './AccountsPreviewPage'

type Channel = 'instagram' | 'facebook'

function Lines({ title, items, can }: { title: string; items: readonly string[]; can: boolean }) {
  const Icon = can ? Check : X
  return (
    <div className="min-w-0 flex-1">
      <p className={`font-sans text-label font-medium uppercase ${can ? 'text-secondary' : 'text-ink-secondary'}`}>{title}</p>
      <ul className="mt-2 flex flex-col gap-2">
        {items.map((t) => (
          <li key={t} className="flex items-start gap-2">
            <Icon aria-hidden="true" className={`mt-0.5 h-[18px] w-[18px] shrink-0 ${can ? 'text-secondary' : 'text-ink-secondary'}`} strokeWidth={2.4} />
            <span className="font-sans text-[15px] leading-[21px] text-ink">{t}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

export default function ConsentPreviewPage({ channel }: { channel: Channel }) {
  return (
    <PreviewGate>
      <Page channel={channel} />
    </PreviewGate>
  )
}

function Page({ channel }: { channel: Channel }) {
  const navigate = useNavigate()
  const name = channel === 'instagram' ? COPY.ig : COPY.fb
  const words = COPY.consent[channel]
  const close = () => navigate(CHANNEL_PREVIEW_ROUTES.accounts)
  useSetPageMeta({ title: COPY.sectionTitle })
  return (
    <>
      <AccountsPreviewUnder />
      <Modal isOpen onClose={close} title={COPY.consentTitle(name)} size="wide">
        <div className="-mt-2 mb-3 flex flex-wrap items-center gap-2.5">
          <span className="font-sans text-label font-medium uppercase text-ink-secondary">{COPY.consentLabel}</span>
          <SoonBadge />
        </div>
        <div className="flex flex-col gap-5 sm:flex-row sm:gap-6">
          <Lines title={COPY.canTitle} items={words.can} can />
          <Lines title={COPY.cannotTitle} items={words.cannot} can={false} />
        </div>
        <PreviewStrip className="mt-5" />
        {/* Design review r1: the order of the phone's sheet — CONTINUAR (off), AVÍSAME, VOLVER; side by side from sm. The
            strip above already says it cannot be connected, so the off button carries no second line. */}
        <Button variant="main" disabled className="mt-4 w-full">{COPY.continueMeta}</Button>
        <div className="mt-3 flex flex-col-reverse gap-3 sm:flex-row sm:items-start">
          <Button variant="ghost" className="w-full sm:flex-1" onClick={close}>{COPY.back}</Button>
          <NotifyMeButton channel={channel} size="md" className="w-full sm:flex-1" />
        </div>
      </Modal>
    </>
  )
}

/** The accounts preview behind the window. It has its own gate; the switch is already on here. */
function AccountsPreviewUnder() {
  return <div aria-hidden="true" inert><AccountsPreviewPage /></div>
}
