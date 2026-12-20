import { lazy, Suspense, useMemo } from 'react'
import type { Places } from '../types'
import { fmt } from '../words'
import Section from './Section'
import { Bars } from './PlacesPanel'
import { Shape } from './AnalyticsSkeleton'
import { outlinesUrlFor, usePlaceNames } from '../usePlaceNames'
import type { PlaceRow } from '../mapRows'

const DistrictMap = lazy(() => import('./DistrictMap'))

const GROUP = 'font-sans text-xs font-medium uppercase tracking-wide text-ink-secondary'
const people = (n: number) => (n === 1 ? 'persona' : 'personas')
const named = (rec: Record<string, number>, name: (k: string) => string | null): PlaceRow[] => {
  const rows = Object.entries(rec)
    .map(([key, value]) => ({ key, label: name(key), value }))
    .filter((r): r is { key: string; label: string; value: number } => !!r.label && r.value > 0)
    .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label))
  const total = rows.reduce((s, r) => s + r.value, 0)
  return rows.map((r) => ({ ...r, pct: total > 0 ? Math.round((r.value / total) * 100) : 0 }))
}

/**
 * PE-08 (board an-listing-places / w-an-property after ADR-096) — «Dónde están
 * quienes miran» for one listing, framed on its departamento: the districts of
 * the departamento, the rest of Peru by departamento, outside Peru as one line.
 * People, never finer than a district and never under 3.
 */
export default function PlacesNational({ places, listingDistricts }: { places: Places; listingDistricts?: Array<string | null> }) {
  const { names, index } = usePlaceNames(true)
  const n = places.status !== 'not-recorded' ? places.national : undefined
  const frame = n?.frame ?? 'PE20'
  const frameName = names.department(frame) ?? 'Piura'
  const outlines = outlinesUrlFor(frame, index)
  const districts = useMemo(() => named(n?.districts ?? {}, names.district), [n, names])
  const departments = useMemo(() => named(n?.departments ?? {}, names.department), [n, names])
  if (!n) return null
  const shaded = Object.fromEntries(districts.map((r) => [r.key, r.value]))
  const inFrame = districts.reduce((s, r) => s + r.value, 0) + n.otherDistricts
  void listingDistricts
  return (
    <Section
      title="Dónde están quienes miran"
      subtitle="Personas que vieron tu propiedad. Nunca la ubicación exacta: de tu departamento, solo el distrito; del resto del Perú, solo el departamento. Los lugares con menos de 3 personas no se muestran."
      testId="analytics-places"
    >
      <div className="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        {outlines
          ? (
            <Suspense fallback={<Shape className="h-[320px] w-full rounded-[16px]" />}>
              <DistrictMap level="district" shaded={shaded} outlinesUrl={outlines} frame={frame} className="h-[320px] sm:h-[380px]" label={`Mapa de ${frameName} por distrito: ${districts.map((r) => `${r.label} ${r.value}`).join(', ') || 'pocos datos'}`} />
            </Suspense>
          )
          : <Shape className="h-[320px] w-full rounded-[16px]" />}
        <div>
          <p className={GROUP}>Departamento de {frameName}, por distrito</p>
          <p className="mt-1 font-serif text-lg font-normal text-ink">
            {inFrame ? `${fmt(inFrame)} ${people(inFrame)} en ${frameName}` : `Nadie en ${frameName} con 3 o más personas por distrito todavía`}
          </p>
          <div className="mt-3"><Bars rows={districts.slice(0, 5)} unit={people} testId="analytics-place-bars" /></div>
          {n.otherDistricts > 0 && <p className="mt-3 flex justify-between text-sm text-ink" data-row="other"><span>Otros distritos de {frameName}</span><span className="font-bold">{fmt(n.otherDistricts)}</span></p>}
          {(departments.length > 0 || n.otherDepartments > 0) && (
            <div className="mt-5 border-t border-border pt-4">
              <p className={GROUP}>Resto del Perú, por departamento</p>
              <div className="mt-3"><Bars rows={departments} unit={people} testId="analytics-department-bars" /></div>
              {n.otherDepartments > 0 && <p className="mt-3 flex justify-between text-sm text-ink" data-row="other-departments"><span>Otros departamentos</span><span className="font-bold">{fmt(n.otherDepartments)}</span></p>}
            </div>
          )}
          {n.abroad > 0 && <p className="mt-4 flex justify-between border-t border-border pt-3 text-sm text-ink" data-row="abroad"><span>Fuera del Perú</span><span className="font-bold">{fmt(n.abroad)}</span></p>}
        </div>
      </div>
    </Section>
  )
}
