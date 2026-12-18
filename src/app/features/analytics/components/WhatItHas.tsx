import { Link } from 'react-router-dom'
import { Check, Plus } from 'lucide-react'
import type { Features, OwnerListing } from '../types'
import { fmt, shortDay } from '../words'
import { MoreData } from './Section'

const CARD = 'min-w-0 rounded-[20px] border border-border bg-white p-5 shadow-light sm:p-7'
const TITLE = 'font-serif text-[22px] font-normal leading-tight text-ink'
const BUTTON =
  'inline-flex h-10 shrink-0 items-center justify-center rounded-full border-[1.5px] border-secondary px-4 font-sans text-xs font-bold uppercase tracking-[1px] text-secondary hover:border-secondary-hover hover:text-secondary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary focus-visible:ring-offset-2'
const EMAIL = 'admin@oqupa.com'
// Said in full on the first line only; later lines say «La mitad tiene …» (UI review r1 #2).
const HALF = 'La mitad tiene'
const HALF_FULL = 'La mitad de las parecidas que más se abren tiene'

/** The sentence when there is too little to tell (NEG-00: "Necesitamos más datos…"). */
export function featuresMoreData(f: Features | undefined, district: string | null, days = 'en estos días'): string {
  if (!f) return 'Necesitamos más datos: esto aparece desde la próxima actualización.'
  if (f.status === 'too-few-owners') {
    return `Necesitamos más datos: las propiedades parecidas${district ? ` en ${district}` : ''} son de muy pocos dueños para mostrar lo que tienen.`
  }
  // No count of homes (hostile review #1): how many were opened would tell about a competitor's.
  if (f.status === 'too-few') return `Necesitamos más datos: aún hay pocas propiedades parecidas abiertas ${days}.`
  return 'Necesitamos más datos.'
}

export interface Row { title: string; sub?: string; button: string }

/**
 * Facts only, never a grade (NEG-00, ADR-022): what it is short of beside what half of the most opened have, and what it has.
 * PUB-40's card in Resumen has the full words in its title, so it keeps «La mitad tiene» on every line (`fullFirst` false).
 */
export function rowsOf(f: Extract<Features, { status: 'ok' }>, fullFirst = true): { missing: Row[]; has: string[] } {
  const missing: Row[] = []
  const has: string[] = []
  const { photos, words, amenities } = f
  if (photos.typical !== null && photos.mine < photos.typical) {
    missing.push({ title: `Fotos: tiene ${fmt(photos.mine)}`, sub: `${HALF} ${fmt(photos.typical)} o más.`, button: 'Agregar fotos' })
  } else if (photos.mine > 0) has.push(`${fmt(photos.mine)} ${photos.mine === 1 ? 'foto' : 'fotos'}`)
  if (words.typical !== null && words.mine < words.typical) {
    missing.push({ title: `Descripción: ${fmt(words.mine)} ${words.mine === 1 ? 'palabra' : 'palabras'}`, sub: `${HALF} ${fmt(words.typical)} palabras o más.`, button: 'Editar' })
  } else if (words.mine > 0) has.push(`Descripción de ${fmt(words.mine)} ${words.mine === 1 ? 'palabra' : 'palabras'}`)
  if (amenities.typical !== null && amenities.mine < amenities.typical) {
    missing.push({ title: `Características: ${fmt(amenities.mine)} ${amenities.mine === 1 ? 'marcada' : 'marcadas'}`, sub: `${HALF} ${fmt(amenities.typical)} o más.`, button: 'Editar' })
  } else if (amenities.mine > 0) has.push(`${fmt(amenities.mine)} ${amenities.mine === 1 ? 'característica marcada' : 'características marcadas'}`)
  if (f.has.price) has.push('Precio visible')
  else missing.push({ title: 'Precio: no lo muestra', button: 'Editar' })
  if (f.has.area) has.push('Metros indicados')
  else missing.push({ title: 'Metros: no los indica', button: 'Editar' })
  if (f.has.rooms === true) has.push('Dormitorios y baños')
  else if (f.has.rooms === false) missing.push({ title: 'Dormitorios y baños: no los indica', button: 'Editar' })
  const first = missing.find((m) => m.sub)
  if (fullFirst && first?.sub) first.sub = first.sub.replace(HALF, HALF_FULL)
  return { missing, has }
}

