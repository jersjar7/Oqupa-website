// NEG-32 (H2, H4) — the grey card on top of a page when her Negocio plan ended: the pause icon, what happened, RENOVAR NEGOCIO.
import { CirclePause } from 'lucide-react'
import RenovarLink from './RenovarLink'

export default function LapsedBanner({ title, line, testId = 'lapsed-banner' }: { title: string; line: string; testId?: string }) {
  return (
    <section aria-labelledby="lapsed-title" className="mb-5 flex flex-wrap items-center gap-x-3.5 gap-y-3 rounded-[20px] bg-surface-muted px-4 py-4 sm:flex-nowrap sm:px-5" data-testid={testId}>
      <CirclePause aria-hidden="true" className="h-[26px] w-[26px] shrink-0 self-start text-ink sm:self-center" strokeWidth={1.75} />
      <div className="min-w-0 flex-1 basis-60">
        <h2 id="lapsed-title" className="font-sans text-base font-medium text-ink">{title}</h2>
        <p className="mt-0.5 text-[15px] leading-[21px] text-ink">{line}</p>
      </div>
      <RenovarLink className="max-sm:w-full" />
    </section>
  )
}
