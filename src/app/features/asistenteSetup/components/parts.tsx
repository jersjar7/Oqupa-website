// ASI-11 — small pieces shared by the set-up's steps.
import type { ReactNode } from 'react'
import { Check, CircleAlert, Sparkles } from 'lucide-react'
import { StepHeader } from '@/app/components/ui'
import { COPY, stepLine } from '../setupWords'

/** «Configurar tu asistente» + «Paso n de N · nombre» and the bars; done steps go back. */
export function SetupHeader({ n, total, name, onStep }: { n: number; total: number; name: string; onStep?: (n: number) => void }) {
  return (
    <div className="mb-6">
      <StepHeader current={n} total={total} title={COPY.flowTitle} onStep={onStep} />
      <p className="sr-only">{stepLine(n, total, name)}</p>
    </div>
  )
}

export function Heading({ children }: { children: ReactNode }) {
  return <h1 tabIndex={-1} className="outline-none font-serif text-[28px] font-normal leading-[34px] text-ink [text-wrap:balance] sm:text-[34px] sm:leading-[42px]">{children}</h1>
}

export function Lead({ children }: { children: ReactNode }) {
  return <p className="mt-2 max-w-[560px] font-sans text-base leading-6 text-ink-secondary">{children}</p>
}

/** A done or failed state, as the app's status card: a mark, a title, one line. */
export function StatusCard({ ok, title, line, children }: { ok: boolean; title: string; line?: string | null; children?: ReactNode }) {
  return (
    <div role={ok ? 'status' : 'alert'} className="mt-6 max-w-[560px] rounded-2xl border border-border bg-white p-5 shadow-light">
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className={`flex size-9 shrink-0 items-center justify-center rounded-full ${ok ? 'bg-green-soft text-secondary' : 'bg-red-soft text-error-strong'}`}
        >
          {ok ? <Check className="size-5" strokeWidth={2.4} /> : <CircleAlert className="size-5" strokeWidth={2.2} />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-sans text-base font-medium text-ink">{title}</p>
          {line && <p className="mt-0.5 break-words font-sans text-[15px] leading-5 text-ink-secondary">{line}</p>}
          {children}
        </div>
      </div>
    </div>
  )
}

/** Her mark: the sparkles on soft green (the app's AI avatar). */
export function HerMark({ size = 36 }: { size?: number }) {
  return (
    <span aria-hidden="true" style={{ width: size, height: size }} className="flex shrink-0 items-center justify-center rounded-full bg-green-soft text-secondary">
      <Sparkles style={{ width: size * 0.5, height: size * 0.5 }} strokeWidth={2} />
    </span>
  )
}

/**
 * A buyer's chat on a phone, drawn simply: what the buyer wrote, then her
 * message, labelled ASISTENTE. Illustration only (aria-hidden copy is read
 * once, as a figure).
 */
export function PhoneChat({ buyer, her, label }: { buyer: string; her: string; label: string }) {
  return (
    <figure aria-label={label} className="mx-auto w-full max-w-[340px] rounded-[36px] bg-ink p-2.5 shadow-card">
      <div className="overflow-hidden rounded-[28px] bg-cream">
        <div className="flex items-center gap-2.5 border-b border-border bg-white px-4 py-3">
          <span aria-hidden="true" className="flex size-8 items-center justify-center rounded-full bg-surface-muted font-sans text-xs font-medium text-ink-secondary">LP</span>
          <span className="font-sans text-[15px] font-medium text-ink">Luis Paz</span>
        </div>
        <div className="flex min-h-[260px] flex-col gap-2 px-3 py-4">
          <p className="max-w-[85%] self-start rounded-2xl rounded-tl-md bg-white px-3.5 py-2.5 font-sans text-[15px] leading-5 text-ink inset-ring-1 inset-ring-border">{buyer}</p>
          <span className="mt-1 inline-flex items-center gap-1 self-end font-sans text-xs font-medium uppercase tracking-[0.6px] text-secondary">
            <Sparkles aria-hidden="true" className="size-3.5" strokeWidth={2} />Asistente
          </span>
          <p data-testid="first-message" className="max-w-[88%] self-end rounded-2xl rounded-tr-md bg-green-soft px-3.5 py-2.5 font-sans text-[15px] leading-5 text-ink">{her}</p>
        </div>
      </div>
    </figure>
  )
}
