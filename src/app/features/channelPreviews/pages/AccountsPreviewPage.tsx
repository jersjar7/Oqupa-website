// IA-17 — w-ch-assets: "Cuentas que podrás elegir", preview only ("Así será").
// A professional Instagram account would be selectable and a personal one not;
// the Facebook Page the administradora manages would be selectable for
// Messenger. The accounts shown are an example, marked as one: nothing reads
// anyone's real accounts. Nothing is chosen; Continuar is off.
import { Link } from 'react-router-dom'
import { useSetPageMeta } from '@/app/components/shell/pageMetaContext'
import { BackLink, Button, Card } from '@/app/components/ui'
import { FOCUS_RING } from '@/app/components/ui/states'
import { CHANNEL_PREVIEW_ROUTES, COPY } from '../channelPreviewWords'
import { ChannelChip, PAGE, PageTitle, PreviewGate, PreviewStrip, SoonBadge } from '../components/PreviewParts'

type Row = { eligible: boolean; name: string; sub: string }

function Group({ channel, name, rows, to }: { channel: 'instagram' | 'facebook'; name: string; rows: readonly Row[]; to: string }) {
  return (
    <Card className="min-w-0 flex-1" aria-label={name}>
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-2">
        <ChannelChip channel={channel} />
        <h2 className="min-w-0 font-serif text-h3 font-normal text-ink">{name}</h2>
        <span className="ml-auto rounded-full bg-surface-muted px-2.5 py-0.5 font-sans text-small text-ink-secondary">{COPY.example}</span>
      </div>
      <ul className="mt-3">
        {rows.map((r) => (
          <li key={r.name} aria-disabled="true" className="flex items-start gap-3 border-t border-border py-3">
            {/* An empty circle: nothing can be chosen yet. */}
            <span aria-hidden="true" className="mt-0.5 size-6 shrink-0 rounded-full bg-white inset-ring-2 inset-ring-separator opacity-60" />
            <div className="min-w-0">
              <p className="font-sans text-base font-medium text-ink-secondary">{r.name}</p>
              <p className="font-sans text-small text-ink-secondary">{r.sub}</p>
            </div>
          </li>
        ))}
      </ul>
      <Link
        to={to}
        className={`mt-2 inline-flex rounded font-sans text-base font-medium text-secondary underline-offset-[3px] hover:underline ${FOCUS_RING}`}
      >
        {COPY.seePermission(name)}
      </Link>
    </Card>
  )
}

export default function AccountsPreviewPage() {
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
      <BackLink to={CHANNEL_PREVIEW_ROUTES.instagram}>{COPY.igTitle}</BackLink>
      <PageTitle badge={<SoonBadge />}>{COPY.accountsTitle}</PageTitle>
      <div className="mt-5 flex flex-col gap-4 md:flex-row md:items-start">
        <Group channel="instagram" name={COPY.ig} rows={COPY.accounts.instagram} to={CHANNEL_PREVIEW_ROUTES.consentInstagram} />
        <Group channel="facebook" name={COPY.fb} rows={COPY.accounts.facebook} to={CHANNEL_PREVIEW_ROUTES.consentFacebook} />
      </div>
      <p className="mt-3 font-sans text-small text-ink-secondary">{COPY.exampleNote}</p>
      <div className="mt-5 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <PreviewStrip className="sm:max-w-[520px]" />
        <Button variant="main" disabled reason={COPY.cannotConnect} className="w-full sm:w-auto sm:min-w-[240px]">
          {COPY.continue}
        </Button>
      </div>
    </div>
  )
}
