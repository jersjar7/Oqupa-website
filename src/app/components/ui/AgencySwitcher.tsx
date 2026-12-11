import { ChevronsUpDown, Plus } from 'lucide-react'
import Menu, { type MenuEntry } from './Menu'
import Avatar from './Avatar'
import { FOCUS_RING, type DemoState } from './states'

export interface SwitcherAccount {
  id: string
  name: string
  /** "Administradora", "Personal · 1 propiedad". */
  role: string
  logoUrl?: string
  /** The person's own listings (round photo) rather than an agency (square logo). */
  personal?: boolean
}

interface AgencySwitcherProps {
  accounts: SwitcherAccount[]
  currentId: string
  onSwitch: (id: string) => void
  onCreateAgency?: () => void
  demo?: Extract<DemoState, 'hover' | 'focus'>
  defaultOpen?: boolean
  inline?: boolean
}

/**
 * The switch between an agency and the person's own listings, at the top of
 * the Negocio side menu (UI-03, board b-w-sidebar). Opens on click ("Trabajas
 * como"): each agency, the person's own listings, and Crear otra
 * inmobiliaria. Choosing one reloads the side menu in place (the caller).
 */
export default function AgencySwitcher({ accounts, currentId, onSwitch, onCreateAgency, demo, defaultOpen, inline }: AgencySwitcherProps) {
  const current = accounts.find((a) => a.id === currentId) ?? accounts[0]
  // No account to show or switch to (still loading, or none): draw nothing.
  if (!current) return null
  const entries: MenuEntry[] = [
    { kind: 'heading', id: 'h', label: 'Trabajas como' },
    ...accounts.map((a) => ({
      id: a.id,
      label: a.name,
      description: a.role,
      checked: a.id === currentId,
      icon: <Avatar name={a.name} photoUrl={a.logoUrl} size={36} square={!a.personal} />,
      onSelect: () => { if (a.id !== currentId) onSwitch(a.id) },
    })),
    ...(onCreateAgency
      ? [
          { kind: 'separator' as const, id: 'sep' },
          { id: 'create', label: 'Crear otra inmobiliaria', tone: 'accent' as const, icon: <Plus className="h-[18px] w-[18px]" />, onSelect: onCreateAgency },
        ]
      : []),
  ]
  return (
    <Menu
      label="Trabajas como"
      entries={entries}
      panelClassName="w-[min(320px,calc(100vw-32px))]"
      defaultOpen={defaultOpen}
      inline={inline}
      renderTrigger={({ ref, open, ...t }) => (
        <button
          ref={ref}
          type="button"
          data-demo={demo}
          {...t}
          className={`flex w-[240px] max-w-full cursor-pointer items-center gap-2.5 rounded-[16px] bg-surface-muted px-3 py-2.5 text-left transition-colors hover:bg-surface-strong data-[demo=hover]:bg-surface-strong ${
            open ? 'inset-ring-2 inset-ring-secondary' : ''
          } ${FOCUS_RING}`}
        >
          <Avatar name={current.name} photoUrl={current.logoUrl} size={38} square={!current.personal} />
          <span className="min-w-0 flex-1">
            <span className="block truncate font-sans text-base font-medium text-ink">{current.name}</span>
            <span className="block truncate text-[15px] leading-5 text-ink-secondary">{current.role}</span>
          </span>
          <ChevronsUpDown aria-hidden="true" className="h-[18px] w-[18px] shrink-0 text-ink-secondary" />
        </button>
      )}
    />
  )
}
