// ASI-11 — the one consent (spec 06 §16.1, the app's step): what is shared,
// with which companies, the terms and ONE button, ACEPTO Y AUTORIZO. No
// checkbox: tapping the button that turns her on is the act (Jerson's
// clickwrap rule). «Ver términos» shows the AS-12 terms in the same window,
// with the server's provisional marker.
import { useState } from 'react'
import { CalendarDays, House, MessageCircle } from 'lucide-react'
import { Button, Modal } from '@/app/components/ui'
import DialogActions from '@/app/components/ui/DialogActions'
import { FOCUS_RING } from '@/app/components/ui/states'
import type { AsistenteTerms, TermsBlock } from '../setupService'
import { COPY } from '../setupWords'

const SHARE_ICONS = [MessageCircle, House, CalendarDays]

function Blocks({ blocks }: { blocks: TermsBlock[] }) {
  return (
    <>
      {blocks.map((b, i) => b.type === 'p'
        ? <p key={i} className="mt-2 text-[15px] leading-6 text-ink">{b.text}</p>
        : (
          <ul key={i} className="mt-2 list-disc space-y-1 pl-5 text-[15px] leading-6 text-ink">
            {b.items.map((t, j) => <li key={j}>{t}</li>)}
          </ul>
        ))}
    </>
  )
}

function Marker({ text }: { text: string }) {
  return <span className="inline-block rounded-full bg-yellow-soft px-2.5 py-0.5 font-sans text-xs font-medium uppercase tracking-[0.6px] text-ink">{text}</span>
}

export default function ConsentDialog({ open, terms, busy, error, onAccept, onClose }: {
  open: boolean
  terms: AsistenteTerms
  busy: boolean
  error: string | null
  onAccept: () => void
  onClose: () => void
}) {
  const [reading, setReading] = useState(false)
  const close = () => { setReading(false); onClose() }

  return (
    <Modal isOpen={open} onClose={close} title={reading ? terms.title || COPY.termsLink : COPY.consentTitle} placement="sheet">
      {reading ? (
        <div data-testid="terms" className="max-h-[60vh] overflow-y-auto pr-1 [overflow-wrap:anywhere]">
          {terms.marker && <Marker text={terms.marker} />}
          <Blocks blocks={terms.intro} />
          {terms.sections.map((s) => (
            <section key={s.heading} className="mt-5">
              <h3 className="font-serif text-lg font-normal text-ink">{s.heading}</h3>
              <Blocks blocks={s.blocks} />
            </section>
          ))}
          <DialogActions>
            <Button variant="ghost" onClick={() => setReading(false)}>{COPY.back}</Button>
          </DialogActions>
        </div>
      ) : (
        <>
          <p className="font-sans text-base text-ink-secondary">{COPY.sharesLead}</p>
          <ul className="mt-3 space-y-2.5">
            {COPY.shares.map((t, i) => {
              const Icon = SHARE_ICONS[i]!
              return (
                <li key={t} className="flex items-center gap-3 font-sans text-base text-ink">
                  <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-green-soft text-secondary">
                    <Icon className="size-[18px]" strokeWidth={2} />
                  </span>
                  {t}
                </li>
              )
            })}
          </ul>
          <p className="mt-5 font-sans text-base text-ink-secondary">{COPY.withLead}</p>
          <div className="mt-2 divide-y divide-border rounded-2xl border border-border bg-white">
            {COPY.companies.map(([name, what]) => (
              <div key={name} className="px-4 py-3">
                <p className="font-sans text-base font-medium text-ink">{name}</p>
                <p className="font-sans text-[15px] leading-5 text-ink-secondary">{what}</p>
              </div>
            ))}
          </div>
          <p className="mt-4 font-sans text-base text-ink">{COPY.onlyFor}</p>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
            <button
              type="button"
              onClick={() => setReading(true)}
              className={`-ml-1 inline-flex h-10 cursor-pointer items-center rounded-full px-1 font-sans text-[15px] font-medium text-secondary underline underline-offset-[3px] ${FOCUS_RING}`}
            >
              {COPY.termsLink}
            </button>
            {terms.marker && <Marker text={terms.marker} />}
          </div>
          {error && <p role="alert" className="mt-3 font-sans text-[15px] leading-5 text-error-strong">{error}</p>}
          <DialogActions>
            <Button variant="ghost" onClick={close} disabled={busy}>{COPY.notNow}</Button>
            <Button variant="main" isLoading={busy} onClick={onAccept}>{COPY.accept}</Button>
          </DialogActions>
        </>
      )}
    </Modal>
  )
}
