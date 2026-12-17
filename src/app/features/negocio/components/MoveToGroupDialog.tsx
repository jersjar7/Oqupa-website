// LST-05 — «Mover a un grupo» (concept w-x-movegroup; mobile x-movegroup):
// the ticked listings, or one from its ⋯ menu, into one of the
// inmobiliaria's groups — or «Nuevo grupo», which opens w-x-newgroup with
// them already ticked. Groups by name, each with how many it holds.
import { useEffect, useState } from 'react'
import { FolderPlus } from 'lucide-react'
import Button from '@/app/components/ui/Button'
import DialogActions from '@/app/components/ui/DialogActions'
import Modal from '@/app/components/ui/Modal'
import { FOCUS_RING } from '@/app/components/ui/states'
import { propiedades } from '../lib/negocioNumbers'
import type { Group } from '../services/groupsService'

export function moveTitle(count: number): string {
  return count === 1 ? 'Mover a un grupo' : `Mover ${count} a un grupo`
}

export default function MoveToGroupDialog({
  open, count, groups, current, saving, error, onCancel, onMove, onNewGroup,
}: {
  open: boolean
  count: number
  groups: Group[]
  /** The one listing's group now (row menu); marked, so nobody picks it again. */
  current?: string | null
  saving: boolean
  error: string | null
  onCancel: () => void
  onMove: (groupId: string) => void
  onNewGroup: () => void
}) {
  const [pick, setPick] = useState('')
  useEffect(() => { if (open) setPick('') }, [open])
  return (
    <Modal isOpen={open} onClose={() => { if (!saving) onCancel() }} title={moveTitle(count)}>
      {/* The concept's flat list (w-x-movegroup): one line per group, a hairline between, the radio alone marks the choice. */}
      <div role="radiogroup" aria-label="Grupo" className="max-h-[50vh] overflow-y-auto">
        {groups.map((g) => (
          <label key={g.id} className="flex min-h-14 cursor-pointer items-center gap-3 border-b border-separator py-2.5 last:border-b-0">
            <span className="min-w-0 flex-1">
              <span className="block truncate font-sans text-[16px] text-ink">{g.name}</span>
              <span className="block text-sm text-ink-secondary">{g.id === current ? `Está aquí · ${propiedades(g.count)}` : propiedades(g.count)}</span>
            </span>
            <input
              type="radio"
              name="move-group"
              value={g.id}
              checked={pick === g.id}
              onChange={() => setPick(g.id)}
              aria-label={g.name}
              className="peer sr-only"
            />
            <span aria-hidden="true" className={`flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full peer-focus-visible:ring-2 peer-focus-visible:ring-secondary peer-focus-visible:ring-offset-2 ${pick === g.id ? 'bg-secondary' : 'inset-ring-2 inset-ring-border'}`}>
              {pick === g.id && <span className="h-2 w-2 rounded-full bg-white" />}
            </span>
          </label>
        ))}
      </div>
      <button
        type="button"
        onClick={onNewGroup}
        disabled={saving}
        className={`mt-3 inline-flex h-11 cursor-pointer items-center gap-2 rounded-full font-sans text-[15px] font-medium text-secondary ${FOCUS_RING}`}
      >
        <FolderPlus aria-hidden="true" className="h-[18px] w-[18px]" /> Nuevo grupo
      </button>
      {error && <p role="alert" className="mt-3 text-[15px] text-error-strong">{error}</p>}
      <DialogActions>
        <Button variant="ghost" onClick={onCancel} disabled={saving}>Cancelar</Button>
        <Button
          variant="main"
          disabled={!pick || pick === current}
          isLoading={saving}
          onClick={() => { if (pick) onMove(pick) }}
        >
          Mover
        </Button>
      </DialogActions>
    </Modal>
  )
}
