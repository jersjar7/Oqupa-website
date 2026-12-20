// PE-06 (ADR-096, concept batch K: F4 w-districts, F92 departamentos, F93
// search, F94 Arequipa) — «¿En qué distritos trabajan?» / «Tus distritos» for
// all of Peru, behind `peruWide`. Opens on the provincia where the person
// works (Piura › Piura when nothing is chosen); the breadcrumb «Perú › Piura
// › Piura» climbs (each part but the last a link); «Perú» lists the
// departamentos with districts chosen, then all 25; the search finds any
// district of Peru, each with its provincia and departamento, and the
// urbanizaciones of Piura's city. From 768 px the official map of the
// provincia sits beside the list and takes clicks. The chosen ones are chips
// below, across departamentos; LISTO counts them; 65 at most. Nothing changes
// until LISTO; CANCELAR, × or Esc leave what was there.
import { useMemo, useRef, useState, type ReactNode } from 'react'
import { Check, ChevronRight, MapPinOff, Search, X } from 'lucide-react'
import Modal from '@/app/components/ui/Modal'
import Button from '@/app/components/ui/Button'
import { TagChip } from '@/app/components/ui/Chip'
import { FOCUS_RING } from '@/app/components/ui/states'
import DistrictPickerMap from './DistrictPickerMap'
import {
  LOAD_FAILED, TOO_MANY, searchUrbanizaciones, useNationalDistrictsState, type NationalDistrictChoice,
} from '@/lib/map/nationalDistricts'

const TOKEN = (import.meta.env.VITE_MAPBOX_ACCESS_TOKEN as string | undefined) ?? ''
export const NONE_CHOSEN = 'Elige al menos un distrito.'
const HEADER = 'sticky top-0 z-[1] bg-white pt-3 pb-2 font-sans text-[13px] font-medium uppercase tracking-[0.4px] whitespace-nowrap text-ink-secondary'
const countLabel = (n: number) => `${n} ${n === 1 ? 'distrito' : 'distritos'}`

interface Props {
  isOpen: boolean
  title: string
  initial: readonly string[]
  onDone: (codes: string[]) => void
  onCancel: () => void
  /** Tests: the names to use instead of loading them. */
  names?: NationalDistrictChoice | null
}

export default function NationalDistrictPicker({ isOpen, title, initial, onDone, onCancel, names: given }: Props) {
  return (
    <Modal isOpen={isOpen} onClose={onCancel} title={title} size="wide" placement="sheet">
      {/* Mounted only while open: each opening starts from what the form holds. */}
      {isOpen && <Loaded initial={initial} onDone={onDone} onCancel={onCancel} given={given ?? null} />}
    </Modal>
  )
}

function Loaded({ initial, onDone, onCancel, given }: { initial: readonly string[]; onDone: (c: string[]) => void; onCancel: () => void; given: NationalDistrictChoice | null }) {
  const { names: loaded, failed, retry } = useNationalDistrictsState(given == null)
  const n = given ?? loaded
  if (!n && failed) return <LoadFailed onRetry={retry} />
  if (!n) return <p className="py-10 text-center text-[15px] text-ink-secondary" role="status">Cargando distritos…</p>
  return <PickerBody n={n} initial={initial} onDone={onDone} onCancel={onCancel} />
}

