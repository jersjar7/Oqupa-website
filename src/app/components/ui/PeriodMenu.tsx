import { ChevronDown, ChevronUp } from 'lucide-react'
import Menu from './Menu'
import { FOCUS_RING } from './states'

export type Period = '7d' | '30d' | '90d' | 'all'

export const PERIOD_LABELS: Record<Period, string> = {
  '7d': 'Últimos 7 días',
  '30d': 'Últimos 30 días',
  '90d': 'Últimos 90 días',
  all: 'Todo',
}

interface PeriodMenuProps {
  value: Period
  onChange: (p: Period) => void
  defaultOpen?: boolean
  inline?: boolean
}

/**
 * The menu that picks the period of a chart in Números and Analítica (UI-03,
 * board b-w-chart). The chip shows the period it holds; the open menu ticks
 * it. Esc closes without changing.
 */
export default function PeriodMenu({ value, onChange, defaultOpen, inline }: PeriodMenuProps) {
  return (
    <Menu
      label="Periodo"
      align="right"
      panelClassName="w-[220px]"
      defaultOpen={defaultOpen}
      inline={inline}
      entries={(Object.keys(PERIOD_LABELS) as Period[]).map((p) => ({
        id: p,
        label: PERIOD_LABELS[p],
        checked: p === value,
        onSelect: () => { if (p !== value) onChange(p) },
      }))}
      renderTrigger={({ ref, open, ...t }) => (
        <button
          ref={ref}
          type="button"
          {...t}
          className={`inline-flex h-10 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full bg-white px-3.5 font-sans text-[15px] font-medium text-ink hover:bg-surface-muted ${
            open ? 'inset-ring-2 inset-ring-secondary' : 'inset-ring-1 inset-ring-border'
          } ${FOCUS_RING}`}
        >
          {PERIOD_LABELS[value]}
          {open ? <ChevronUp aria-hidden="true" className="h-4 w-4" /> : <ChevronDown aria-hidden="true" className="h-4 w-4" />}
        </button>
      )}
    />
  )
}
