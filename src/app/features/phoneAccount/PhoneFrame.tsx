// VAR-04 — the frame of an account page at phone width (concept L43, L49, L84,
// L85, L91): a full page on the cream, never a window. Either a top bar with
// ← (or ×) at the left, the title in the middle and «Paso n de 3» at the right
// with the step bar under it, or — `bare` — no bar at all, the logo heading the
// page (L43). `tabs` adds the app's five tabs with none lit (a flow has none).
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, X } from 'lucide-react'
import PublicTabBar from '@/app/components/shell/PublicTabBar'
import logo from '@/assets/images/Oqupa_FullLogo_multicolor.webp'

export interface PhoneFrameProps {
  /** Names the page for screen readers (the title may be absent in a bare page). */
  ariaLabel: string
  title?: string
  /** ← at the left. Without it, `onClose` draws a × there. */
  onBack?: () => void
  onClose?: () => void
  step?: { n: number; total: number }
  /** No top bar: the logo heads the page. */
  bare?: boolean
  tabs?: boolean
  children: ReactNode
}

export default function PhoneFrame({ ariaLabel, title, onBack, onClose, step, bare = false, tabs = false, children }: PhoneFrameProps) {
  const lead = 'flex h-10 w-10 items-center justify-center rounded-lg text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-secondary'
  return (
    <div
      role="main"
      aria-label={ariaLabel}
      data-phone-account-page=""
      className="flex min-h-dvh flex-col bg-cream text-ink"
    >
      {bare ? (
        <div className="px-5 pt-5">
          <Link to="/" aria-label="Oqupa, inicio" className="inline-block rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-secondary">
            <img src={logo} alt="Oqupa" className="h-8 w-auto" />
          </Link>
        </div>
      ) : (
        <header className="px-5 pt-3">
          <div className="grid grid-cols-[2.5rem_1fr_auto] items-center gap-2">
            {onBack ? (
              <button type="button" onClick={onBack} aria-label="Atrás" className={`-ml-2 ${lead}`}><ArrowLeft className="h-6 w-6" /></button>
            ) : onClose ? (
              <button type="button" onClick={onClose} aria-label="Cerrar" className={`-ml-2 ${lead}`}><X className="h-6 w-6" /></button>
            ) : <span />}
            <span className="text-center font-sans text-base font-medium text-ink">{title}</span>
            {step ? (
              <span className="font-sans text-[15px] leading-5 text-ink-secondary">{`Paso ${step.n} de ${step.total}`}</span>
            ) : <span />}
          </div>
          {step && (
            <div
              role="progressbar"
              aria-label={`${title ?? ariaLabel}: paso ${step.n} de ${step.total}`}
              aria-valuemin={1}
              aria-valuemax={step.total}
              aria-valuenow={step.n}
              aria-valuetext={`Paso ${step.n} de ${step.total}`}
              className="mt-3 flex gap-1.5"
            >
              {Array.from({ length: step.total }, (_, i) => i + 1).map((n) => (
                <i key={n} data-on={n <= step.n ? '' : undefined} className={`h-[5px] flex-1 rounded-[3px] ${n <= step.n ? 'bg-secondary' : 'bg-surface-strong'}`} />
              ))}
            </div>
          )}
        </header>
      )}
      <div className={`mx-auto flex w-full max-w-[480px] flex-1 flex-col px-5 pt-5 ${tabs ? 'pb-[calc(78px+env(safe-area-inset-bottom,0px))] md:pb-8' : 'pb-[calc(1rem+env(safe-area-inset-bottom,0px))]'}`}>
        {children}
      </div>
      {tabs && <PublicTabBar />}
    </div>
  )
}