function PickerBody({ n, initial, onDone, onCancel }: { n: NationalDistrictChoice; initial: readonly string[]; onDone: (c: string[]) => void; onCancel: () => void }) {
  const [chosen, setChosen] = useState<string[]>(() => n.clean(initial))
  const [level, setLevel] = useState<string | null>(() => n.startProvince(n.clean(initial)))
  const [query, setQuery] = useState('')
  const [refused, setRefused] = useState(false)
  const list = useRef<HTMLDivElement>(null)
  const q = query.trim()
  const found = useMemo(() => (q ? n.search(q) : []), [n, q])
  const urbs = useMemo(() => (q ? searchUrbanizaciones(q).filter((u) => n.isCode(u.district)) : []), [n, q])

  const toggle = (code: string) => {
    const next = n.toggle(chosen, code)
    setRefused(next == null)
    if (next) setChosen(next)
  }
  const go = (to: string | null) => {
    setLevel(to)
    list.current?.scrollTo?.({ top: 0 })
  }
  const crumbs = n.crumbs(level)
  const mapProvince = level != null && level.length === 6 ? level : null
  const reason = refused ? TOO_MANY : chosen.length === 0 ? NONE_CHOSEN : undefined

  const row = (code: string, line?: string, title?: string, key?: string) => (
    <DistrictRow key={key ?? code} label={title ?? n.name(code)} line={line} on={chosen.includes(code)} onToggle={() => toggle(code)} />
  )

  let body: ReactNode
  if (q) {
    body = found.length + urbs.length === 0 ? (
      <div className="py-4">
        <span className="inline-flex size-14 items-center justify-center rounded-full bg-surface-muted text-ink-secondary"><MapPinOff aria-hidden="true" className="h-6 w-6" /></span>
        <p className="mt-3 font-serif text-[20px] leading-7 text-ink">{`Sin resultados para «${q}»`}</p>
        <p className="mt-1 text-[15px] text-ink-secondary">Busca por distrito o urbanización.</p>
        <Button variant="outline" className="mt-4" onClick={() => { setQuery(''); go(null) }}>Ver los departamentos</Button>
      </div>
    ) : (
      <>
        {found.length > 0 && (
          <section aria-label="Distritos">
            <h3 className={HEADER}>Distritos</h3>
            {found.map((c) => row(c, n.line(c)))}
          </section>
        )}
        {urbs.length > 0 && (
          <section aria-label="Urbanizaciones">
            <h3 className={HEADER}>Urbanizaciones</h3>
            {urbs.map((u) => row(u.district, `${n.shortName(u.district)} · ${n.line(u.district)}`, `Urb. ${u.urbanizacion}`, `urb-${u.urbanizacion}`))}
          </section>
        )}
      </>
    )
  } else if (level == null) {
    const withChosen = n.departmentsChosen(chosen)
    body = (
      <>
        {withChosen.length > 0 && (
          <section aria-label="Con distritos elegidos">
            <h3 className={HEADER}>Con distritos elegidos</h3>
            {withChosen.map((d) => <NavRow key={`c-${d}`} title={n.departmentName(d)} line={n.chosenIn(d, chosen)} onOpen={() => go(d)} />)}
          </section>
        )}
        <section aria-label="Departamentos">
          <h3 className={HEADER}>Departamentos</h3>
          {n.departments().map((d) => <NavRow key={d} title={n.departmentName(d)} onOpen={() => go(d)} />)}
        </section>
      </>
    )
  } else if (level.length === 4) {
    body = (
      <section aria-label={`Provincias de ${n.departmentName(level)}`}>
        <h3 className={HEADER}>{`Provincias de ${n.departmentName(level)}`}</h3>
        {n.provinces(level).map((p) => {
          const k = chosen.filter((c) => c.startsWith(p)).length
          return <NavRow key={p} title={n.provinceName(p)} line={k ? `${k} ${k === 1 ? 'elegido' : 'elegidos'}` : undefined} onOpen={() => go(p)} />
        })}
      </section>
    )
  } else {
    body = (
      <section aria-label={`Provincia de ${n.provinceName(level)}`}>
        <h3 className={HEADER}>{n.provinceHeader(level, chosen)}</h3>
        {n.districts(level).map((c) => row(c))}
      </section>
    )
  }

  return (
    <div className="flex flex-col">
      <p className="-mt-2 text-[15px] leading-5 text-ink-secondary">
        <span className="hidden md:inline">Elige de la lista o haz clic en el mapa.</span>
        <span className="md:hidden">Elige de la lista.</span>
      </p>

      <div className="mt-4 flex gap-6">
        <div className="flex w-full min-w-0 flex-col md:w-[340px] md:flex-none">
          <label className="flex h-12 items-center gap-2.5 rounded-[14px] bg-white px-3.5 inset-ring-1 inset-ring-separator focus-within:inset-ring-2 focus-within:inset-ring-secondary">
            <Search aria-hidden="true" className="h-5 w-5 shrink-0 text-secondary" strokeWidth={2} />
            <span className="sr-only">Busca un distrito o urbanización</span>
            <input
              type="search"
              autoComplete="off"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Busca un distrito o urbanización"
              className="h-full w-full min-w-0 bg-transparent font-sans text-base text-ink outline-none placeholder:text-ink-secondary [&::-webkit-search-cancel-button]:hidden"
            />
            {query && (
              <button type="button" aria-label="Borrar" onClick={() => setQuery('')} className={`shrink-0 rounded-full p-1 text-ink-secondary ${FOCUS_RING}`}>
                <X aria-hidden="true" className="h-4 w-4" />
              </button>
            )}
          </label>

          {!q && (
            <nav aria-label="Dónde estás" className="mt-2 flex min-h-9 flex-wrap items-center gap-1 text-sm">
              {crumbs.map((c, i) => {
                const last = i === crumbs.length - 1
                const to = i === 0 ? null : i === 1 ? level!.slice(0, 4) : level
                return (
                  <span key={`${i}-${c}`} className="inline-flex items-center gap-1">
                    {i > 0 && <ChevronRight aria-hidden="true" className="h-3.5 w-3.5 text-ink-secondary" />}
                    {last ? (
                      <span aria-current="location" className="font-sans font-medium text-ink">{c}</span>
                    ) : (
                      <button type="button" onClick={() => go(to)} className={`cursor-pointer font-sans font-medium text-secondary underline underline-offset-2 ${FOCUS_RING}`}>{c}</button>
                    )}
                  </span>
                )
              })}
            </nav>
          )}

          {/* The last row fades out, so the list reads as one that scrolls. */}
          <div ref={list} className="mt-1 h-[44vh] max-h-[340px] overflow-y-auto overscroll-contain pr-1 pb-6 [mask-image:linear-gradient(to_bottom,black_calc(100%-40px),transparent)] md:h-[340px]">
            {body}
          </div>
        </div>

        <DistrictPickerMap token={TOKEN} selected={chosen} onToggle={toggle} names={n} province={mapProvince ?? n.startProvince(chosen)} className="hidden h-[386px] min-w-0 grow md:block" />
      </div>

      <div className="-mx-5 mt-5 flex flex-col gap-4 border-t border-border px-5 pt-4 sm:-mx-6 sm:px-6 md:flex-row md:items-center">
        <div className="flex max-h-[88px] min-h-10 grow flex-wrap content-start gap-2 overflow-y-auto" aria-label="Elegidos">
          {chosen.map((c) => (
            <TagChip key={c} onRemove={() => toggle(c)}>{n.shortName(c)}</TagChip>
          ))}
        </div>
        <div className="flex shrink-0 flex-col items-stretch gap-1.5">
          <div className="flex items-start gap-2.5">
            <Button variant="outline" className="min-w-0 shrink-0 px-4 sm:px-6 md:grow-0" onClick={onCancel}>Cancelar</Button>
            <Button
              variant="main"
              className="min-w-0 grow px-4 sm:px-6 md:min-w-[220px] md:grow-0"
              disabled={chosen.length === 0}
              reason={chosen.length === 0 ? NONE_CHOSEN : undefined}
              onClick={() => { if (chosen.length > 0) onDone(chosen) }}
            >
              {chosen.length > 0 ? `Listo · ${countLabel(chosen.length)}` : 'Listo'}
            </Button>
          </div>
          {refused && reason && <p role="alert" className="text-right text-sm text-error-strong">{reason}</p>}
        </div>
      </div>
    </div>
  )
}

