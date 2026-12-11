import type { ReactNode } from 'react'

/** Layout pieces shared by the /components page boards (staging only). */

export const noop = () => {}

export function Board({ id, title, sub, rules, children }: { id: string; title: string; sub: string; rules: string[]; children: ReactNode }) {
  return (
    <section id={id} className="mt-14 scroll-mt-6">
      <h2 className="font-serif text-h2 font-normal text-ink">{title}</h2>
      <p className="mt-1 max-w-[720px] text-body text-ink-secondary">{sub}</p>
      <div className="mt-5 flex flex-col gap-6">{children}</div>
      <div className="mt-6 flex flex-col gap-2 rounded-[18px] bg-white p-5 inset-ring-1 inset-ring-border">
        <p className="font-sans text-sm font-medium uppercase tracking-[0.6px] text-secondary">Reglas</p>
        <ul className="flex flex-col gap-2">
          {rules.map((r) => (
            <li key={r} className="flex gap-2.5 text-[15.5px] leading-[21px] text-ink">
              <span aria-hidden="true" className="mt-[7px] size-[7px] shrink-0 rounded-full bg-secondary" />
              <span>{r}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

export function Group({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <div>
      {title && <p className="mb-3 font-sans text-sm font-medium uppercase tracking-[0.6px] text-secondary">{title}</p>}
      {children}
    </div>
  )
}

export function Grid({ cols = 'sm:grid-cols-2 lg:grid-cols-4', children }: { cols?: string; children: ReactNode }) {
  return <div className={`grid grid-cols-1 gap-4 ${cols}`}>{children}</div>
}

export function Cell({ label, note, cream = false, minH = 'min-h-[96px]', align = 'items-center justify-center', testId, children }: {
  label: string; note?: string; cream?: boolean; minH?: string; align?: string; testId?: string; children: ReactNode
}) {
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <p className="font-sans text-sm font-medium uppercase tracking-[0.6px] text-ink-secondary">{label}</p>
      <div data-testid={testId} className={`relative flex ${align} ${minH} rounded-[18px] p-4 inset-ring-1 inset-ring-border ${cream ? 'bg-cream' : 'bg-white'}`}>
        {children}
      </div>
      {note && <p className="text-[15px] leading-5 text-ink-secondary">{note}</p>}
    </div>
  )
}

