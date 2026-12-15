import { ChevronDown, ChevronUp } from 'lucide-react'
import Menu from '@/app/components/ui/Menu'
import { FOCUS_RING } from '@/app/components/ui/states'

/**
 * PUB-32 — a one-of-many filter chip of the team pages (the Registro's
 * «Todas las áreas», «Todas las personas», «Últimos 14 días»), drawn like the
 * period chip of Números (ui/PeriodMenu).
 */
export function OpsMenuChip<T extends string | number>({ label, value, options, onChange }: {
  label: string
  value: T
  options: readonly { value: T; label: string }[]
  onChange: (v: T) => void
}) {
  const current = options.find((o) => o.value === value)?.label ?? label
  return (
    <Menu
      label={label}
      align="left"
      className="w-full sm:w-auto"
      panelClassName="w-[240px]"
      entries={options.map((o) => ({
        id: String(o.value),
        label: o.label,
        checked: o.value === value,
        onSelect: () => { if (o.value !== value) onChange(o.value) },
      }))}
      renderTrigger={({ ref, open, ...t }) => (
        <button
          ref={ref}
          type="button"
          {...t}
          aria-label={`${label}: ${current}`}
          className={`inline-flex h-10 w-full max-w-full cursor-pointer items-center justify-between gap-1.5 sm:w-auto sm:justify-start whitespace-nowrap rounded-full bg-white px-3.5 font-sans text-[15px] font-medium text-ink hover:bg-surface-muted ${
            open ? 'inset-ring-2 inset-ring-secondary' : 'inset-ring-1 inset-ring-border'
          } ${FOCUS_RING}`}
        >
          <span className="truncate">{current}</span>
          {open ? <ChevronUp aria-hidden="true" className="h-4 w-4 shrink-0" /> : <ChevronDown aria-hidden="true" className="h-4 w-4 shrink-0" />}
        </button>
      )}
    />
  )
}
