import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { FOCUS_RING, type DemoState } from './states'

/** "← Mis propiedades": green, underlined on hover (UI-03, board b-w-sidebar). */
export default function BackLink({ to, children, demo }: { to: string; children: ReactNode; demo?: Extract<DemoState, 'hover' | 'focus'> }) {
  return (
    <Link
      to={to}
      data-demo={demo}
      className={`inline-flex items-center gap-1.5 rounded font-sans text-base font-medium text-secondary underline-offset-[3px] hover:underline data-[demo=hover]:underline ${FOCUS_RING}`}
    >
      <ArrowLeft aria-hidden="true" className="h-[18px] w-[18px]" />
      {children}
    </Link>
  )
}
