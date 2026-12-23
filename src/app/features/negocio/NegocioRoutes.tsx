// NEG-20 — /app and /app/listings for an inmobiliaria's member: the business
// Resumen and Propiedades in place of Mi panel and Mis propiedades (the plan:
// "extends today's Dashboard and ListingsPage"). Everyone else, and everyone
// while the switches are off (production), gets exactly the page they had.
import { lazy, Suspense, type ReactNode } from 'react'
import { Navigate, useLocation, useParams, useSearchParams } from 'react-router-dom'
import { PageSkeleton } from '@/app/components/ui/EmptyState'
import DashboardPage from '@/app/features/dashboard/pages/DashboardPage'
import ListingsPage from '@/app/features/listings/pages/ListingsPage'
import { useNegocioPages } from './negocioSwitches'
import ResumenPage from './pages/ResumenPage'
import PropiedadesPage from './pages/PropiedadesPage'
import GruposPage from './pages/GruposPage'
import GrupoPage from './pages/GrupoPage'
import { useIndepNegocio } from '@/app/features/negocioFree/negocioFreeSwitch'
import { useGratisInm } from '@/app/features/negocioFree/useGratisInm'
import { useNegocioPlanRead } from './useNegocioPlan'
import { useCapabilitySwitch } from '@/lib/capabilitySwitches'
import { useAccountContext } from '@/app/features/account/accountContext'
import { CLOSED_STATE_KEY, useTitularNoticeOn } from '@/app/features/inmobiliariaClose/closeSwitches'
import DestacadaReturn from '@/app/features/destacar/DestacadaReturn'

// Analítica stays out of the first download (charts, maps): App.tsx wraps the route in Suspense.
const AnalyticsPage = lazy(() => import('@/app/features/analytics/pages/AnalyticsPage'))
const AnaliticaNegocioPage = lazy(() => import('./pages/AnaliticaNegocioPage'))
// PRO-14: only an independent asesor (switch on) downloads his Resumen.
const ResumenIndepPage = lazy(() => import('@/app/features/negocioFree/pages/ResumenIndepPage'))
// PRO-15: a Gratis inmobiliaria's Resumen and the locked Negocio pages (switch webNegocioFree).
const ResumenGratisPage = lazy(() => import('@/app/features/negocioFree/pages/ResumenGratisPage'))
const LockedNegocioPage = lazy(() => import('@/app/features/negocioFree/pages/LockedNegocioPage'))
// PLN-03: downloaded only while their switch is on / right after a close.
// NEG-32: an administradora's pages once her Negocio plan ended (H2 Resumen, H3 Analítica); the asesor's banner (H6).
const ResumenLapsedPage = lazy(() => import('@/app/features/planLapse/ResumenLapsedPage'))
const AnaliticaLapsedPage = lazy(() => import('@/app/features/planLapse/AnaliticaLapsedPage'))
const LapsedMemberBanner = lazy(() => import('@/app/features/planLapse/LapsedMemberBanner'))
const SinTitularBanner = lazy(() => import('@/app/features/inmobiliariaClose/SinTitularBanner'))
const CerradaDialog = lazy(() => import('@/app/features/inmobiliariaClose/CerradaDialog'))

const Waiting = () => <div className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 lg:px-8"><PageSkeleton rows={3} /></div>

function Pick({ negocio, before }: { negocio: (n: Extract<ReturnType<typeof useNegocioPages>, { status: 'on' }>) => ReactNode | null; before: ReactNode }) {
  const n = useNegocioPages()
  if (n.status === 'loading') return <Waiting />
  if (n.status === 'off') return <>{before}</>
  return <>{negocio(n) ?? before}</>
}

/**
 * /app: the Resumen for an admin (while team numbers are on), else Mi panel.
 * PRO-14: an independent asesor's own Resumen while `webNegocioFree` is on.
 * PRO-15: a Gratis inmobiliaria's administradora gets hers (F57).
 */
export function NegocioHome() {
  const indep = useIndepNegocio()
  const gratis = useGratisInm()
  // `checking`: her plan is still being read — the business Resumen shows meanwhile (its own skeleton first).
  if (indep === 'loading' || gratis.status === 'loading') return <Waiting />
  if (indep === 'on') return <Suspense fallback={<Waiting />}><ResumenIndepPage /></Suspense>
  if (gratis.status === 'on') return <Suspense fallback={<Waiting />}><ResumenGratisPage inmId={gratis.inmId} inmName={gratis.inmName} /></Suspense>
  return (
    <>
      <MemberNotice />
      <div className="mx-auto w-full max-w-7xl px-4 pt-6 empty:hidden sm:px-6 sm:pt-8 lg:px-8"><Suspense fallback={null}><LapsedMemberBanner /></Suspense></div>
      <Pick before={<DashboardPage />} negocio={(n) => (n.resumen ? <ResumenOrLapsed inmId={n.inmId} inmName={n.inmName} /> : null)} />
    </>
  )
}

