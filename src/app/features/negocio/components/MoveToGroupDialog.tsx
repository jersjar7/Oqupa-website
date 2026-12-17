// LST-05 — «Mover a un grupo» (concept w-x-movegroup; mobile x-movegroup):
// the ticked listings, or one from its ⋯ menu, into one of the
// inmobiliaria's groups — or «Nuevo grupo», which opens w-x-newgroup with
// them already ticked. Groups by name, each with how many it holds.
import { useEffect, useState } from 'react'
import { FolderPlus } from 'lucide-react'
import Button from '@/app/components/ui/Button'
import ChoiceGroup, { type Choice } from '@/app/components/ui/ChoiceGroup'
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
  const options: Choice<string>[] = groups.map((g) => ({
    value: g.id,
    title: g.name,
    description: g.id === current ? `Está aquí · ${propiedades(g.count)}` : propiedades(g.count),
  }))
  return (
    <Modal isOpen={open} onClose={() => { if (!saving) onCancel() }} title={moveTitle(count)}>
      <div className="max-h-[50vh] overflow-y-auto p-0.5">
        <ChoiceGroup label="Grupo" options={options} value={pick} onChange={setPick} wide />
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
        <Button variant="text" onClick={onCancel} disabled={saving}>Cancelar</Button>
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