/** NEG-08 (board w-an-health) — «Lo que tiene»: counts and facts, never "mejor", "peor" or a score. */
export default function WhatItHas({ features, listing, from, to }: { features: Features | undefined; listing: OwnerListing; from: string; to: string }) {
  const days = `del ${shortDay(from)} al ${shortDay(to)}`
  const edit = `/app/listings/${listing.id}/edit`
  const subject = encodeURIComponent(`Lo que tiene — ${listing.name} (${listing.id})`)
  const side = listing.operationType === 'alquiler' ? 'alquiler' : 'venta'
  const ok = features && features.status === 'ok' ? features : null
  const rows = ok ? rowsOf(ok) : null
  return (
    <section className={CARD} data-testid="listing-has">
      <h2 className={TITLE}>Lo que tienen las parecidas que más se abren</h2>
      <p className="mt-1 text-[15px] text-ink">
        ¿Algo no es así?{' '}
        <a href={`mailto:${EMAIL}?subject=${subject}`} className="font-medium text-secondary underline underline-offset-2 hover:text-secondary-hover">Avísanos</a>.
      </p>
      {!ok || !rows ? (
        <div className="mt-4"><MoreData text={featuresMoreData(features, listing.district, days)} /></div>
      ) : (
        <>
          {rows.missing.length === 0 && (
            <p className="mt-4 border-t border-border pt-4 text-[15px] text-ink" data-testid="has-nothing-missing">
              Tiene al menos lo que tiene la mitad de las parecidas que más se abren.
            </p>
          )}
          {rows.missing.length > 0 && (
            <ul className="mt-4 divide-y divide-border border-t border-border">
              {rows.missing.map((r) => (
                <li key={r.title} data-testid="has-missing" className="flex items-start gap-4 py-4">
                  {/* A mark, not a button (UI review r1 #3): bare and small. */}
                  <Plus className="mt-0.5 h-5 w-5 shrink-0 text-ink-secondary" strokeWidth={2.2} aria-hidden="true" />
                  {/* On a phone the button sits under its line, every row alike; beside it from 640 px. */}
                  <div className="flex min-w-0 flex-1 flex-col items-start gap-3 sm:min-h-10 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                    <div className="min-w-0">
                      <p className="text-[15px] font-medium text-ink">{r.title}</p>
                      {r.sub && <p className="text-sm text-ink-secondary">{r.sub}</p>}
                    </div>
                    <Link to={edit} className={BUTTON}>{r.button}</Link>
                  </div>
                </li>
              ))}
            </ul>
          )}
          {rows.has.length > 0 && (
            <div className="mt-5" data-testid="has-already">
              <h3 className="font-sans text-sm font-medium uppercase tracking-[0.5px] text-ink-secondary">Ya tiene</h3>
              <ul className="mt-3 grid gap-x-6 gap-y-2.5 sm:grid-cols-2">
                {rows.has.map((t) => (
                  <li key={t} className="flex items-center gap-2 text-[15px] text-ink">
                    <Check className="h-[17px] w-[17px] shrink-0 text-secondary" strokeWidth={2.4} aria-hidden="true" />
                    <span>{t}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <p className="mt-5 font-serif text-xs font-light italic leading-snug text-ink-tertiary">
            Parecidas: del mismo tipo, en {side}, en {listing.district ?? 'el mismo distrito'}, de otros dueños, abiertas {days} (al menos 10). Las que más se abren son la mitad con más aperturas.
          </p>
        </>
      )}
    </section>
  )
}
