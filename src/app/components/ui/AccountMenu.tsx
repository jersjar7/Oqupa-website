import type { ReactNode } from 'react'
import { LogOut } from 'lucide-react'
import Menu, { type MenuEntry } from './Menu'
import Avatar from './Avatar'
import { FOCUS_RING, type DemoState } from './states'

export interface AccountMenuLink {
  id: string
  label: string
  icon?: ReactNode
  /** e.g. how many listings; shown grey on the right. */
  count?: number
  onSelect: () => void
}

interface AccountMenuProps {
  person: { name: string; subtitle?: string; photoUrl?: string }
  /** The six pages (Mis propiedades, Pagos, Notificaciones, …). */
  pages: AccountMenuLink[]
  /** "¿Trabajas en bienes raíces?" links (Soy asesor, Oqupa Negocio…). */
  workLinks?: AccountMenuLink[]
  onSignOut: () => void
  /** /components page only. */
  demo?: Extract<DemoState, 'hover' | 'focus'>
  defaultOpen?: boolean
  demoHoverId?: string
  demoFocusId?: string
  inline?: boolean
}

/**
 * The menu behind the profile photo (UI-03, board b-w-icon-nav). The same as
 * the app's Tu menú: the person, the pages, the two work links, then Cerrar
 * sesión last. Opens on click, not on hover.
 */
export default function AccountMenu({
  person, pages, workLinks = [], onSignOut, demo, defaultOpen, demoHoverId, demoFocusId, inline,
}: AccountMenuProps) {
  const entries: MenuEntry[] = [
    ...pages.map((p) => ({
      id: p.id, label: p.label, icon: p.icon, onSelect: p.onSelect,
      trailing: p.count != null ? String(p.count) : undefined,
    })),
    ...(workLinks.length
      ? [
          { kind: 'separator' as const, id: 'sep-work' },
          { kind: 'heading' as const, id: 'h-work', label: '¿Trabajas en bienes raíces?' },
          ...workLinks.map((w) => ({ id: w.id, label: w.label, icon: w.icon, onSelect: w.onSelect, tone: 'accent' as const })),
        ]
      : []),
    { kind: 'separator', id: 'sep-out' },
    { id: 'signout', label: 'Cerrar sesión', icon: <LogOut className="h-[19px] w-[19px]" />, tone: 'quiet', onSelect: onSignOut },
  ]

  return (
    <Menu
      label={`Menú de ${person.name}`}
      entries={entries}
      align="right"
      panelClassName="w-[min(350px,calc(100vw-32px))]"
      defaultOpen={defaultOpen}
      demoHoverId={demoHoverId}
      demoFocusId={demoFocusId}
      inline={inline}
      header={
        <>
          <div className="flex items-center gap-3 px-2.5 py-2">
            <Avatar name={person.name} photoUrl={person.photoUrl} size={38} />
            <div className="min-w-0">
              <div className="truncate font-sans text-base font-medium text-ink">{person.name}</div>
              {person.subtitle && <div className="line-clamp-2 break-words text-[15px] leading-5 text-ink-secondary">{person.subtitle}</div>}
            </div>
          </div>
          <div role="separator" className="mx-2 my-1 h-px bg-border" />
        </>
      }
      renderTrigger={({ ref, open: _open, ...t }) => (
        <button
          ref={ref}
          type="button"
          aria-label={`Menú de ${person.name}`}
          data-demo={demo}
          {...t}
          className={`flex cursor-pointer rounded-full transition-shadow hover:shadow-[0_0_0_3px_var(--color-green-soft2)] data-[demo=hover]:shadow-[0_0_0_3px_var(--color-green-soft2)] ${FOCUS_RING}`}
        >
          <Avatar name={person.name} photoUrl={person.photoUrl} size={44} />
        </button>
      )}
    />
  )
}
