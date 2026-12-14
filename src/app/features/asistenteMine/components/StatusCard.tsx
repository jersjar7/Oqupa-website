// ASI-12 — her state in one card (board w-ai-mine): what she is doing now,
// one line, and the one action — Pausar while she works, Reanudar while he
// has paused her, nothing at the month's cap (she comes back by herself).
import { Pause, Play } from 'lucide-react'
import { Button } from '@/app/components/ui'
import { HerMark } from '@/app/features/asistenteSetup/components/parts'
import { COPY, type Status } from '../mineWords'

export default function StatusCard({ title, line, status, canResume, canPause, busy, onPause, onResume }: {
  title: string
  line: string | null
  status: Status
  /** He paused her (her switch or Pausar): REANUDAR. Not on vacation or switched off. */
  canResume: boolean
  /** AS-11: under his inmobiliaria's stop the card reads paused, yet his own Pausar stays while he has not paused her. */
  canPause?: boolean
  busy: boolean
  onPause: () => void
  onResume: () => void
}) {
  const action = (canPause ?? (status === 'active' || status === 'drafts'))
    ? (
      <Button variant="outline" size="sm" className="shrink-0" onClick={onPause} disabled={busy}>
        <Pause className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
        {COPY.pause}
      </Button>
    )
    : status === 'paused' && canResume
      ? (
        <Button variant="main" size="sm" className="shrink-0" onClick={onResume} disabled={busy} aria-busy={busy || undefined}>
          <Play className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
          {COPY.resume}
        </Button>
      )
      : null
  return (
    <section data-testid="asistente-status" aria-label={title} className="rounded-card bg-white p-5 shadow-card">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <div className="flex min-w-[200px] flex-1 items-center gap-4">
          <HerMark size={48} />
          <div className="min-w-0">
            <p className="font-sans text-[17px] font-medium leading-6 text-ink">{title}</p>
            {line && <p className="mt-0.5 font-sans text-[15px] leading-5 text-ink-secondary">{line}</p>}
          </div>
        </div>
        {action}
      </div>
    </section>
  )
}
