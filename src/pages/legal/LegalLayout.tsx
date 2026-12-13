import { useRef, type MouseEvent, type ReactNode } from 'react'
import { ChevronDown, List } from 'lucide-react'
import { useNavigate } from 'react-router-dom'

// The layout both legal pages share (DISC-16, concept screens w-x-terms,
// w-x-policy, m-w-terms, m-w-privacy-ios): one column at most 760 px wide,
// body in the deck's Legal style (Roboto Serif Light, Jerson 2026-11-28) at
// 16 px with 25 px lines, short Roboto Serif headings, and a
// collapsed "En esta página · N partes" index at the top that jumps to each
// part. Every section and sub-section carries an id, so /terms#reembolsos and
// /privacy#cookies land on it. Layout only: the words live in the pages and are
// pinned by LegalPages.sameText.test.tsx.

/** Links inside the legal text: brand green, which passes as text on cream. */
export const LINK = 'text-secondary underline underline-offset-2 hover:text-secondary-hover'

export function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section>
      <h2
        id={id}
        className="scroll-mt-24 font-serif text-[22px] font-normal leading-[28px] text-text-primary"
      >
        {title}
      </h2>
      {children}
    </section>
  )
}

export function H3({ id, children }: { id: string; children: ReactNode }) {
  return (
    <h3
      id={id}
      className="mt-6 scroll-mt-[88px] font-sans text-sm font-medium uppercase tracking-wide text-text-primary"
    >
      {children}
    </h3>
  )
}

export function P({ children }: { children: ReactNode }) {
  return <p className="mt-3">{children}</p>
}

export function UL({ children }: { children: ReactNode }) {
  return <ul className="mt-3 list-disc space-y-2 pl-6">{children}</ul>
}

/**
 * The collapsed index. Choosing a part closes it and goes there through the
 * router: the page's useScrollToHash then scrolls once the list has closed. A
 * native jump would be measured with the list still open and land short by
 * its height.
 */
function JumpList({ contents }: { contents: Array<[string, string]> }) {
  const ref = useRef<HTMLDetailsElement>(null)
  const navigate = useNavigate()
  const closeOnChoice = (e: MouseEvent) => {
    const a = (e.target as Element).closest('a')
    if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return
    e.preventDefault()
    if (ref.current) ref.current.open = false
    navigate({ hash: a.getAttribute('href')! }, { preventScrollReset: true })
  }
  return (
    <details
      ref={ref}
      data-legal-index
      className="group mt-6 rounded-2xl border border-border bg-white shadow-light"
    >
      <summary className="flex min-h-[48px] cursor-pointer list-none items-center gap-3 px-4 py-3 font-sans text-[15px] font-medium text-text-primary [&::-webkit-details-marker]:hidden">
        <List aria-hidden="true" className="h-[18px] w-[18px] shrink-0 text-secondary" strokeWidth={2} />
        <span className="grow">En esta página · {contents.length} partes</span>
        <ChevronDown
          aria-hidden="true"
          className="h-[18px] w-[18px] shrink-0 text-text-secondary transition-transform group-open:rotate-180"
        />
      </summary>
      <nav aria-label="En esta página" onClick={closeOnChoice} className="border-t border-border px-4 pb-3 pt-2">
        <ol className="list-decimal pl-6 md:columns-2 md:gap-8 font-sans text-[15px] leading-[22px] text-text-secondary">
          {contents.map(([id, label]) => (
            <li key={id} className="break-inside-avoid">
              <a
                href={`#${id}`}
                className="block py-[11px] text-text-primary hover:text-secondary hover:underline"
              >
                {label}
              </a>
            </li>
          ))}
        </ol>
      </nav>
    </details>
  )
}

export function LegalLayout({
  title,
  updated,
  contents,
  children,
}: {
  title: string
  /** The full "Última actualización: …" line, exactly as the page has it. */
  updated: ReactNode
  contents: Array<[string, string]>
  children: ReactNode
}) {
  return (
    <div className="mx-auto max-w-[760px] px-4 pt-32 pb-16 sm:px-6">
      <h1 className="font-serif text-[28px] font-normal leading-[34px] text-text-primary">{title}</h1>
      <p className="mt-2 font-serif text-sm font-light italic text-text-secondary">{updated}</p>
      <JumpList contents={contents} />
      <div
        data-legal-body
        className="mt-8 space-y-10 font-serif text-base font-light leading-[25px] text-text-primary [overflow-wrap:anywhere] [&_strong]:font-medium [&_code]:text-[0.875em]"
      >
        {children}
      </div>
    </div>
  )
}