function NavRow({ title, line, onOpen }: { title: string; line?: string; onOpen: () => void }) {
  return (
    <button type="button" onClick={onOpen} className={`flex min-h-[46px] w-full cursor-pointer items-center justify-between gap-3 border-b border-border py-1.5 text-left ${FOCUS_RING}`}>
      <span className="min-w-0">
        <span className="block font-sans text-[15.5px] font-medium text-ink">{title}</span>
        {line && <span className="block truncate text-[13px] text-ink-secondary">{line}</span>}
      </span>
      <ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0 text-ink-secondary" />
    </button>
  )
}

function DistrictRow({ label, line, on, onToggle }: { label: string; line?: string; on: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={on}
      onClick={onToggle}
      className={`flex min-h-[46px] w-full cursor-pointer items-center justify-between gap-3 border-b border-border py-1.5 text-left ${FOCUS_RING}`}
    >
      <span className="min-w-0">
        <span className="block font-sans text-[15.5px] font-medium text-ink">{label}</span>
        {line && <span className="block text-[13px] text-ink-secondary">{line}</span>}
      </span>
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

/** The index could not be read (no signal): says so, REINTENTAR. Undrawn — logged in missing-designs.md. */
export function LoadFailed({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="flex flex-col items-start gap-4 py-6" role="alert">
      <p className="text-[15px] leading-5 text-ink">{LOAD_FAILED}</p>
      <Button variant="outline" onClick={onRetry}>Reintentar</Button>
    </div>
  )
}
