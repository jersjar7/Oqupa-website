import type { ReactNode } from 'react'
import { Heart, House, Lock, Map, Search, WifiOff } from 'lucide-react'
import Button from './Button'
import { useDelayedFlag } from './states'

const ICONS = { heart: Heart, house: House, lock: Lock, map: Map, search: Search, offline: WifiOff }

type EmptyAction = { onClick: () => void; icon?: ReactNode } & (
  | { label: string; variant?: 'main' | 'outline' }
  | { label: 'Publicar' | 'PUBLICAR'; variant: 'publish' }
)

/** Orange is for PUBLICAR only: any other label falls back to green. */
const actionVariant = (a: EmptyAction): 'main' | 'outline' | 'publish' =>
  a.variant === 'publish' ? (/^publicar$/i.test(a.label.trim()) ? 'publish' : 'main') : a.variant ?? 'main'

interface EmptyStateProps {
  icon: keyof typeof ICONS | ReactNode
  title: string
  /** At most one short line. */
  line?: string
  /** Exactly one action. Orange (`publish`) only for "Publicar" (ADR-038). */
  action?: EmptyAction
  /** `green` for empty pages, `muted` for failed or locked ones. */
  tone?: 'green' | 'muted'
  /** h1 when the state is the whole page (the owner report), else h2. */
  titleAs?: 'h1' | 'h2'
  className?: string
}

/**
 * What a page or panel shows when there is nothing yet, or it cannot load
 * (UI-03, boards b-w-empty-loading and b-w-table): one title, at most one
 * short line, one action. Old links to closed listings lead to the zone,
 * never to a dead end (the caller's action).
 */
export default function EmptyState({ icon, title, line, action, tone = 'green', titleAs: Title = 'h2', className = '' }: EmptyStateProps) {
  const Icon = typeof icon === 'string' && icon in ICONS ? ICONS[icon as keyof typeof ICONS] : null
  return (
    <div className={`flex flex-col items-center gap-2 text-center ${className}`}>
      <span
        aria-hidden="true"
        className={`mb-1.5 flex size-[60px] items-center justify-center rounded-full ${tone === 'green' ? 'bg-green-soft text-secondary' : 'bg-surface-muted text-ink-secondary'}`}
      >
        {Icon ? <Icon className="h-[26px] w-[26px]" strokeWidth={2} /> : (icon as ReactNode)}
      </span>
      <Title className="max-w-[300px] font-serif text-[19px] font-normal leading-[25px] text-ink [text-wrap:balance]">{title}</Title>
      {line && <p className="max-w-[290px] text-[15px] leading-5 text-ink-secondary">{line}</p>}
      {action && (
        <Button variant={actionVariant(action)} className="mt-1" onClick={action.onClick}>
          {action.icon}
          {action.label}
        </Button>
      )}
    </div>
  )
}

/**
 * A page loading: grey shapes the size of the real content, only after
 * 300 ms (none if it loads sooner). Never a spinner in the middle.
 */
/**
 * The shared skeleton fill (Jerson, 2026-12-24): a soft light band sweeps left to right across the grey block (surface-muted → white →
 * surface-muted, the `shimmer` keyframe in index.css). With reduced motion the block is a plain, still surface-muted fill.
 */
export const SHIMMER =
  'bg-surface-muted bg-[linear-gradient(90deg,var(--color-surface-muted)_0%,var(--color-white)_50%,var(--color-surface-muted)_100%)] bg-[length:200%_100%] motion-safe:animate-shimmer motion-reduce:animate-none motion-reduce:bg-none'

/** One shimmering skeleton block; size and corners come from `className`. */
export function SkeletonBlock({ className = '', as: Tag = 'span', ...rest }: { className?: string; as?: 'span' | 'div' | 'li' } & Record<`data-${string}`, string>) {
  return <Tag aria-hidden="true" data-shimmer="" className={`block ${SHIMMER} ${className}`} {...rest} />
}

export function PageSkeleton({ rows = 2, className = '' }: { rows?: number; className?: string }) {
  const show = useDelayedFlag(true)
  return (
    <div role="status" aria-busy="true" aria-label="Cargando" className={`w-full ${className}`}>
      {show && (
        <div data-skeleton="" aria-hidden="true" className="flex w-full flex-col gap-2.5">
          {Array.from({ length: rows }, (_, i) => (
            <div key={i} className="flex items-center gap-2.5 rounded-[14px] bg-white p-2.5">
              <SkeletonBlock className="h-[62px] w-[84px] shrink-0 rounded-[10px]" />
              <span className="flex flex-1 flex-col gap-2">
                <SkeletonBlock className="h-3.5 w-[55%] rounded-md" />
                <SkeletonBlock className="h-2.5 w-[80%] rounded-md opacity-60" />
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
