// NEG-37 / batch 4 — the empty card of Grupos (w-groups-empty F40) and of a
// group with no listings (w-x-groupnums-nolistings F41): a white card, the
// green bubble, one serif line, one short line, one green action. Wider than
// the shared EmptyState, as drawn on a computer page.
import type { ReactNode } from 'react'

export default function GroupEmptyCard({ icon, title, line, action }: { icon: ReactNode; title: string; line: string; action: ReactNode }) {
  return (
    <section className="min-w-0 rounded-[20px] border border-border bg-white px-6 py-12 shadow-light sm:py-14">
      <div className="mx-auto flex max-w-[520px] flex-col items-center gap-2.5 text-center">
        <span aria-hidden="true" className="mb-2 flex size-[74px] items-center justify-center rounded-full bg-green-soft text-secondary">{icon}</span>
        <h2 className="font-serif text-[22px] font-normal leading-tight text-ink [text-wrap:balance]">{title}</h2>
        <p className="text-[15px] leading-[21px] text-ink-secondary">{line}</p>
        <div className="mt-2">{action}</div>
      </div>
    </section>
  )
}
