// Shared pieces of the four Canales previews (IA-17).
import type { ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import { Facebook, Info, Instagram } from 'lucide-react'
import { useCapabilitySwitchState } from '@/lib/capabilitySwitches'
import { PageSkeleton } from '@/app/components/ui'
import { BACK_HOME, CHANNEL_PREVIEWS_SWITCH, COPY } from '../channelPreviewWords'

export const PAGE = 'w-full max-w-5xl px-4 py-6 sm:px-6 sm:py-8'

/** Shows the page only while the switch is on; off sends the person home, loading shows a skeleton. */
export function PreviewGate({ children }: { children: ReactNode }) {
  const on = useCapabilitySwitchState(CHANNEL_PREVIEWS_SWITCH)
  if (on === 'loading') return <div className={PAGE}><PageSkeleton rows={3} /></div>
  if (!on) return <Navigate to={BACK_HOME.to} replace />
  return <>{children}</>
}

export function SoonBadge() {
  return (
    <span className="inline-flex items-center rounded-full bg-surface-muted px-3 py-1 font-sans text-label font-medium uppercase text-ink-secondary">
      {COPY.soon}
    </span>
  )
}

/** A plain line glyph in a soft green chip (no Instagram or Facebook logo, as on the boards). */
export function ChannelChip({ channel, size = 40 }: { channel: 'instagram' | 'facebook'; size?: number }) {
  const Icon = channel === 'instagram' ? Instagram : Facebook
  return (
    <span
      aria-hidden="true"
      className="inline-flex shrink-0 items-center justify-center rounded-xl bg-green-soft text-secondary"
      style={{ width: size, height: size }}
    >
      <Icon style={{ width: size * 0.55, height: size * 0.55 }} strokeWidth={1.8} />
    </span>
  )
}

/** "Así será. Todavía no se puede conectar." — the grey strip on every preview. */
export function PreviewStrip({ className = '' }: { className?: string }) {
  return (
    <p className={`flex items-start gap-2.5 rounded-xl bg-surface-muted px-3.5 py-2.5 font-sans text-small text-ink ${className}`}>
      <Info aria-hidden="true" className="mt-0.5 h-[18px] w-[18px] shrink-0 text-ink-secondary" />
      <span>{COPY.preview}</span>
    </p>
  )
}

export function PageTitle({ children, badge }: { children: ReactNode; badge?: ReactNode }) {
  return (
    <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
      <h1 className="font-serif text-[28px] font-normal leading-9 text-ink sm:text-[30px]">{children}</h1>
      {badge}
    </div>
  )
}
