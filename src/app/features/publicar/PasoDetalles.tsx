// Paso 2 · Detalles (concept w-x-pub2, m-w-pub2): ¿Vendes o alquilas?, the
// type, the counters it has (0 shown as typed, ADR-053), the area with commas
// as it is typed (ADR-061), and the description.
import { useId } from 'react'
import { AlertCircle, Minus, Plus } from 'lucide-react'
import { FilterChip, Switch, TextField } from '@/app/components/ui'
import { FOCUS_RING, FIELD_FOCUS } from '@/app/components/ui/states'
import { useListingFormStore } from '@/stores/listingFormStore'
import { MAX_COUNT, minBedrooms, descriptionHint, MAX_DESCRIPTION } from '@/schemas/listingSchema'
import { parseLocaleNumber } from '@/lib/localeNumber'
import { formatLocaleNumberText, formatSavedNumber, useGroupedNumberBox } from '@/lib/groupedNumber'
import { TYPE_CHOICES, dealFields, dealOf, fieldsFor, typeFields, type Deal, type StepErrors } from './wizardModel'

const LABEL = 'font-sans text-sm font-medium uppercase tracking-[0.6px] text-ink-secondary'

function FieldError({ text, id }: { text?: string; id?: string }) {
  if (!text) return null
  return (
    <p id={id} data-wizard-error className="flex items-start gap-1.5 font-sans text-[14px] leading-[19px] text-error-strong">
      <AlertCircle aria-hidden="true" className="mt-px h-4 w-4 shrink-0 text-error" />
      <span>{text}</span>
    </p>
  )
}

