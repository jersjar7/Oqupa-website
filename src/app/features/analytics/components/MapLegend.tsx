import { token } from '../tokens'
import { RAMPS, type MapTone } from './DistrictMap'
import { useChartPalette } from '../palette'

/** "Pocas ▮▮▮▮▮ Muchas aperturas" and "Sin color: pocos datos". */
export default function MapLegend({ tone = 'green', low = 'Pocas', high = 'Muchas aperturas', empty = true }: { tone?: MapTone; low?: string; high?: string; empty?: boolean }) {
  const heat = useChartPalette().heat
  return (
    <div className="text-[13px] text-ink-secondary">
      <div className="flex items-center gap-2">
        <span>{low}</span>
        <span className="flex overflow-hidden rounded-full" aria-hidden="true">
          {(tone === 'heat' ? heat : RAMPS[tone]).map((t) => <span key={t} className="h-2.5 w-6" style={{ background: token(t) }} />)}
        </span>
        <span>{high}</span>
      </div>
      {empty && (
        <p className="mt-1.5 flex items-center gap-2">
          <span aria-hidden="true" className="h-2.5 w-2.5 rounded-sm border border-border bg-map-empty" />
          Sin color: pocos datos
        </p>
      )}
    </div>
  )
}
