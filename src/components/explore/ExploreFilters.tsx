import {
  PROPERTY_TYPE_LABELS,
  OPERATION_TYPE_LABELS,
  RENTAL_DURATION_TYPE_LABELS,
  VENTA_PROPERTY_TYPES,
  ALQUILER_LONG_TERM_PROPERTY_TYPES,
  ALQUILER_SHORT_TERM_PROPERTY_TYPES,
  ALQUILER_ALL_PROPERTY_TYPES,
  isAlquilerOnlyType,
  type PropertyType,
  type RentalDurationType,
} from '@/types/enums'
import type { MapFilters } from '@/types/explore'
import { priceRangeInvalid } from '@/lib/map/filterCount'

interface ExploreFiltersProps {
  filters: MapFilters
  setFilters: React.Dispatch<React.SetStateAction<MapFilters>>
  resultCount: number
  total: number
  layout?: 'horizontal' | 'vertical'
  /** False where Venta / Alquiler is already shown beside it (MapFilterBar). */
  showOperation?: boolean
  /** False where the count is already on screen (the list's heading). */
  showCount?: boolean
}

export default function ExploreFilters({
  filters,
  setFilters,
  resultCount,
  total,
  layout = 'horizontal',
  showOperation = true,
  showCount = true,
}: ExploreFiltersProps) {
  const isVertical = layout === 'vertical'
  const currencySymbol = filters.priceCurrency === 'PEN' ? 'S/' : 'US$'
  const isAlquiler = filters.operationType === 'alquiler'

  // Determine which property types to show based on filters
  const availablePropertyTypes = filters.operationType === 'venta'
    ? VENTA_PROPERTY_TYPES
    : isAlquiler
      ? (filters.rentalDurationType === 'shortTerm'
        ? ALQUILER_SHORT_TERM_PROPERTY_TYPES
        : filters.rentalDurationType === 'longTerm'
          ? ALQUILER_LONG_TERM_PROPERTY_TYPES
          : ALQUILER_ALL_PROPERTY_TYPES)
      : Object.keys(PROPERTY_TYPE_LABELS)

  return (
    <div className={isVertical ? 'space-y-5' : 'flex flex-wrap items-center gap-3'}>
      {/* Operation type */}
      {showOperation && <div className="flex gap-1.5">
        {/* Venta / Alquiler only — no "Todos": the map shows one or the
            other, like the app (map plan step 4, Jerson 2026-10-24). */}
        {Object.entries(OPERATION_TYPE_LABELS).map(([value, label]) => ({
          value: value as 'venta' | 'alquiler',
          label,
        })).map((opt) => (
          <button
            key={opt.label}
            onClick={() =>
              setFilters((prev) => {
                const cleanedTypes = opt.value === 'venta'
                  ? prev.propertyTypes.filter((t) => !isAlquilerOnlyType(t as PropertyType))
                  : prev.propertyTypes
                return {
                  ...prev,
                  operationType: opt.value,
                  rentalDurationType: opt.value === 'alquiler' ? (prev.rentalDurationType ?? null) : null,
                  propertyTypes: cleanedTypes,
                }
              })
            }
            className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
              filters.operationType === opt.value
                ? 'bg-secondary text-white'
                : 'bg-background-secondary text-text-secondary hover:bg-border'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>}

      {/* Rental duration (only when Alquiler is selected) */}
      {isAlquiler && (
        <>
          {!isVertical && <div className="h-5 w-px bg-border" />}
          <div className="flex gap-1.5">
            <button
              onClick={() =>
                setFilters((prev) => ({ ...prev, rentalDurationType: null }))
              }
              className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                filters.rentalDurationType === null
                  ? 'bg-secondary text-white'
                  : 'bg-background-secondary text-text-secondary hover:bg-border'
              }`}
            >
              Todos
            </button>
            {Object.entries(RENTAL_DURATION_TYPE_LABELS).map(([value, label]) => (
              <button
                key={value}
                onClick={() =>
                  setFilters((prev) => {
                    const duration = value as RentalDurationType
                    const validTypes = duration === 'longTerm'
                      ? ALQUILER_LONG_TERM_PROPERTY_TYPES
                      : ALQUILER_SHORT_TERM_PROPERTY_TYPES
                    return {
                      ...prev,
                      rentalDurationType: duration,
                      propertyTypes: prev.propertyTypes.filter((t) => validTypes.includes(t as PropertyType)),
                    }
                  })
                }
                className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                  filters.rentalDurationType === value
                    ? 'bg-secondary text-white'
                    : 'bg-background-secondary text-text-secondary hover:bg-border'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </>
      )}

      {/* Divider (horizontal only) */}
      {!isVertical && <div className="h-5 w-px bg-border" />}

      {/* Property type */}
      <div className="flex flex-wrap gap-1.5">
        {availablePropertyTypes.map((value) => {
          const label = PROPERTY_TYPE_LABELS[value as keyof typeof PROPERTY_TYPE_LABELS]
          const isActive = filters.propertyTypes.includes(value)
          return (
            <button
              key={value}
              onClick={() =>
                setFilters((prev) => ({
                  ...prev,
                  propertyTypes: isActive
                    ? prev.propertyTypes.filter((t) => t !== value)
                    : [...prev.propertyTypes, value],
                }))
              }
              className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                isActive
                  ? 'bg-secondary text-white'
                  : 'bg-background-secondary text-text-secondary hover:bg-border'
              }`}
            >
              {label}
            </button>
          )
        })}
      </div>

      {/* Divider (horizontal only) */}
      {!isVertical && <div className="h-5 w-px bg-border" />}

      {/* Price range — typed in one currency, dollars by default as in the
          app; each listing is compared in its own currency at the visit's
          rate (audit 2026-11-02, top item 11). */}
      <div className={isVertical ? 'space-y-2' : 'flex items-center gap-2'}>
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-text-secondary">Precio en:</span>
          <div role="radiogroup" aria-label="Moneda del precio" className="flex gap-1">
            {(['USD', 'PEN'] as const).map((c) => {
              const isActive = filters.priceCurrency === c
              return (
                <button
                  key={c}
                  type="button"
                  role="radio"
                  aria-checked={isActive}
                  onClick={() => setFilters((prev) => ({ ...prev, priceCurrency: c }))}
                  className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                    isActive
                      ? 'bg-secondary text-white'
                      : 'bg-background-secondary text-text-secondary hover:bg-border'
                  }`}
                >
                  {c === 'USD' ? 'Dólares (US$)' : 'Soles (S/.)'}
                </button>
              )
            })}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <input
            type="text"
            inputMode="numeric"
            name="priceMin"
            autoComplete="off"
            placeholder={`Mín ${currencySymbol}`}
            aria-label="Precio mínimo"
            value={filters.priceMin != null ? filters.priceMin.toLocaleString('en-US') : ''}
            onChange={(e) => {
              const raw = e.target.value.replace(/[^0-9]/g, '')
              setFilters((prev) => ({
                ...prev,
                priceMin: raw ? Number(raw) : null,
              }))
            }}
            className="w-28 rounded-lg border border-border bg-white px-3 py-1.5 text-sm text-text-primary placeholder:text-text-tertiary focus:border-primary focus:outline-none"
          />
          <span className="text-text-tertiary">—</span>
          <input
            type="text"
            inputMode="numeric"
            name="priceMax"
            autoComplete="off"
            placeholder={`Máx ${currencySymbol}`}
            aria-label="Precio máximo"
            value={filters.priceMax != null ? filters.priceMax.toLocaleString('en-US') : ''}
            onChange={(e) => {
              const raw = e.target.value.replace(/[^0-9]/g, '')
              setFilters((prev) => ({
                ...prev,
                priceMax: raw ? Number(raw) : null,
              }))
            }}
            className="w-28 rounded-lg border border-border bg-white px-3 py-1.5 text-sm text-text-primary placeholder:text-text-tertiary focus:border-primary focus:outline-none"
          />
        </div>
        {priceRangeInvalid(filters) && (
          <p role="alert" className="text-xs text-error-strong">El precio mínimo es mayor que el máximo.</p>
        )}
      </div>

      {/* Result count */}
      {showCount && !isVertical && <div className="h-5 w-px bg-border" />}
      {showCount && (
        <p className="text-sm text-text-secondary">
          <span className="font-bold text-text-primary">{resultCount}</span>
          {' '}de {total} propiedades
        </p>
      )}
    </div>
  )
}
