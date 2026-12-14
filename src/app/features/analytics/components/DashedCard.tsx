import type { ReactNode } from 'react'

/**
 * NEG-06 (board w-an-empty) — a part with too little to show: a dashed card
 * with its title, "Necesitamos más datos." and one line of what is missing.
 * Never a made-up number.
 */
export default function DashedCard({ title, icon, line, testId, className = '' }: {
  title: string
  icon: ReactNode
  /** What it needs, in one line. */
  line?: string
  testId?: string
  className?: string
}) {
  return (
    <section
      data-testid={testId}
      data-dashed=""
      className={`flex min-w-0 flex-col items-center rounded-[20px] border-2 border-dashed border-border px-5 py-10 text-center ${className}`}
    >
      <span aria-hidden="true" className="flex h-14 w-14 items-center justify-center rounded-full bg-surface-muted text-ink-secondary">{icon}</span>
      <h2 className="mt-4 font-serif text-[22px] font-normal leading-tight text-ink">{title}</h2>
      <p role="note" className="mt-2 max-w-[300px] text-[15px] text-ink-secondary">
        Necesitamos más datos.
        {line && <span className="mt-1 block text-sm text-ink-tertiary">{line}</span>}
      </p>
    </section>
  )
}
