// NEG-11 (board w-districts) — "¿En qué distritos trabajan?": the official
// list of Piura's 65 districts by province, searchable, a tick per district;
// from 768 px up the map beside it takes clicks too. The chosen ones show as
// chips with × in the order chosen, and LISTO counts them. Nothing changes
// until LISTO; CANCELAR (or ×, or Esc) leaves what was there.
import { useMemo, useState } from 'react'
import { Check, Search } from 'lucide-react'
import Modal from '@/app/components/ui/Modal'
import Button from '@/app/components/ui/Button'
import { TagChip } from '@/app/components/ui/Chip'
import { FOCUS_RING } from '@/app/components/ui/states'
import DistrictPickerMap from './DistrictPickerMap'
import NationalDistrictPicker from './NationalDistrictPicker'
import { useCapabilitySwitch } from '@/lib/capabilitySwitches'
import { PERU_WIDE_SWITCH } from '@/lib/map/peruFence'
import {
  DISTRICT_GROUPS, countLabel, districtLabel, matchDistricts, type OfficialDistrict,
} from '../lib/officialDistricts'

const TOKEN = (import.meta.env.VITE_MAPBOX_ACCESS_TOKEN as string | undefined) ?? ''
export const NONE_CHOSEN = 'Elige al menos un distrito.'

interface DistrictPickerProps {
  isOpen: boolean
  initial: readonly string[]
  onDone: (codes: string[]) => void
  onCancel: () => void
}

export default function DistrictPicker({ isOpen, initial, onDone, onCancel }: DistrictPickerProps) {
  // PE-06: every district of Peru with `peruWide` on.
  const peruWide = useCapabilitySwitch(PERU_WIDE_SWITCH)
  if (peruWide) {
    return <NationalDistrictPicker isOpen={isOpen} title="¿En qué distritos trabajan?" initial={initial} onDone={onDone} onCancel={onCancel} />
  }
  return (
    <Modal isOpen={isOpen} onClose={onCancel} title="¿En qué distritos trabajan?" size="wide" placement="sheet">
      {/* Mounted only while open: each opening starts from what the form holds. */}
      {isOpen && <PickerBody initial={initial} onDone={onDone} onCancel={onCancel} />}
    </Modal>
  )
}

function PickerBody({ initial, onDone, onCancel }: Omit<DistrictPickerProps, 'isOpen'>) {
  const [chosen, setChosen] = useState<string[]>(() => [...initial])
  const [query, setQuery] = useState('')
  const matches = useMemo(() => matchDistricts(query), [query])
  const searching = query.trim().length > 0

  const toggle = (code: string) =>
    setChosen((prev) => (prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]))

  const row = (d: OfficialDistrict) => (
    <DistrictRow key={d.code} label={districtLabel(d.code)} on={chosen.includes(d.code)} onToggle={() => toggle(d.code)} />
  )

  return (
    <div className="flex flex-col">
      <p className="-mt-2 text-[15px] leading-5 text-ink-secondary">
        <span className="hidden md:inline">Elige de la lista o haz clic en el mapa.</span>
        <span className="md:hidden">Elige de la lista.</span>
      </p>

      <div className="mt-4 flex gap-6">
        <div className="flex w-full min-w-0 flex-col md:w-[300px] md:flex-none">
          <label className="flex h-12 items-center gap-2.5 rounded-[14px] bg-white px-3.5 inset-ring-1 inset-ring-separator focus-within:inset-ring-2 focus-within:inset-ring-secondary">
            <Search aria-hidden="true" className="h-5 w-5 shrink-0 text-secondary" strokeWidth={2} />
            <span className="sr-only">Busca un distrito</span>
            <input
              type="search"
              autoComplete="off"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Busca un distrito"
              className="h-full w-full min-w-0 bg-transparent font-sans text-base text-ink outline-none placeholder:text-ink-secondary"
            />
          </label>

          {/* The last row fades out, so the list reads as one that scrolls (UI review r1). */}
          <div className="mt-3 h-[44vh] max-h-[340px] overflow-y-auto overscroll-contain pr-1 pb-6 [mask-image:linear-gradient(to_bottom,black_calc(100%-40px),transparent)] md:h-[340px]">
            {searching ? (
              matches.length > 0 ? (
                matches.map(row)
              ) : (
                <p className="py-4 text-[15px] text-ink-secondary">No encontramos ese distrito.</p>
              )
            ) : (
              DISTRICT_GROUPS.map((g) => {
                const n = g.districts.filter((d) => chosen.includes(d.code)).length
                return (
                  <section key={g.province} aria-label={`Provincia de ${g.province}`}>
                    <h3 className="sticky top-0 z-[1] bg-white pt-3 pb-1 font-sans text-sm font-medium uppercase tracking-[0.5px] text-ink-secondary">
                      {`Provincia de ${g.province}${n > 0 ? ` · ${n} ${n === 1 ? 'elegido' : 'elegidos'}` : ''}`}
                    </h3>
                    {g.districts.map(row)}
                  </section>
                )
              })
            )}
          </div>
        </div>

        <DistrictPickerMap token={TOKEN} selected={chosen} onToggle={toggle} className="hidden h-[386px] min-w-0 grow md:block" />
      </div>

      <div className="-mx-5 mt-5 flex flex-col gap-4 border-t border-border px-5 pt-4 sm:-mx-6 sm:px-6 md:flex-row md:items-center">
        <div className="flex max-h-[88px] min-h-10 grow flex-wrap content-start gap-2 overflow-y-auto">
          {chosen.map((c) => (
            <TagChip key={c} onRemove={() => toggle(c)}>{districtLabel(c)}</TagChip>
          ))}
        </div>
        <div className="flex shrink-0 items-start gap-2.5">
          <Button variant="outline" className="grow md:grow-0" onClick={onCancel}>Cancelar</Button>
          <Button
            variant="main"
            className="grow md:min-w-[220px] md:grow-0"
            disabled={chosen.length === 0}
            reason={chosen.length === 0 ? NONE_CHOSEN : undefined}
            onClick={() => { if (chosen.length > 0) onDone(chosen) }}
          >
            {chosen.length > 0 ? `Listo · ${countLabel(chosen.length)}` : 'Listo'}
          </Button>
        </div>
      </div>
    </div>
  )
}

function DistrictRow({ label, on, onToggle }: { label: string; on: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={on}
      onClick={onToggle}
      className={`flex min-h-[46px] w-full cursor-pointer items-center justify-between gap-3 border-b border-border py-1.5 text-left ${FOCUS_RING}`}
    >
      <span className="font-sans text-[15.5px] font-medium text-ink">{label}</span>
      <span
        aria-hidden="true"
        className={`inline-flex size-6 shrink-0 items-center justify-center rounded-[7px] transition-colors ${
          on ? 'bg-secondary text-white' : 'bg-white inset-ring-2 inset-ring-separator'
        }`}
      >
        {on && <Check className="h-4 w-4" strokeWidth={3} />}
      </span>
    </button>
  )
}
