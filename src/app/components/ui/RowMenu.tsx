import { Ellipsis, Eye, Pencil, Share2, Star, Trash2 } from 'lucide-react'
import Menu from './Menu'
import { FOCUS_RING } from './states'

interface RowMenuProps {
  onEdit: () => void
  onShare: () => void
  onBoost: () => void
  onPreview: () => void
  /** Only Eliminar asks first — the caller opens a ConfirmDialog. */
  onDelete: () => void
  defaultOpen?: boolean
  demoHoverId?: string
  inline?: boolean
}

const ic = 'h-[19px] w-[19px]'

/**
 * The ⋯ menu on a table row (UI-03, board b-w-table). The same five rows as
 * Mis propiedades: Editar, Compartir, Destacar, Ver como la ven, Eliminar.
 */
export default function RowMenu({ onEdit, onShare, onBoost, onPreview, onDelete, defaultOpen, demoHoverId, inline }: RowMenuProps) {
  return (
    <Menu
      label="Acciones de la propiedad"
      align="right"
      defaultOpen={defaultOpen}
      demoHoverId={demoHoverId}
      inline={inline}
      entries={[
        { id: 'edit', label: 'Editar', icon: <Pencil className={ic} />, onSelect: onEdit },
        { id: 'share', label: 'Compartir', icon: <Share2 className={ic} />, onSelect: onShare },
        { id: 'boost', label: 'Destacar', icon: <Star className={ic} />, onSelect: onBoost },
        { id: 'preview', label: 'Ver como la ven', icon: <Eye className={ic} />, onSelect: onPreview },
        { kind: 'separator', id: 'sep' },
        { id: 'delete', label: 'Eliminar', icon: <Trash2 className={ic} />, tone: 'danger', onSelect: onDelete },
      ]}
      renderTrigger={({ ref, open: _open, ...t }) => (
        <button
          ref={ref}
          type="button"
          aria-label="Más acciones"
          {...t}
          className={`flex h-10 w-10 cursor-pointer items-center justify-center rounded-full text-ink hover:bg-surface-muted ${FOCUS_RING}`}
        >
          <Ellipsis aria-hidden="true" className="h-5 w-5" />
        </button>
      )}
    />
  )
}
