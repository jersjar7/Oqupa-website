// NEG-28 — «Negocio activo: primeros pasos» (concept F74, Web PDF p. 388): the first thing in Resumen after paying,
// while the account's numbers do not exist yet (they are built each night). Five steps like the app's first-day
// Panel: invite the team, upload the cover, make groups, Modo vitrina. A done step says «Listo»; the tele step has no
// «done» (opening Modo vitrina leaves nothing to read).
import { Link } from 'react-router-dom'
import { ChartColumn, Check } from 'lucide-react'
import { FOCUS_RING } from '@/app/components/ui/states'

export interface FirstStepFlags { cover: boolean; groups: boolean; slug: string | null }

interface Props {
  inmId: string
  seats: number
  used: number
  free: number
  /** Someone besides her is in the team, or an invitation is out. */
  invited: boolean
  /** The company's listings, once counted. */
  propertyCount: number | null
  flags: FirstStepFlags
}

const CARD = 'min-w-0 rounded-[20px] border border-border bg-white shadow-light'
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

export default function PrimerosPasos({ inmId, seats, used, free, invited, propertyCount, flags }: Props) {
  const steps = [
    { key: 'negocio', title: 'Activa Oqupa Negocio', line: `Hoy, con ${plural(seats, 'lugar', 'lugares')}`, done: true },
    { key: 'equipo', title: 'Invita a tu equipo', line: `${free} ${free === 1 ? 'lugar libre' : 'lugares libres'} · ${used} ${used === 1 ? 'persona ya está' : 'personas ya están'}`, done: invited, to: '/app/inmobiliaria/equipo', cta: 'Invitar' },
    { key: 'portada', title: 'Sube la portada de tu página', line: flags.slug ? `La ven en oqupa.com/${flags.slug}` : 'La ven en tu página de Oqupa', done: flags.cover, to: '/app/pagina', cta: 'Subir' },
    { key: 'grupos', title: 'Arma tus grupos', line: 'Por zona, por tipo o como trabajen', done: flags.groups, to: '/app/grupos', cta: 'Crear grupo' },
    { key: 'tele', title: 'Pon tu página en la tele de la oficina', line: 'Modo vitrina', done: false, to: `/inmobiliaria/${inmId}/vitrina`, cta: 'Abrir' },
  ]
  const ready = steps.filter((s) => s.done).length
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)] lg:items-start" data-testid="primeros-pasos">
      <section className={`${CARD} p-5 sm:p-6`} aria-labelledby="primeros-title">
        <div className="flex items-baseline justify-between gap-3">
          <h2 id="primeros-title" className="font-serif text-[20px] font-normal leading-tight text-ink">Primeros pasos</h2>
          <p className="font-sans text-xs text-ink-secondary">{ready} de {steps.length} listos</p>
        </div>
        <div aria-hidden="true" className="mt-3 h-1 rounded-full bg-surface-strong">
          <div className="h-full rounded-full bg-secondary" style={{ width: `${(ready / steps.length) * 100}%` }} />
        </div>
        <ul className="mt-2 divide-y divide-separator">
          {steps.map((s) => (
            <li key={s.key} className="flex items-center gap-3 py-3">
              <span aria-hidden="true" className={`flex size-5 shrink-0 items-center justify-center rounded-full ${s.done ? 'bg-secondary text-white' : 'inset-ring-[1.5px] inset-ring-separator'}`}>
                {s.done && <Check className="h-3 w-3" strokeWidth={3} />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-sans text-sm font-medium text-ink">{s.title}</span>
                <span className="block font-sans text-xs text-ink-secondary">{s.line}</span>
              </span>
              {s.done ? (
                <span className="font-sans text-xs font-medium text-green-d">Listo</span>
              ) : (
                <Link to={s.to!} className={`flex min-h-11 shrink-0 items-center sm:min-h-9 rounded-full border-[1.5px] border-secondary px-4 font-sans text-xs font-bold uppercase tracking-[1px] text-secondary hover:bg-green-soft ${FOCUS_RING}`}>
                  {s.cta}
                </Link>
              )}
            </li>
          ))}
        </ul>
      </section>
      <section className={`${CARD} flex flex-col items-center p-6 text-center`} data-testid="numeros-manana">
        <span aria-hidden="true" className="flex size-14 items-center justify-center rounded-full bg-green-soft text-secondary"><ChartColumn className="h-6 w-6" /></span>
        <h2 className="mt-3 font-serif text-[17px] font-normal leading-snug text-ink">Aquí verás los números de toda tu cuenta</h2>
        <p className="mt-2 font-sans text-xs leading-[18px] text-ink-secondary">
          Desde mañana: cuántas veces se mostraron y abrieron tus {propertyCount ? `${propertyCount} propiedades` : 'propiedades'}, por asesor y por grupo.
        </p>
      </section>
    </div>
  )
}
