import { ChevronDown } from 'lucide-react'
import Menu from './Menu'
import { FOCUS_RING, InlineSpinner, type DemoState } from './states'

export type ListingStatus = 'available' | 'reserved' | 'rented' | 'sold' | 'paused'
/** The word agrees with the property: la casa → Reservada, el departamento → Reservado. */
export type Gender = 'f' | 'm'

export const ALL_STATUSES: ListingStatus[] = ['available', 'reserved', 'rented', 'sold', 'paused']

const WORDS: Record<ListingStatus, [string, string]> = {
  available: ['Disponible', 'Disponible'],
  reserved: ['Reservada', 'Reservado'],
  rented: ['Alquilada', 'Alquilado'],
  sold: ['Vendida', 'Vendido'],
  paused: ['Pausada', 'Pausado'],
}

const LINES: Record<ListingStatus, [string, string]> = {
  available: ['Recibe contactos', 'Recibe contactos'],
  reserved: ['Sin contactos nuevos', 'Sin contactos nuevos'],
  rented: ['Deja de recibir contactos', 'Deja de recibir contactos'],
  sold: ['Deja de recibir contactos', 'Deja de recibir contactos'],
  paused: ['Oculta por ahora', 'Oculto por ahora'],
}

/**
 * PUB-23: on a house others offer too (board b-w-status-notif, «Status menu»;
 * platform spec 02 §4.3 #20): what touches only her offer, and that the others
 * are told when it closes.
 */
const SHARED_LINES: Record<ListingStatus, [string, string]> = {
  available: ['Recibe contactos', 'Recibe contactos'],
  reserved: ['Solo tu oferta: sin contactos nuevos', 'Solo tu oferta: sin contactos nuevos'],
  rented: ['Deja de recibir contactos. Avisamos a los otros que la ofrecen', 'Deja de recibir contactos. Avisamos a los otros que lo ofrecen'],
  sold: ['Deja de recibir contactos. Avisamos a los otros que la ofrecen', 'Deja de recibir contactos. Avisamos a los otros que lo ofrecen'],
  paused: ['Solo tu oferta deja de verse', 'Solo tu oferta deja de verse'],
}

/** Green Disponible, yellow Reservada, grey closed or paused — never red. */
export const STATUS_DOT: Record<ListingStatus, string> = {
  available: 'bg-secondary',
  reserved: 'bg-accent',
  rented: 'bg-ink-secondary',
  sold: 'bg-ink-secondary',
  paused: 'bg-ink-secondary',
}

export const statusLabel = (s: ListingStatus, g: Gender = 'f') => WORDS[s][g === 'f' ? 0 : 1]

/** "Marcada como alquilada" — the toast after a change (with Deshacer). */
export const statusDoneMessage = (s: ListingStatus, g: Gender = 'f') =>
  `${g === 'f' ? 'Marcada' : 'Marcado'} como ${statusLabel(s, g).toLowerCase()}`

interface StatusChipProps {
  status: ListingStatus
  onChange: (next: ListingStatus) => void
  gender?: Gender
  /** The statuses on offer, in order (a rental may leave out Vendida). */
  options?: ListingStatus[]
  /** While the change is saved: a spinner in place of the dot. */
  saving?: boolean
  /** PUB-23: a house others offer too — the menu's lines say «Solo tu oferta…». */
  shared?: boolean
  /** PUB-23: choosing the status she already has (a shared offer's «sigue disponible»). */
  onConfirmSame?: () => void
  /** /components page only. */
  demo?: Extract<DemoState, 'hover' | 'focus'>
  defaultOpen?: boolean
  inline?: boolean
  /** Which edge the popup lines up with; a chip at the right of a phone card uses «right». */
  align?: 'left' | 'right'
  demoHoverId?: ListingStatus
}

/**
 * The status chip in Mis propiedades and its menu (UI-03b, board
 * b-w-status-notif). Every change acts at once — closing included; the caller
 * shows a toast with Deshacer (`statusDoneMessage`). The menu is the shared
 * UI-03 Menu: opens on click, ↑ ↓ move, Enter chooses, Esc closes.
 */
export default function StatusChip({
  status, onChange, gender = 'f', options = ALL_STATUSES, saving = false, shared = false, onConfirmSame, demo, defaultOpen, inline, demoHoverId, align = 'left',
}: StatusChipProps) {
  const label = statusLabel(status, gender)
  const lines = shared ? SHARED_LINES : LINES
  return (
    <Menu
      label="Estado de la propiedad"
      panelClassName="w-[300px] max-w-[calc(100vw-32px)]"
      align={align}
      checkedLook="fill"
      defaultOpen={defaultOpen}
      inline={inline}
      demoHoverId={demoHoverId}
      entries={options.map((s) => ({
        id: s,
        label: statusLabel(s, gender),
        description: lines[s][gender === 'f' ? 0 : 1],
        icon: <span className={`block size-2.5 rounded-full ${STATUS_DOT[s]}`} />,
        checked: s === status,
        onSelect: () => { if (s !== status) onChange(s); else onConfirmSame?.() },
      }))}
      renderTrigger={({ open: _open, onClick, onKeyDown, ...p }) => (
        <button
          type="button"
          {...p}
          aria-label={`Estado: ${label}`}
          aria-busy={saving ? 'true' : undefined}
          data-demo={demo}
          onClick={() => { if (!saving) onClick() }}
          onKeyDown={(e) => { if (!saving) onKeyDown(e) }}
          className={`inline-flex h-9 cursor-pointer items-center gap-2 rounded-full bg-white px-3 font-sans text-sm font-medium uppercase leading-none tracking-[0.6px] text-ink inset-ring-1 inset-ring-border transition-colors hover:bg-surface-muted data-[demo=hover]:bg-surface-muted ${FOCUS_RING}`}
        >
          {saving
            ? <InlineSpinner size={16} className="text-secondary" />
            : <span data-dot="" aria-hidden="true" className={`size-[9px] rounded-full ${STATUS_DOT[status]}`} />}
          {label}
          <ChevronDown aria-hidden="true" className="h-[15px] w-[15px]" strokeWidth={2.2} />
        </button>
      )}
    />
  )
}
