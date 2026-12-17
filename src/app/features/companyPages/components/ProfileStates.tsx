// PRO-11 — the new states of the inmobiliaria page and the asesor profile
// (concept batch B/E, behind `webProfileStates`):
//   - PageGone: a link to an inmobiliaria that closed (w-gone-agency, app B33) or
//     an asesor who is no longer on Oqupa (w-gone-agent, app B34). The same look
//     as GAP-01's «Esta propiedad ya no está en Oqupa»: a white card in the middle
//     on a computer, the words alone near the top on a phone. Nothing of the old
//     page is shown. Search engines still get a 404 from the server
//     (renderListingMeta), which this page does not change.
//   - NoListingsYet: «Aún no publica propiedades» in place of the list and the map
//     (w-store-empty, w-agent-empty; batch B note 6).
//   - OwnProfileBanner / OwnRatingCount: what only the asesor sees on his own
//     profile (w-agent-own; the app's «Tu perfil»).
import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { Building2, Eye, House, User } from 'lucide-react'
import { FOCUS_RING } from '@/app/components/ui/states'

/**
 * The directory's two tabs (DISC-31, concept w-inm / w-x-agents) — the same
 * address as the phone bar's Inmobiliarias tab (BottomTabs INMOBILIARIAS_PATH).
 */
export const DIRECTORY_AGENCIES = '/inmobiliarias'
export const DIRECTORY_AGENTS = '/inmobiliarias?ver=asesores'

const GONE = {
  inmobiliaria: {
    Icon: Building2,
    title: 'Esta inmobiliaria ya no está en Oqupa',
    line: 'Hay otras en el directorio de Piura.',
    button: 'Ver inmobiliarias',
    to: DIRECTORY_AGENCIES,
  },
  asesor: {
    Icon: User,
    title: 'Este asesor ya no está en Oqupa',
    line: 'Hay otros en el directorio de Piura.',
    button: 'Ver asesores',
    to: DIRECTORY_AGENTS,
  },
} as const

export type GoneKind = keyof typeof GONE

export function PageGone({ kind }: { kind: GoneKind }) {
  const g = GONE[kind]
  useEffect(() => {
    document.title = `${g.title} - Oqupa`
  }, [g.title])
  return (
    <div className="flex min-h-screen justify-center bg-background px-7 pt-[150px] pb-16 md:items-center md:px-4 md:pt-20" data-testid="page-gone">
      <div className="flex w-full max-w-[560px] flex-col items-center gap-3 text-center md:rounded-[var(--radius-card)] md:bg-white md:p-12 md:shadow-card">
        <span aria-hidden="true" className="mb-1 flex size-[76px] items-center justify-center rounded-full bg-green-soft text-secondary">
          <g.Icon className="h-[38px] w-[38px]" strokeWidth={1.8} />
        </span>
        <h1 className="font-serif text-[22px] font-normal leading-[28px] text-ink [text-wrap:balance] md:text-[30px] md:leading-9">{g.title}</h1>
        <p className="font-sans text-[15.5px] leading-[22px] text-ink-secondary md:text-base">{g.line}</p>
        <Link
          to={g.to}
          className={`mt-2.5 inline-flex h-[52px] items-center rounded-full bg-secondary px-[22px] font-sans text-sm font-bold uppercase tracking-[1px] text-white transition-colors hover:bg-green-d ${FOCUS_RING}`}
        >
          {g.button}
        </Link>
      </div>
    </div>
  )
}

/**
 * «Aún no publica propiedades». The drawing adds «Síguela y te avisamos apenas
 * publique la primera.» beside a SEGUIR button; the website has no SEGUIR yet
 * (ACC-09 is server only), so that line waits for it rather than promise a
 * button that is not there.
 */
export function NoListingsYet({ followLine }: { followLine?: string }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-card bg-white px-6 py-12 text-center shadow-card md:py-16" data-testid="no-listings-yet">
      <span aria-hidden="true" className="mb-1 flex size-[72px] items-center justify-center rounded-full bg-green-soft text-secondary">
        <House className="h-9 w-9" strokeWidth={1.8} />
      </span>
      <p className="font-serif text-[22px] font-normal leading-7 text-ink">Aún no publica propiedades</p>
      {followLine && <p className="max-w-[420px] font-sans text-base text-ink-secondary">{followLine}</p>}
    </div>
  )
}

/** «Así ven tu perfil» over his own profile, with «Editar mi perfil». */
export function OwnProfileBanner() {
  return (
    <div className="mb-4 flex items-center gap-3 rounded-card bg-green-soft px-4 py-3 md:mb-5 md:px-5" data-testid="own-profile-banner">
      <Eye aria-hidden="true" className="h-5 w-5 flex-none text-green-d" strokeWidth={2} />
      <span className="grow font-sans text-base font-medium text-green-d">Así ven tu perfil</span>
      <Link to="/app/profile" className={`flex-none rounded font-sans text-[15px] font-medium text-green-d underline ${FOCUS_RING}`}>
        Editar mi perfil
      </Link>
    </div>
  )
}

export const RATERS_TO_SHOW = 5

/** «Tus calificaciones · 3 de 5 personas», only below 5 (ADR-084: the stars show from 5). */
export function OwnRatingCount({ count }: { count: number }) {
  const n = Math.min(Math.max(0, count), RATERS_TO_SHOW)
  return (
    <div className="w-full rounded-card bg-surface-muted p-4 text-left" data-testid="own-rating-count">
      <p className="font-sans text-sm font-medium uppercase tracking-[0.6px] text-ink-secondary">Tus calificaciones</p>
      <p className="mt-1.5 font-serif text-[22px] font-normal leading-7 text-ink">{n} de {RATERS_TO_SHOW} personas</p>
      <div
        role="progressbar"
        aria-label="Personas que te calificaron"
        aria-valuemin={0}
        aria-valuemax={RATERS_TO_SHOW}
        aria-valuenow={n}
        className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white"
      >
        <div className="h-full rounded-full bg-secondary" style={{ width: `${(n / RATERS_TO_SHOW) * 100}%` }} />
      </div>
      <p className="mt-2 font-sans text-sm text-ink">Tus estrellas aparecen en tu perfil cuando 5 personas te califiquen. Solo tú ves esto.</p>
      <p className="mt-1.5 font-sans text-[13px] text-ink-secondary">Se actualiza cada lunes.</p>
    </div>
  )
}
