// DISC-23 — "Tus distritos" (the app's H2, opened by Cambiar on W-C8): the
// districts he works in, from the official list only — never typed, so each
// has one spelling. The search only filters the list. Nothing changes until
// LISTO; closing leaves everything as it was. LISTO is off with nothing
// chosen, and says why.
import { useMemo, useState } from 'react'
import { Search } from 'lucide-react'
import { Button, Checkbox, Modal } from '@/app/components/ui'
import { PIURA_DISTRICTS } from '@/lib/map/piuraDistricts'
import { normalizePlaceName } from '@/lib/map/peruGeography'
import { countLabel, MESSAGES } from '../soyAsesor'
import NationalDistrictPicker from '@/app/features/inmobiliaria/components/NationalDistrictPicker'
import { useCapabilitySwitch } from '@/lib/capabilitySwitches'
import { PERU_WIDE_SWITCH } from '@/lib/map/peruFence'

interface Section {
  provincia: string
  names: string[]
}

// The official list, by provincia, in its own order (Piura first) — as the
// app's "Provincia de Piura · 2 elegidos". A name two provincias share
// (Salitral) is one choice, as it is one name on the application.
const SECTIONS: Section[] = (() => {
  const out: Section[] = []
  for (const d of PIURA_DISTRICTS) {
    let sec = out.find((x) => x.provincia === d.provincia)
    if (!sec) out.push((sec = { provincia: d.provincia, names: [] }))
    sec.names.push(d.distrito)
  }
  return out
})()

const chosenLine = (n: number): string => (n === 0 ? '' : n === 1 ? ' · 1 elegido' : ` · ${n} elegidos`)

interface Props {
  isOpen: boolean
  initial: readonly string[]
  onDone: (names: string[]) => void
  onClose: () => void
}

export default function DistrictsPicker({ isOpen, initial, onDone, onClose }: Props) {
  // PE-06 (H2–H4 / F4): every district of Peru with `peruWide` on — codes.
  const peruWide = useCapabilitySwitch(PERU_WIDE_SWITCH)
  if (peruWide) {
    return <NationalDistrictPicker isOpen={isOpen} title="Tus distritos" initial={initial} onDone={onDone} onCancel={onClose} />
  }
  return <PiuraDistrictsPicker isOpen={isOpen} initial={initial} onDone={onDone} onClose={onClose} />
}

function PiuraDistrictsPicker({ isOpen, initial, onDone, onClose }: Props) {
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
  const sections = useMemo(() => {
    const q = normalizePlaceName(query)
    if (!q) return SECTIONS
    return SECTIONS.map((sec) => ({
      provincia: sec.provincia,
      names: normalizePlaceName(sec.provincia).includes(q) ? sec.names : sec.names.filter((n) => normalizePlaceName(n).includes(q)),
    })).filter((sec) => sec.names.length > 0)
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
      <div className="mt-3 max-h-[46vh] overflow-y-auto overscroll-contain sm:max-h-[360px]">
        {sections.map((sec) => (
          <section key={sec.provincia} aria-label={`Provincia de ${sec.provincia}`} className="pt-3 first:pt-1">
            <h3 className="font-sans text-[13px] font-medium uppercase tracking-[0.6px] text-ink-secondary">Provincia de {sec.provincia}{chosenLine(sec.names.filter((n) => chosen.includes(n)).length)}</h3>
            <ul>
              {sec.names.map((name) => (
                <li key={name} className="flex min-h-[52px] items-center justify-between gap-3 border-b border-border last:border-b-0">
                  <span className="min-w-0 font-sans text-base text-ink">{name}</span>
                  <Checkbox label={name} hideLabel checked={chosen.includes(name)} onChange={(on) => toggle(name, on)} />
                </li>
              ))}
            </ul>
          </section>
        ))}
        {sections.length === 0 && (
          <p className="py-6 font-sans text-[15px] text-ink-secondary">No encontramos ese distrito. Prueba con otro nombre.</p>
        )}
      </div>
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
