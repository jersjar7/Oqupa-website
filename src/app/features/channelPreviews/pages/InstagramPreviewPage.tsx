// IA-17 — w-ch-ig: Instagram, "Próximamente". What will be needed, drawn so;
// nothing can be connected and nothing is promised. «Avísame cuando esté»
// records her interest (notificationPrefs.interest, as the app's IA-16) and
// promises no date.
import { Link } from 'react-router-dom'
import { Info } from 'lucide-react'
import { useSetPageMeta } from '@/app/components/shell/pageMetaContext'
import { BackLink, Card } from '@/app/components/ui'
import { FOCUS_RING } from '@/app/components/ui/states'
import { BACK_CANALES, CHANNEL_PREVIEW_ROUTES, COPY } from '../channelPreviewWords'
import NotifyMeButton from '../components/NotifyMeButton'
import { PAGE, PageTitle, PreviewGate, SoonBadge } from '../components/PreviewParts'

// A neutral mark on every line: these are what will be needed, never a check of the person's own account.
function Need({ title, sub }: { ok?: boolean; title: string; sub?: string }) {
  const Icon = Info
  return (
    <li className="flex items-start gap-3 border-t border-border py-3">
      <Icon aria-hidden="true" className="mt-0.5 h-[22px] w-[22px] shrink-0 text-ink-secondary" strokeWidth={2} />
      <div>
        <p className="font-sans text-base font-medium text-ink">{title}</p>
        {sub && <p className="font-sans text-small text-ink-secondary">{sub}</p>}
      </div>
    </li>
  )
}

export default function InstagramPreviewPage() {
  return (
    <PreviewGate>
      <Page />
    </PreviewGate>
  )
}

function Page() {
  useSetPageMeta({ title: COPY.sectionTitle })
  return (
    <div className={PAGE}>
      <BackLink to={BACK_CANALES.to}>{BACK_CANALES.label}</BackLink>
      <PageTitle badge={<SoonBadge />}>{COPY.igTitle}</PageTitle>
      <div className="mt-5 flex flex-col gap-4 lg:flex-row lg:items-start">
        <Card className="min-w-0 flex-1">
          <h2 className="font-serif text-h3 font-normal text-ink">{COPY.igHeading}</h2>
          <p className="mt-1.5 font-sans text-body text-ink">{COPY.igBody}</p>
          <ul className="mt-3">
            {COPY.igNeeds.map((n) => <Need key={n.title} {...n} />)}
            <Need title={COPY.cannotConnect} />
          </ul>
        </Card>
        <Card className="lg:w-[360px] lg:shrink-0">
          <h2 className="font-serif text-h3 font-normal text-ink">{COPY.notifyTitle}</h2>
          <NotifyMeButton channel="instagram" variant="main" className="mt-4" />
          <Link
            to={CHANNEL_PREVIEW_ROUTES.accounts}
            className={`mt-3 inline-flex h-[46px] w-full items-center justify-center rounded-full bg-white px-[22px] font-sans text-button-sm font-bold uppercase tracking-[1px] text-secondary inset-ring-[1.5px] inset-ring-secondary hover:bg-green-soft ${FOCUS_RING}`}
          >
            {COPY.howItWillBeLink}
          </Link>
        </Card>
      </div>
    </div>
  )
}
