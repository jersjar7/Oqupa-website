// LST-05 — «Nuevo grupo» (concept w-x-newgroup): a name, and the listings it
// starts with — the ones ticked in Propiedades already ticked, any other
// found by zone or asesor. «Crear con 2» creates it and moves them in, one
// request (each listing its own change in Actividad).
import { useEffect, useMemo, useState } from 'react'
import { Search } from 'lucide-react'
import Button from '@/app/components/ui/Button'
import Checkbox from '@/app/components/ui/Checkbox'
import DialogActions from '@/app/components/ui/DialogActions'
import Modal from '@/app/components/ui/Modal'
import TextField from '@/app/components/ui/TextField'

export const NAME_MAX = 60

export interface Pickable {
  id: string
  title: string
  /** Price line. */
  line: string
  /** Zone and asesor, what the search matches. */
  searchText: string
  photoUrl: string | null
}

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

export function createLabel(count: number): string {
  return count === 0 ? 'Crear' : `Crear con ${count}`
}

export default function NewGroupDialog({
  open, listings, initial, saving, error, onCancel, onCreate,
}: {
  open: boolean
  listings: Pickable[]
  /** The listings ticked when it opened. */
  initial: string[]
  saving: boolean
  error: string | null
  onCancel: () => void
  onCreate: (name: string, ids: string[]) => void
}) {
  const [name, setName] = useState('')
  const [query, setQuery] = useState('')
  const [ticked, setTicked] = useState<Set<string>>(new Set())
  useEffect(() => {
    if (!open) return
    setName('')
    setQuery('')
    setTicked(new Set(initial))
  }, [open, initial])
  const q = fold(query.trim())
  // The ticked ones first, then the rest; the search narrows the rest only.
  const shown = useMemo(() => {
    const first = listings.filter((l) => ticked.has(l.id))
    const rest = listings.filter((l) => !ticked.has(l.id) && (!q || fold(l.searchText).includes(q)))
    return [...first, ...rest]
    // `ticked` is read on open and on search only, so a row never jumps away as it is ticked.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listings, q, open])
  const clean = name.replace(/\s+/g, ' ').trim()
  const nameError = clean.length > NAME_MAX ? `Hasta ${NAME_MAX} letras.` : null
  const toggle = (id: string, on: boolean) => setTicked((s) => {
    const n = new Set(s)
    if (on) n.add(id)
    else n.delete(id)
    return n
  })
  return (
    <Modal isOpen={open} onClose={() => { if (!saving) onCancel() }} title="Nuevo grupo" size="lg">
      <div className="mt-1">
        <TextField label="Nombre" value={name} onChange={(e) => setName(e.target.value)} error={nameError} maxLength={NAME_MAX + 20} autoFocus />
      </div>
      <div className="mt-4">
        <TextField
          label="Agrega propiedades"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar por zona o asesor"
          prefix={<Search aria-hidden="true" className="h-[18px] w-[18px]" />}
          // A text box, not type=search: the browser's own (blue) clear button is not the brand's.
          type="text"
          inputMode="search"
          enterKeyHint="search"
        />
      </div>
      <ul className="mt-1.5 max-h-[38vh] overflow-y-auto" aria-label="Propiedades">
        {shown.map((l) => (
          <li key={l.id} className="flex items-center gap-3 border-b border-separator py-2.5 last:border-b-0">
            <Checkbox label={`Agregar ${l.title}`} hideLabel checked={ticked.has(l.id)} onChange={(on) => toggle(l.id, on)} />
            {l.photoUrl
              ? <img src={l.photoUrl} alt="" className="h-10 w-[52px] shrink-0 rounded-[8px] object-cover" />
              : <span aria-hidden="true" className="h-10 w-[52px] shrink-0 rounded-[8px] bg-surface-strong" />}
            <span className="min-w-0">
              <span className="block truncate font-sans text-[15px] font-medium text-ink">{l.title}</span>
              <span className="block text-sm text-ink-secondary">{l.line}</span>
            </span>
          </li>
        ))}
      </ul>
      {error && <p role="alert" className="mt-3 text-[15px] text-error-strong">{error}</p>}
      <DialogActions>
        <Button variant="ghost" onClick={onCancel} disabled={saving}>Cancelar</Button>
        <Button
          variant="main"
          disabled={!clean || nameError !== null}
          isLoading={saving}
          onClick={() => onCreate(clean, listings.filter((l) => ticked.has(l.id)).map((l) => l.id))}
        >
          {createLabel(ticked.size)}
        </Button>
      </DialogActions>
    </Modal>
  )
}