/** Vendo / Alquilo: the chosen one in green, on phone and computer (brand rule). */
function DealChoice({ value, onChange }: { value: Deal | null; onChange: (d: Deal) => void }) {
  const options: Array<{ v: Deal; label: string }> = [{ v: 'venta', label: 'Vendo' }, { v: 'alquiler', label: 'Alquilo' }]
  return (
    <div role="radiogroup" aria-label="¿Vendes o alquilas?" className="flex w-full rounded-full bg-surface-muted p-1 sm:w-[340px]">
      {options.map((o) => {
        const on = value === o.v
        return (
          <button
            key={o.v}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o.v)}
            className={`h-11 flex-1 cursor-pointer rounded-full font-sans text-base font-medium transition-colors duration-150 ${
              on ? 'bg-secondary text-white' : 'text-ink-secondary hover:bg-white/60 hover:text-ink'
            } ${FOCUS_RING}`}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}

/** − n + : a count, nothing to type into (ADR-043 D4). */
function Counter({ label, value, min, onChange }: { label: string; value: number | null; min: number; onChange: (n: number) => void }) {
  const word = label.toLowerCase()
  const btn = `inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full bg-white text-secondary inset-ring-[1.5px] inset-ring-separator transition-colors hover:bg-green-soft disabled:cursor-not-allowed disabled:text-ink-tertiary disabled:hover:bg-white ${FOCUS_RING}`
  return (
    <div className="flex items-center justify-between gap-3 py-2.5 lg:flex-col lg:items-start lg:gap-2 lg:py-0">
      <span className="text-base text-ink lg:font-sans lg:text-sm lg:font-medium lg:uppercase lg:tracking-[0.6px] lg:text-ink-secondary">{label}</span>
      <div className="flex items-center gap-3">
        <button type="button" aria-label={`Menos ${word}`} disabled={value == null || value <= min} onClick={() => value != null && onChange(Math.max(min, value - 1))} className={btn}>
          <Minus aria-hidden="true" className="h-5 w-5" strokeWidth={2} />
        </button>
        <span aria-live="polite" data-testid={`contador-${word}`} className="min-w-6 text-center font-sans text-[20px] font-medium text-ink">
          {value ?? '—'}
        </span>
        <button type="button" aria-label={`Más ${word}`} disabled={value != null && value >= MAX_COUNT} onClick={() => onChange(value == null ? Math.max(min, 1) : Math.min(MAX_COUNT, value + 1))} className={btn}>
          <Plus aria-hidden="true" className="h-5 w-5" strokeWidth={2} />
        </button>
      </div>
    </div>
  )
}

/**
 * `section` (PUB-04b): drawn inside Editar's "Detalles" card — no page title,
 * the card names it.
 */
export default function PasoDetalles({ errors, showErrors, section = false }: { errors: StepErrors; showErrors: boolean; section?: boolean }) {
  const data = useListingFormStore((s) => s.data)
  const updateData = useListingFormStore((s) => s.updateData)
  const descId = useId()
  const shown = (k: string) => (showErrors ? errors[k] : undefined)

  const area = useGroupedNumberBox(formatSavedNumber(data.totalAreaInSquareMeters), (text) => {
    const n = parseLocaleNumber(text)
    updateData({ totalAreaInSquareMeters: typeof n === 'number' && Number.isFinite(n) ? n : null })
  })

  const deal = dealOf(data)
  const type = data.propertyType
  const f = fieldsFor(type)
  const hint = descriptionHint(data.description)
  const descError = shown('description') ? (hint ?? errors.description) : undefined

  return (
    <div>
      {!section && (
        <h1 className="font-serif text-[28px] font-normal leading-[34px] text-ink lg:text-[34px] lg:leading-10">
          <span className="hidden lg:inline">Cuéntanos de la propiedad</span>
          <span className="lg:hidden">Detalles</span>
        </h1>
      )}

      <div className={`${section ? '' : 'mt-5 max-w-[640px]'} flex flex-col gap-6`}>
        <section className="flex flex-col gap-2.5">
          <span className={LABEL}>¿Vendes o alquilas?</span>
          <DealChoice value={deal} onChange={(d) => updateData(dealFields(d, data))} />
          <FieldError text={shown('operationType')} />
        </section>

        <section className="flex flex-col gap-2.5">
          <span className={LABEL} id="tipo-label">¿Qué es?</span>
          <div role="group" aria-labelledby="tipo-label" className="flex flex-wrap gap-2">
            {TYPE_CHOICES.map((t) => (
              <FilterChip key={t.value} selected={type === t.value} onToggle={() => updateData(typeFields(t.value, useListingFormStore.getState().data))}>
                {t.label}
              </FilterChip>
            ))}
          </div>
          <FieldError text={shown('propertyType')} />
        </section>

        {(f.rooms || f.baths || f.parking) && (
          <section className="flex flex-col">
            <div className="divide-y divide-border lg:flex lg:gap-8 lg:divide-y-0">
              {f.rooms && (
                <Counter label="Habitaciones" value={data.bedroomCount} min={minBedrooms(type)} onChange={(n) => updateData({ bedroomCount: n })} />
              )}
              {f.baths && (
                <Counter label="Baños" value={data.bathroomCount} min={f.rooms ? 1 : 0} onChange={(n) => updateData({ bathroomCount: n })} />
              )}
              {f.parking && (
                <Counter label="Cocheras" value={data.availableParkingSpaces} min={0} onChange={(n) => updateData({ availableParkingSpaces: n })} />
              )}
            </div>
            <div className="mt-1.5">
              <FieldError text={shown('bedroomCount') ?? shown('bathroomCount') ?? shown('availableParkingSpaces')} />
            </div>
          </section>
        )}

        {f.privateBath && (
          <Switch
            label="Tiene baño propio"
            checked={data.hasPrivateBathroom}
            onChange={(next) => updateData({ hasPrivateBathroom: next })}
          />
        )}

        <div className="sm:max-w-[320px]">
          <TextField
            label={type === 'terreno' ? 'Área del terreno' : 'Área'}
            inputMode="decimal"
            placeholder="Ej: 120"
            suffix="m²"
            error={shown('totalAreaInSquareMeters')}
            {...area.inputProps}
            onBlur={() => {
              const t = formatLocaleNumberText(area.text)
              if (t !== null && t !== area.text) area.setText(t)
            }}
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor={descId} className={LABEL}>Descripción</label>
          <textarea
            id={descId}
            rows={4}
            value={data.description}
            maxLength={MAX_DESCRIPTION * 2}
            placeholder="Cómo es, qué tiene cerca, qué la hace especial."
            aria-invalid={descError ? 'true' : undefined}
            aria-describedby={`${descId}-help`}
            onChange={(e) => updateData({ description: e.target.value })}
            className={`min-h-[112px] w-full resize-y rounded-chip bg-white px-3.5 py-3 font-sans text-base leading-6 text-ink outline-none placeholder:text-ink-tertiary ${
              descError ? 'inset-ring-2 inset-ring-error' : `inset-ring-1 inset-ring-separator hover:inset-ring-ink-tertiary ${FIELD_FOCUS}`
            }`}
          />
          <div id={`${descId}-help`}>
            {descError ? <FieldError text={descError} /> : hint && <p className="font-sans text-[14px] leading-[19px] text-ink-secondary">{hint}</p>}
          </div>
        </div>
      </div>
    </div>
  )
}
