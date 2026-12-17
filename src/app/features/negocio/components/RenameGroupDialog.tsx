// NEG-37 / batch 4 — «Renombrar grupo» (concept w-x-renamegroup F43 and
// w-x-renamegroup-taken F44): the name, «Hasta 60 letras.», CANCELAR and
// GUARDAR. A name she already uses (case, accents and spaces aside, as the
// server compares them) says so at once and GUARDAR stays off. The server
// decides again (group.rename) and its words show here if it says no.
import { useEffect, useState } from 'react'
import Button from '@/app/components/ui/Button'
import DialogActions from '@/app/components/ui/DialogActions'
import Modal from '@/app/components/ui/Modal'
import TextField from '@/app/components/ui/TextField'
import { nameKey } from '../services/groupsService'
import { NAME_MAX } from './NewGroupDialog'

export const NAME_TAKEN = 'Ya tienes un grupo con ese nombre.'

export default function RenameGroupDialog({
  open, current, otherNames, saving, error, onCancel, onSave,
}: {
  open: boolean
  current: string
  /** Her other groups' names. */
  otherNames: string[]
  saving: boolean
  error: string | null
  onCancel: () => void
  onSave: (name: string) => void
}) {
  const [name, setName] = useState(current)
  useEffect(() => { if (open) setName(current) }, [open, current])
  const clean = name.replace(/\s+/g, ' ').trim()
  const taken = clean !== '' && otherNames.some((n) => nameKey(n) === nameKey(clean))
  const tooLong = clean.length > NAME_MAX
  const fieldError = taken ? NAME_TAKEN : tooLong ? `Hasta ${NAME_MAX} letras.` : error
  const can = clean !== '' && !taken && !tooLong && clean !== current
  return (
    <Modal isOpen={open} onClose={() => { if (!saving) onCancel() }} title="Renombrar grupo">
      <form
        className="mt-1"
        onSubmit={(e) => { e.preventDefault(); if (can && !saving) onSave(clean) }}
      >
        <TextField
          label="Nombre"
          value={name}
          onChange={(e) => setName(e.target.value)}
          error={fieldError}
          hint="Hasta 60 letras."
          maxLength={NAME_MAX + 20}
          autoFocus
        />
        <DialogActions>
          <Button type="button" variant="ghost" onClick={onCancel} disabled={saving}>Cancelar</Button>
          <Button type="submit" variant="main" disabled={!can} isLoading={saving}>Guardar</Button>
        </DialogActions>
      </form>
    </Modal>
  )
}
