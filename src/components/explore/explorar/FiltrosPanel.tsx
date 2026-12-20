// DISC-02 — the Filtros window (concept w-x-filters; the phone's m-w-filters
// sheet). Tipo, Precio, Habitaciones and Publicado por — and the plazo when
// it is Alquiler. Changes are a draft until "Ver N propiedades", which says
// how many this part of the map keeps; Limpiar clears the draft. The map's
// Mapbox logo and ⓘ stay in view: on a computer the window sits over the list,
// on a phone the sheet leaves them above it.
//
// MAP-ALL-w (`allOperations`, switch webMapAllDefault; A2 w-x-filters, L9
// m-w-filters): «Operación» first — Todas, Comprar, Alquilar — the same state
// as the map's chips; Limpiar goes back to Todas; the phone sheet has ×,
// Filtros and Limpiar on top and the count button alone at the bottom.
//
// FIX-P-w (same switch; batch P A3–A5, L10–L12): under Alquilar the price
// follows the Plazo — a hint with «Todos», «Precio al mes» with Largo plazo,
// «Precio por noche» with Corto plazo; another Plazo clears the price.
import { useEffect, useMemo, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { FilterChip } from '@/app/components/ui/Chip'
import Button from '@/app/components/ui/Button'
import NumberField from '@/app/components/ui/NumberField'
import SegmentedControl from '@/app/components/ui/SegmentedControl'
import { FOCUS_RING } from '@/app/components/ui/states'
import {
  ALQUILER_ALL_PROPERTY_TYPES, ALQUILER_LONG_TERM_PROPERTY_TYPES, ALQUILER_SHORT_TERM_PROPERTY_TYPES,
  PROPERTY_TYPE_LABELS, RENTAL_DURATION_TYPE_LABELS, VENTA_PROPERTY_TYPES,
  type PropertyType, type RentalDurationType,
} from '@/types/enums'
import { clearedFilters, priceRangeInvalid } from '@/lib/map/filterCount'
import { BEDROOM_CHOICES, PUBLISHED_BY_CHOICES, showResultsLabel } from '@/lib/map/explorar'
import { MAP_ALL_WORDS, typesForOperation } from '@/lib/map/mapAll'
import { priceHeading, priceHint, priceThatApplies, withDuration, withOperation } from '@/lib/map/priceByOperation'
import type { MapFilters } from '@/types/explore'

interface FiltrosPanelProps {
  filters: MapFilters
  /** How many listings in this part of the map a draft keeps. */
  countFor: (draft: MapFilters) => number
  onApply: (next: MapFilters) => void
  onClose: () => void
  /** 'window' over the list on a computer; 'sheet' at the bottom of a phone. */
  variant: 'window' | 'sheet'
  /** MAP-ALL-w: «Operación» in the window, with «Todas» (switch webMapAllDefault). */
  allOperations?: boolean
}

const LABEL = 'font-sans text-sm font-medium uppercase tracking-[0.6px] text-ink-secondary'
const CHOICE = (on: boolean) =>
  `inline-flex h-10 min-w-fit flex-1 cursor-pointer items-center justify-center whitespace-nowrap rounded-full px-3 font-sans text-[15px] font-medium transition-colors ${FOCUS_RING} ${
    on ? 'bg-secondary text-white' : 'bg-white text-ink inset-ring-1 inset-ring-border hover:bg-surface-muted'
  }`

export function typesFor(f: Pick<MapFilters, 'operationType' | 'rentalDurationType'>): PropertyType[] {
  if (f.operationType !== 'alquiler') return VENTA_PROPERTY_TYPES
  if (f.rentalDurationType === 'shortTerm') return ALQUILER_SHORT_TERM_PROPERTY_TYPES
  if (f.rentalDurationType === 'longTerm') return ALQUILER_LONG_TERM_PROPERTY_TYPES
  return ALQUILER_ALL_PROPERTY_TYPES
}

export default function FiltrosPanel({ filters, countFor, onApply, onClose, variant, allOperations = false }: FiltrosPanelProps) {
  const [draft, setDraft] = useState<MapFilters>(() => {
    const start = { bedroomsMin: null, publishedBy: null, ...filters }
    // FIX-O-w: the price as it applies — none with «Todas», in the kind's currency.
    return allOperations ? priceThatApplies(start) : start
  })
  // The price boxes start again from the draft when Limpiar empties it.
  const [priceKey, setPriceKey] = useState(0)
  const count = useMemo(() => countFor(draft), [countFor, draft])
  const panelRef = useRef<HTMLDivElement>(null)
  const isAlquiler = draft.operationType === 'alquiler'
  // FIX-Q-w-filt: under the Todas switch soles read «S/.» as drawn (batch Q); the old switch keeps «S/».
  const sym = draft.priceCurrency === 'PEN' ? (allOperations ? 'S/.' : 'S/') : 'US$'

  useEffect(() => {
    panelRef.current?.querySelector<HTMLElement>('button, input')?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  const typeChoices = allOperations ? typesForOperation(draft) : typesFor(draft)
  const setOperation = (op: MapFilters['operationType']) => {
    if (op === draft.operationType) return
    setDraft((d) => {
      const rentalDurationType = op === 'alquiler' ? d.rentalDurationType : null
      const allowed = typesForOperation({ operationType: op, rentalDurationType })
      // FIX-O-w: the other kind's price no longer applies; the boxes start empty.
      return { ...withOperation(d, op), rentalDurationType, propertyTypes: d.propertyTypes.filter((t) => allowed.includes(t as PropertyType)) }
    })
    setPriceKey((k) => k + 1)
  }
  const clear = () => {
    setDraft((d) => ({ ...clearedFilters(d), bedroomsMin: null, publishedBy: null, ...(allOperations ? { operationType: null } : {}) }))
    setPriceKey((k) => k + 1)
  }

  const toggleType = (t: PropertyType) =>
    setDraft((d) => ({ ...d, propertyTypes: d.propertyTypes.includes(t) ? d.propertyTypes.filter((x) => x !== t) : [...d.propertyTypes, t] }))
  const setDuration = (r: RentalDurationType | null) => {
    if (r === draft.rentalDurationType) return
    setDraft((d) => {
      const allowed = typesFor({ operationType: d.operationType, rentalDurationType: r })
      // FIX-P-w: a month and a night are different prices — the last one goes (on).
      const next = allOperations ? withDuration(d, r) : { ...d, rentalDurationType: r }
      return { ...next, propertyTypes: d.propertyTypes.filter((t) => allowed.includes(t as PropertyType)) }
    })
    if (allOperations) setPriceKey((k) => k + 1)
  }

  const priceBoxes = (
    <>
      <div key={priceKey} className="flex gap-2.5">
        <NumberField
          label="Desde"
          prefix={sym}
          initialValue={draft.priceMin}
          onNumberChange={(n) => setDraft((d) => ({ ...d, priceMin: n }))}
          fieldClassName="min-w-0 flex-1"
        />
        <NumberField
          label="Hasta"
          prefix={sym}
          initialValue={draft.priceMax}
          onNumberChange={(n) => setDraft((d) => ({ ...d, priceMax: n }))}
          fieldClassName="min-w-0 flex-1"
        />
      </div>
      {priceRangeInvalid(draft) && (
        <p role="status" className="text-[15px] leading-5 text-ink">«Desde» es mayor que «Hasta»: el precio no se está usando.</p>
      )}
    </>
  )

  const sheet = variant === 'sheet'
  // L9: the phone sheet as drawn — ×, Filtros, Limpiar on top.
  const sheetTop = sheet && allOperations
  const limpiar = (
    <Button variant="ghost" size="sm" onClick={clear}>
      Limpiar
    </Button>
  )
  return (
    <div
      ref={panelRef}
      role="dialog"
      aria-modal="false"
      aria-label="Filtros"
      data-testid="filtros-panel"
      className={`flex max-h-full min-h-0 flex-col bg-white ${sheet ? 'rounded-t-[22px] shadow-[0_-8px_28px_rgba(26,26,26,0.16)]' : 'rounded-[22px] shadow-float inset-ring-1 inset-ring-border'}`}
    >
      {sheetTop ? (
        <div data-testid="filtros-sheet-top" className="grid grid-cols-[1fr_auto_1fr] items-center border-b border-border px-4 py-2">
          <button type="button" onClick={onClose} aria-label="Cerrar filtros" className={`flex size-11 cursor-pointer items-center justify-center justify-self-start rounded-full text-ink hover:bg-surface-muted ${FOCUS_RING}`}>
            <X aria-hidden="true" className="h-6 w-6" />
          </button>
          <h2 className="font-serif text-[22px] font-normal leading-snug text-ink">Filtros</h2>
          {/* L9: «Limpiar» as a green word, not a capitals button. */}
          <button type="button" onClick={clear} className={`min-h-11 cursor-pointer justify-self-end rounded-md px-2 font-sans text-[17px] font-medium text-secondary hover:text-green-d ${FOCUS_RING}`}>
            Limpiar
          </button>
        </div>
      ) : (
      <div className="flex items-start justify-between px-6 pb-2 pt-5">
        <h2 className="font-serif text-[22px] font-normal leading-snug text-ink">Filtros</h2>
        <button type="button" onClick={onClose} aria-label="Cerrar filtros" className={`-mr-2 -mt-1 flex size-11 cursor-pointer items-center justify-center rounded-full text-ink hover:bg-surface-muted ${FOCUS_RING}`}>
          <X aria-hidden="true" className="h-6 w-6" />
        </button>
      </div>
      )}

      <div className={`flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-6 pb-2 ${sheetTop ? 'pt-5' : 'pt-2'}`}>
        {allOperations && (
          <section className="flex flex-col gap-2.5">
            <h3 id="filtros-operacion" className={LABEL}>{MAP_ALL_WORDS.operation}</h3>
            <div role="group" aria-labelledby="filtros-operacion" className="grid grid-cols-3 gap-2">
              {([
                [null, MAP_ALL_WORDS.all],
                ['venta', MAP_ALL_WORDS.buy],
                ['alquiler', MAP_ALL_WORDS.rent],
              ] as const).map(([op, label]) => (
                <button key={label} type="button" aria-pressed={draft.operationType === op} onClick={() => setOperation(op)} className={`${CHOICE(draft.operationType === op)} min-w-0! px-2!`}>
                  {label}
                </button>
              ))}
            </div>
          </section>
        )}

        {isAlquiler && (
          <section className="flex flex-col gap-2.5">
            <h3 id="filtros-plazo" className={LABEL}>Plazo</h3>
            {/* Wraps in a narrow window (768 px) instead of running past it. */}
            <div role="group" aria-labelledby="filtros-plazo" className="flex flex-wrap gap-2">
              {([null, 'longTerm', 'shortTerm'] as const).map((r) => (
                <button key={r ?? 'todos'} type="button" aria-pressed={draft.rentalDurationType === r} onClick={() => setDuration(r)} className={CHOICE(draft.rentalDurationType === r)}>
                  {r ? RENTAL_DURATION_TYPE_LABELS[r] : 'Todos'}
                </button>
              ))}
            </div>
          </section>
        )}

        <section className="flex flex-col gap-2.5">
          <h3 className={LABEL}>Tipo</h3>
          <div className="flex flex-wrap gap-2">
            {typeChoices.map((t) => (
              <FilterChip key={t} selected={draft.propertyTypes.includes(t)} onToggle={() => toggleType(t)}>
                {PROPERTY_TYPE_LABELS[t]}
              </FilterChip>
            ))}
          </div>
        </section>

        {allOperations ? (
          // FIX-O-w / FIX-P-w: the price follows the kind and, to rent, the Plazo (batches O and P).
          <section className="flex flex-col gap-2.5">
            <h3 className={LABEL}>{priceHeading(draft)}</h3>
            {priceHint(draft) !== null ? (
              <p className="text-base leading-6 text-ink">{priceHint(draft)}</p>
            ) : (
              priceBoxes
            )}
          </section>
        ) : (
          <section className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-3">
              <h3 className={LABEL}>Precio</h3>
              <SegmentedControl
                label="Moneda del precio"
                className="w-[150px]"
                options={[{ value: 'USD', label: 'US$' }, { value: 'PEN', label: 'S/' }]}
                value={draft.priceCurrency}
                onChange={(c) => setDraft((d) => ({ ...d, priceCurrency: c }))}
              />
            </div>
            {priceBoxes}
          </section>
        )}

        <section className="flex flex-col gap-2.5">
          <h3 className={LABEL}>Habitaciones</h3>
          {/* Todas takes its own width; 1+ to 4+ share the rest — one row even at 768 px. */}
          <div className="grid grid-cols-[auto_repeat(4,minmax(0,1fr))] gap-1.5">
            {BEDROOM_CHOICES.map((c) => (
              <button key={c.label} type="button" aria-pressed={(draft.bedroomsMin ?? null) === c.value} onClick={() => setDraft((d) => ({ ...d, bedroomsMin: c.value }))} className={`${CHOICE((draft.bedroomsMin ?? null) === c.value)} px-2.5!`}>
                {c.label}
              </button>
            ))}
          </div>
        </section>

        <section className="flex flex-col gap-2.5">
          <h3 className={LABEL}>Publicado por</h3>
          <div className="flex flex-wrap gap-2">
            {PUBLISHED_BY_CHOICES.map((c) => (
              <button key={c.label} type="button" aria-pressed={(draft.publishedBy ?? null) === c.value} onClick={() => setDraft((d) => ({ ...d, publishedBy: c.value }))} className={CHOICE((draft.publishedBy ?? null) === c.value).replace('flex-1', 'flex-none')}>
                {c.label}
              </button>
            ))}
          </div>
        </section>
      </div>

      {/* Narrow panel (768 px computers): the count button on its own line, full
          width, Limpiar under it — the label never runs past the panel. */}
      <div className={`@container border-t border-border px-6 pt-4 ${sheet ? 'pb-[calc(1rem+env(safe-area-inset-bottom,0px))]' : 'pb-5'}`}>
      <div className="flex flex-col-reverse gap-1.5 @min-[340px]:flex-row @min-[340px]:items-center @min-[340px]:gap-3">
        {!sheetTop && limpiar}
        <Button variant="main" size="sm" className="min-w-0 flex-1" onClick={() => onApply(draft)}>
          {showResultsLabel(count)}
        </Button>
      </div>
      </div>
    </div>
  )
}
