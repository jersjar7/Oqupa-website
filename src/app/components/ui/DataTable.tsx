import type { KeyboardEvent, MouseEvent, ReactNode } from 'react'

interface DataTableProps {
  columns: ReactNode[]
  children: ReactNode
  /** Names the table for screen readers. */
  label?: string
  className?: string
}

/**
 * The tables in Mis propiedades, Equipo and an agency's Propiedades (UI-03,
 * board b-w-table). A white card; on a narrow screen it scrolls sideways
 * inside the card, never the page.
 */
export function DataTable({ columns, children, label, className = '' }: DataTableProps) {
  return (
    // `relative`: an sr-only label inside (absolute) must be clipped by this
    // scroll box, or it widens the whole page on a phone and dialogs open off-screen.
    <div className={`relative w-full overflow-x-auto rounded-card bg-white shadow-card inset-ring-1 inset-ring-border/70 ${className}`}>
      <table aria-label={label} className="w-full min-w-[640px] border-collapse font-sans text-[14.5px] text-ink">
        <thead>
          <tr>
            {columns.map((c, i) => (
              <th
                key={i}
                scope="col"
                className="whitespace-nowrap border-b border-border px-3 py-3 text-left font-sans text-sm font-medium uppercase tracking-[0.6px] text-ink-secondary"
              >
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  )
}

interface DataRowProps {
  /** What the row is, for screen readers: "Casa en Castilla, US$ 85,000". */
  label: string
  /** Clicking the row (or Enter on it) opens the listing or person. */
  onOpen: () => void
  children: ReactNode
  demo?: 'hover' | 'focus'
}

const fromControl = (e: { target: EventTarget; currentTarget: EventTarget }) => {
  const hit = (e.target as HTMLElement).closest('button, a, input, select, textarea, [role="menu"], [role="menuitem"]')
  return !!hit && hit !== e.currentTarget && (e.currentTarget as HTMLElement).contains(hit)
}

/**
 * One listing or person. Hover tints the whole row (and the caller's main
 * button darkens with its own hover). Tab moves row by row with a green ring.
 * A status chip or ⋯ inside the row does its own thing.
 */
export function DataRow({ label, onOpen, children, demo }: DataRowProps) {
  return (
    <tr
      tabIndex={0}
      aria-label={label}
      data-demo={demo}
      onClick={(e: MouseEvent<HTMLTableRowElement>) => {
        // React bubbles events out of portals (a window opened from the row's
        // ⋯ menu) to the row; only clicks really on the row open it.
        if (!e.currentTarget.contains(e.target as Node)) return
        if (!fromControl(e)) onOpen()
      }}
      onKeyDown={(e: KeyboardEvent<HTMLTableRowElement>) => {
        if (e.key === 'Enter' && e.target === e.currentTarget) { e.preventDefault(); onOpen() }
      }}
      className="h-16 cursor-pointer border-b border-border outline-none transition-colors last:border-b-0 hover:bg-surface-muted data-[demo=hover]:bg-surface-muted focus-visible:inset-ring-2 focus-visible:inset-ring-secondary data-[demo=focus]:inset-ring-2 data-[demo=focus]:inset-ring-secondary [&>td]:px-3 [&>td]:align-middle"
    >
      {children}
    </tr>
  )
}

/** Four grey rows in the shape of real ones (photo, two lines, chip, number). */
export function TableLoadingRows({ columns, rows = 4 }: { columns: number; rows?: number }) {
  return (
    <>
      {Array.from({ length: rows }, (_, r) => (
        <tr key={r} data-skeleton-row="" aria-hidden="true" className="h-16 border-b border-border last:border-b-0">
          <td className="px-3">
            <span className="flex items-center gap-2.5">
              <span className="h-10 w-14 shrink-0 rounded-[8px] bg-surface-strong" />
              <span className="flex w-40 flex-col gap-1.5">
                <span className="h-3 w-[80%] rounded-md bg-surface-strong" />
                <span className="h-2.5 w-[55%] rounded-md bg-surface-strong opacity-60" />
              </span>
            </span>
          </td>
          {Array.from({ length: Math.max(0, columns - 1) }, (_, c) => (
            <td key={c} className="px-3">
              <span className={`block rounded-full bg-surface-strong ${c === 0 ? 'h-6 w-[110px]' : 'h-3 w-10 rounded-md'}`} />
            </td>
          ))}
        </tr>
      ))}
    </>
  )
}
