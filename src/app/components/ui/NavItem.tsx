import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Lock } from 'lucide-react'
import CountBadge from './CountBadge'
import { FOCUS_RING, type DemoState } from './states'

interface NavItemProps {
  /** `top`: a link across the top bar (pill). `side`: a Negocio side-menu row. */
  kind: 'top' | 'side'
  to: string
  label: string
  icon?: ReactNode
  current?: boolean
  /** New things behind the link; clears when the page is opened (the caller). */
  count?: number
  /** Side menu: a page the plan does not include — grey, with a lock. */
  locked?: boolean
  /** A locked page's click shows what the plan adds. */
  onLockedClick?: () => void
  demo?: Extract<DemoState, 'hover' | 'focus'>
}

/**
 * A link in the top bar or the Negocio side menu (UI-03, boards b-w-icon-nav
 * and b-w-sidebar). Hover only adds a soft background; the current page keeps
 * its soft-green tint. A count sits inside the link. Pages locked by the plan
 * stay visible, grey with a lock; pages a role can't use are simply not
 * rendered by the caller.
 */
export default function NavItem({ kind, to, label, icon, current = false, count = 0, locked = false, onLockedClick, demo }: NavItemProps) {
  const top = kind === 'top'
  const shape = top
    ? 'h-10 rounded-full px-3.5 text-[15px] gap-2'
    : 'h-11 w-full rounded-[12px] px-3 text-base gap-3'
  const tone = locked
    ? 'text-ink-tertiary hover:bg-surface-muted data-[demo=hover]:bg-surface-muted'
    : current
      ? top
        ? 'bg-green-soft text-secondary'
        : 'bg-green-soft text-green-d'
      : 'text-ink-secondary hover:bg-surface-muted hover:text-ink data-[demo=hover]:bg-surface-muted data-[demo=hover]:text-ink'
  const cls = `inline-flex cursor-pointer items-center whitespace-nowrap font-sans font-medium leading-none transition-colors ${shape} ${tone} ${FOCUS_RING}`
  const iconEl = icon && <span aria-hidden="true" className={`flex shrink-0 items-center ${top ? '*:size-[18px]' : '*:size-5'}`}>{icon}</span>

  if (locked) {
    return (
      <button type="button" data-demo={demo} onClick={onLockedClick} aria-label={`${label}, incluido en Oqupa Negocio`} className={`${cls} text-left`}>
        {iconEl}
        <span className="flex-1 truncate text-left">{label}</span>
        <Lock aria-hidden="true" className="h-4 w-4 shrink-0" />
      </button>
    )
  }

  return (
    <Link
      to={to}
      data-demo={demo}
      aria-current={current ? 'page' : undefined}
      aria-label={count > 0 ? `${label}, ${count} ${count === 1 ? 'nueva' : 'nuevas'}` : undefined}
      className={cls}
    >
      {iconEl}
      <span className={top ? '' : 'flex-1 truncate'}>{label}</span>
      <CountBadge count={count} />
    </Link>
  )
}
