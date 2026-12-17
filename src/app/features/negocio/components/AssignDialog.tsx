// NEG-20 — «Asignar asesor» (concept w-x-assign, W-F17): who answers these
// listings' buyers. Reached from the row menu (one) or the bar over the table
// (the ones ticked). Only members who attend buyers are offered — the server
// refuses anyone else (LST-01). Ordered by name, never by a number.
import { useEffect, useState } from 'react'
import Button from '@/app/components/ui/Button'
import ChoiceGroup, { type Choice } from '@/app/components/ui/ChoiceGroup'
import DialogActions from '@/app/components/ui/DialogActions'
import Modal from '@/app/components/ui/Modal'
import { firstName, propiedades } from '../lib/negocioNumbers'

export interface Asesor {
  uid: string
  name: string
  /** Listings she is in charge of now, among those on the page. */
  inCharge: number
}

export function assignTitle(count: number): string {
  return count === 1 ? '¿Quién atiende esta propiedad?' : `¿Quién atiende estas ${count}?`
}

export default function AssignDialog({
  open, count, asesores, current, saving, error, onCancel, onAssign,
}: {
  open: boolean
  count: number
  asesores: Asesor[]
  /** The one listing's asesor now (row menu); marked, so nobody picks her again. */
  current?: string | null
  saving: boolean
  error: string | null
  onCancel: () => void
  onAssign: (uid: string) => void
}) {
  const [pick, setPick] = useState('')
  useEffect(() => { if (open) setPick('') }, [open])
  const chosen = asesores.find((a) => a.uid === pick)
  const options: Choice<string>[] = asesores.map((a) => ({
    value: a.uid,
    title: a.name,
    description: a.uid === current ? `Atiende esta · ${propiedades(a.inCharge)}` : propiedades(a.inCharge),
  }))
  return (
    <Modal isOpen={open} onClose={() => { if (!saving) onCancel() }} title={assignTitle(count)}>
      <p className="-mt-2 text-[15px] text-ink-secondary">Le llegan los mensajes de WhatsApp.</p>
      {asesores.length === 0 ? (
        <p className="mt-4 text-base text-ink">Nadie de tu equipo atiende compradores todavía.</p>
      ) : (
        <div className="mt-4 max-h-[50vh] overflow-y-auto p-0.5">
          <ChoiceGroup label="Quién atiende" options={options} value={pick} onChange={setPick} wide />
        </div>
      )}
      {error && <p role="alert" className="mt-3 text-[15px] text-error-strong">{error}</p>}
      <DialogActions>
        <Button variant="ghost" onClick={onCancel} disabled={saving}>Cancelar</Button>
        <Button
          variant="main"
          disabled={!chosen || chosen.uid === current}
          isLoading={saving}
          onClick={() => { if (chosen) onAssign(chosen.uid) }}
        >
          {chosen ? `Asignar a ${firstName(chosen.name)}` : 'Asignar'}
        </Button>
      </DialogActions>
    </Modal>
  )
}
