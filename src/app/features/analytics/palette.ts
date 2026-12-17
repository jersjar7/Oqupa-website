// ALN-05 (concept w-an-general, w-an-listing, w-stats; builder note 4 of
// batch 2): Analítica's charts use greens only. The concept never colours a
// chart orange or yellow — orange is the brand's action colour, and yellow is
// never a chart fill. Behind the webConceptAlign switch: off, LEGACY (the
// colours as built). Every class is written out in full so Tailwind 4 puts it
// in the stylesheet (see placesMapColors.test).
import { useConceptAlign } from '@/lib/conceptAlign'

export interface ChartPalette {
  /** De verla a escribirte: one fill per step, first to last. */
  funnel: readonly string[]
  /** "Yours": your bar in the zone, your price range, your tenths. */
  mine: string
  /** The zone's median bar. */
  median: string
  /** The other price ranges in "Precio y búsquedas". */
  others: string
  /** A district with searches and no listing ("Qué buscan en tu zona"). */
  demandNone: string
  /** The outline of your own districts on "Dónde están quienes miran" (a CSS colour). */
  mineOutline: string
  /** The legend's swatch for that outline (a border class). */
  mineOutlineSwatch: string
  /** The dot by each change note under "Las abrieron, por día". */
  noteDot: string
  /** The heat map's ramp, light to dark (colour token names). */
  heat: readonly string[]
  /** Comparar's four lines, by slot (colour token name and line pattern). */
  series: readonly { color: string; dash: string | undefined }[]
}

export const LEGACY: ChartPalette = {
  funnel: ['bg-secondary', 'bg-secondary/70', 'bg-accent', 'bg-primary', 'bg-primary-hover'],
  mine: 'bg-primary',
  median: 'bg-secondary',
  others: 'bg-secondary',
  demandNone: 'bg-primary',
  mineOutline: 'var(--color-primary)',
  mineOutlineSwatch: 'border-primary',
  noteDot: 'bg-primary',
  heat: ['accent', 'boost', 'primary', 'primary-hover'],
  series: [
    { color: 'secondary', dash: undefined },
    { color: 'ink', dash: undefined },
    { color: 'primary', dash: '6 4' },
    { color: 'map-3', dash: '2 3' },
  ],
}

export const GREENS: ChartPalette = {
  // Pale to dark, as the concept's funnel (lib/charts.js: gs, g2, g, gd).
  funnel: ['bg-map-2', 'bg-map-3', 'bg-secondary', 'bg-green-d', 'bg-map-5'],
  mine: 'bg-map-5',
  median: 'bg-map-3',
  others: 'bg-map-3',
  demandNone: 'bg-map-2',
  // The concept outlines your district in ink (an-listing-places).
  mineOutline: 'var(--color-ink)',
  mineOutlineSwatch: 'border-ink',
  noteDot: 'bg-ink',
  heat: ['map-2', 'map-3', 'map-4', 'map-5'],
  // Green, ink, light green (concept w-an-compare); the third and fourth
  // keep their own line pattern, so colour is never the only difference.
  series: [
    { color: 'secondary', dash: undefined },
    { color: 'ink', dash: undefined },
    { color: 'map-3', dash: '6 4' },
    { color: 'map-5', dash: '2 3' },
  ],
}

export function useChartPalette(): ChartPalette {
  return useConceptAlign() ? GREENS : LEGACY
}