/**
 * NEG-32 (H2): the business Resumen, or «Tu plan Negocio terminó» once the plan ended (while the website sells Negocio,
 * `negocioBilling`). The plan is read first so the numbers page is never asked for what a lapsed plan refuses.
 */
function ResumenOrLapsed({ inmId, inmName }: { inmId: string; inmName: string }) {
  // Switch off (or not read yet — the shell reads it first, so it is cached): the page she always had, nothing asked.
  const billing = useCapabilitySwitch('negocioBilling')
  const plan = useNegocioPlanRead(billing ? inmId : null)
  if (plan === undefined) return <Waiting />
  if (billing && plan === 'paused') return <Suspense fallback={<Waiting />}><ResumenLapsedPage inmId={inmId} /></Suspense>
  return <ResumenPage inmId={inmId} inmName={inmName} />
}

/** NEG-32 (H3): Analítica for an administradora whose plan ended. */
function AnaliticaOrLapsed({ inmId, inmName, role }: { inmId: string; inmName: string; role: 'admin' | 'asesor' }) {
  const billing = useCapabilitySwitch('negocioBilling')
  const plan = useNegocioPlanRead(billing && role === 'admin' ? inmId : null)
  if (plan === undefined) return <Waiting />
  if (billing && role === 'admin' && plan === 'paused') return <Suspense fallback={<Waiting />}><AnaliticaLapsedPage inmName={inmName} /></Suspense>
  return <AnaliticaNegocioPage inmId={inmId} inmName={inmName} role={role} />
}

/** PLN-03 (F79/F80): a member's notice when her inmobiliaria has no titular, or she is the chosen heir. */
function MemberNotice() {
  const on = useTitularNoticeOn()
  const { ctx } = useAccountContext()
  if (!on || ctx?.kind !== 'member') return null
  return (
    <div className="mx-auto w-full max-w-7xl px-4 pt-6 empty:hidden sm:px-6 sm:pt-8 lg:px-8">
      <Suspense fallback={null}><SinTitularBanner inmId={ctx.inmId} inmName={ctx.inmName} /></Suspense>
    </div>
  )
}

/** PLN-03 (F71): «Cerraste …», only right after closing an inmobiliaria. */
function ClosedNotice() {
  const { state } = useLocation()
  if (!(state as Record<string, unknown> | null)?.[CLOSED_STATE_KEY]) return null
  return <Suspense fallback={null}><CerradaDialog /></Suspense>
}

/** /app/listings: Propiedades for a member, else Mis propiedades. */
export function NegocioListings() {
  return (
    <>
      <Pick before={<ListingsPage />} negocio={(n) => <PropiedadesPage inmId={n.inmId} inmName={n.inmName} role={n.role} groups={n.groups} />} />
      <ClosedNotice />
      {/* PUB-25: «Destacada», back from Stripe (?destacada=<id>). */}
      <DestacadaReturn />
    </>
  )
}

/**
 * /app/analitica (NEG-24): the inmobiliaria's Analítica for a member while team
 * numbers are on — an admin gets General and Equipo, an asesor only her homes.
 * `?personal=1` keeps a member's own page (her personal listings, ADR-058).
 */
export function NegocioAnalytics() {
  const [params] = useSearchParams()
  const personal = params.get('personal') === '1'
  const gratis = useGratisInm()
  // PRO-15 (F58): on Gratis the page is the locked one. `?personal=1` keeps her own personal page.
  if (!personal && (gratis.status === 'loading' || gratis.status === 'checking')) return <Waiting />
  if (!personal && gratis.status === 'on') return <Suspense fallback={<Waiting />}><LockedNegocioPage kind="analitica" inmName={gratis.inmName} /></Suspense>
  return (
    <Pick
      before={<AnalyticsPage />}
      negocio={(n) => (n.teamNumbers && !personal ? <AnaliticaOrLapsed inmId={n.inmId} inmName={n.inmName} role={n.role} /> : null)}
    />
  )
}

/**
 * /app/grupos and /app/grupos/:groupId (NEG-37): Grupos and a group's numbers,
 * for an inmobiliaria's admin while `listingGroups` is on. Everyone else, and
 * everyone while it is off, goes to /app — the address did not exist before.
 */
export function NegocioGroups() {
  const gratis = useGratisInm()
  if (gratis.status === 'loading' || gratis.status === 'checking') return <Waiting />
  if (gratis.status === 'on') return <Suspense fallback={<Waiting />}><LockedNegocioPage kind="grupos" inmName={gratis.inmName} /></Suspense>
  return <Pick before={<Navigate to="/app" replace />} negocio={(n) => (n.groups && n.role === 'admin' ? <GruposPage inmId={n.inmId} inmName={n.inmName} /> : null)} />
}

export function NegocioGroup() {
  const { groupId = '' } = useParams()
  return (
    <Pick
      before={<Navigate to="/app" replace />}
      negocio={(n) => (n.groups && n.role === 'admin' && /^[A-Za-z0-9_-]{1,128}$/.test(groupId) ? <GrupoPage key={groupId} inmId={n.inmId} groupId={groupId} /> : null)}
    />
  )
}
