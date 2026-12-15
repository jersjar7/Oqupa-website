// DISC-23 — "Tus distritos" (the app's H2, opened by Cambiar on W-C8): the
// districts he works in, from the official list only — never typed, so each
// has one spelling. The search only filters the list. Nothing changes until
// LISTO; closing leaves everything as it was. LISTO is off with nothing
// chosen, and says why.
import { useMemo, useState } from 'react'
import { Search } from 'lucide-react'
import { Button, Checkbox, Modal } from '@/app/components/ui'
import { PIURA_DISTRICTS, POPULAR_PIURA_DISTRICTS } from '@/lib/map/piuraDistricts'
import { normalizePlaceName } from '@/lib/map/peruGeography'
import { countLabel, MESSAGES } from '../soyAsesor'

interface Row {
  name: string
  provincias: string
}

// One row per name: a name two provincias share (Salitral) is one choice,
// as it is one name on the application.
const ROWS: Row[] = (() => {
  const byName = new Map<string, string[]>()
  for (const d of PIURA_DISTRICTS) byName.set(d.distrito, [...(byName.get(d.distrito) ?? []), d.provincia])
  const rows = [...byName.entries()].map(([name, ps]) => ({ name, provincias: ps.join(' y ') }))
  const popular = POPULAR_PIURA_DISTRICTS.map((n) => rows.find((r) => r.name === n)).filter((r): r is Row => Boolean(r))
  const rest = rows.filter((r) => !POPULAR_PIURA_DISTRICTS.includes(r.name)).sort((a, b) => a.name.localeCompare(b.name, 'es'))
  return [...popular, ...rest]
})()

interface Props {
  isOpen: boolean
  initial: readonly string[]
  onDone: (names: string[]) => void
  onClose: () => void
}

export default function DistrictsPicker({ isOpen, initial, onDone, onClose }: Props) {
  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Tus distritos" placement="sheet" surface="cream">
      {/* Mounted only while open: every opening starts from what is saved. */}
      {isOpen && <PickerBody initial={initial} onDone={onDone} />}
    </Modal>
  )
}

function PickerBody({ initial, onDone }: { initial: readonly string[]; onDone: (names: string[]) => void }) {
  const [chosen, setChosen] = useState<string[]>(() => [...initial])
  const [query, setQuery] = useState('')
  const rows = useMemo(() => {
    const q = normalizePlaceName(query)
    if (!q) return ROWS
    return ROWS.filter((r) => normalizePlaceName(r.name).includes(q) || normalizePlaceName(r.provincias).includes(q))
  }, [query])

  const toggle = (name: string, on: boolean) =>
    setChosen((prev) => (on ? (prev.includes(name) ? prev : [...prev, name]) : prev.filter((n) => n !== name)))

  return (
    <div className="flex flex-col">
      <label htmlFor="districts-search" className="sr-only">Busca un distrito</label>
      <div className="flex h-12 items-center gap-2.5 rounded-chip bg-white px-3.5 inset-ring-1 inset-ring-separator focus-within:inset-ring-2 focus-within:inset-ring-secondary">
        <Search aria-hidden="true" className="h-5 w-5 shrink-0 text-ink-secondary" />
        <input
          id="districts-search"
          autoComplete="off"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Busca un distrito"
          className="h-full min-w-0 flex-1 bg-transparent font-sans text-base text-ink outline-none placeholder:text-ink-tertiary"
        />
      </div>
      <p className="mt-4 font-sans text-sm font-medium uppercase tracking-[0.6px] text-ink-secondary" aria-live="polite">
        Departamento de Piura · {chosen.length === 1 ? '1 elegido' : `${chosen.length} elegidos`}
      </p>
      <ul className="mt-1 max-h-[46vh] overflow-y-auto overscroll-contain sm:max-h-[360px]">
        {rows.map((r) => (
          <li key={r.name} className="flex min-h-[52px] items-center justify-between gap-3 border-b border-border last:border-b-0">
            <span className="min-w-0">
              <span className="block font-sans text-base text-ink">{r.name}</span>
              {r.provincias !== r.name && (
                <span className="block font-sans text-[14px] leading-[19px] text-ink-secondary">Provincia de {r.provincias}</span>
              )}
            </span>
            <Checkbox label={r.name} hideLabel checked={chosen.includes(r.name)} onChange={(on) => toggle(r.name, on)} />
          </li>
        ))}
        {rows.length === 0 && (
          <li className="py-6 font-sans text-[15px] text-ink-secondary">No encontramos ese distrito. Prueba con otro nombre.</li>
        )}
      </ul>
      <Button
        variant="main"
        className="mt-4 w-full"
        disabled={chosen.length === 0}
        reason={chosen.length === 0 ? MESSAGES.districts : undefined}
        onClick={() => onDone(chosen)}
      >
        {chosen.length ? `Listo · ${countLabel(chosen.length)}` : 'Listo'}
      </Button>
    </div>
  )
}
