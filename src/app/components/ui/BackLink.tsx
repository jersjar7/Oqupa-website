import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { FOCUS_RING, type DemoState } from './states'

type BackLinkProps = { children: ReactNode; demo?: Extract<DemoState, 'hover' | 'focus'> } & (
  | { to: string; onClick?: never }
  /** Inside a window: goes back a step without leaving the page (IA-02 "← Compartir"). */
  | { onClick: () => void; to?: never }
)

/** "← Mis propiedades": green, underlined on hover (UI-03, board b-w-sidebar). */
export default function BackLink({ to, onClick, children, demo }: BackLinkProps) {
  const className = `inline-flex items-center gap-1.5 rounded font-sans text-base font-medium text-secondary underline-offset-[3px] hover:underline data-[demo=hover]:underline ${FOCUS_RING}`
  const inner = (
    <>
      <ArrowLeft aria-hidden="true" className="h-[18px] w-[18px]" />
      {children}
    </>
  )
  if (to === undefined) {
    return (
      <button type="button" onClick={onClick} data-demo={demo} className={`cursor-pointer ${className}`}>
        {inner}
      </button>
    )
  }
  return (
    <Link to={to} data-demo={demo} className={className}>
      {inner}
    </Link>
  )
}
