// STU-UX-NAV — one skeleton per Estudio page, in that page's own shape (box for box with what loads), so a page opened cold never
// jumps: the app shell while the session is read, the switches, the page's code and the page's own data all show the SAME skeleton.
// Staging 2026-12-24 measured four different waiting stages and a layout shift of 0.22; the target is under 0.1.
// The boxes copy the page's own containers and sizes; change one, change the other (the page files point here).
import type { ReactElement, ReactNode } from 'react'
import { InlineSpinner } from '@/app/components/ui/states'
import { SHIMMER } from '@/app/components/ui/EmptyState'

const BAR = `block rounded-md ${SHIMMER}`
const Pulse = ({ testId, className = '', children }: { testId: string; className?: string; children: ReactNode }) => (
  <div role="status" aria-busy="true" aria-label="Cargando" data-testid={testId} className={className}>
    <div aria-hidden="true">{children}</div>
  </div>
)
const Bar = ({ className, sk }: { className: string; sk?: string }) => <span data-sk={sk} className={`${BAR} ${className}`} />

/** «← Crear» / «← Mis proyectos» (BackLink: 24 px line) and the page title (Header 1: 28 px on a 36 px line, 12 px under it). */
const Head = ({ subtitle = true }: { subtitle?: boolean }) => (
  <>
    <span className="flex h-6 items-center"><Bar className="h-4 w-28" /></span>
    <span className="mt-3 flex h-9 items-center"><Bar className="h-7 w-64 max-w-full" /></span>
    {subtitle && <span className="mt-1 flex h-5 items-center"><Bar className="h-3.5 w-56 max-w-full opacity-70" /></span>}
  </>
)

/** The Crear / Mis proyectos switch (EstudioTabs: 44 px pills in a 4 px white frame) and TU SALDO (SaldoPill: 36 px). */
export function TabsRowShape() {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <span data-sk="tabs" className="inline-flex h-[52px] w-[292px] rounded-full bg-white p-1 shadow-light"><span className={`h-11 w-[104px] rounded-full ${SHIMMER}`} /></span>
      <SaldoShape />
    </div>
  )
}
/** TU SALDO's place while it is read (same size, so the row never moves). */
export const SaldoShape = () => <span data-sk="saldo" className="inline-flex h-9 w-[178px] rounded-full bg-white shadow-light" />

// ---- Crear (CrearPage) -------------------------------------------------------------------------------------------------------------
export function CrearSkeleton() {
  return (
    <Pulse testId="crear-skeleton" className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <TabsRowShape />
      <span className="mt-8 flex h-9 justify-center sm:h-[42px]"><Bar className="h-7 w-72 max-w-full sm:h-8" /></span>
      <div data-sk="ask" className="mx-auto mt-6 h-[148px] max-w-[660px] rounded-[24px] bg-white p-4 shadow-light sm:h-[144px] sm:p-5">
        <Bar className="h-5 w-60 max-w-full opacity-70" />
        <div className="mt-[52px] flex items-center justify-between gap-2"><span className={`h-11 w-44 rounded-full ${SHIMMER}`} /><span className={`h-10 w-28 rounded-full ${SHIMMER}`} /></div>
      </div>
      <div className="mt-5 flex justify-center"><span className="h-11 w-48 rounded-full bg-white shadow-light" /></div>
    </Pulse>
  )
}

// ---- Tus proyectos recientes (RecentProjects, on Crear) ----------------------------------------------------------------------------
/** STU-RETRY: the section's place while her projects and their property names are read: the 22 px title and «Ver todos», then three
 * cards (90×112 photo, name, kind, state, where it came from) in RecentProjects' own grid. */
export function RecentSkeleton() {
  return (
    <Pulse testId="recent-skeleton" className="mt-10">
      <div className="flex items-baseline justify-between gap-3">
        <span className="flex h-7 items-center"><Bar className="h-5 w-56 max-w-full" /></span>
        <span className="flex h-6 items-center"><Bar className="h-4 w-20" /></span>
      </div>
      <ul className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <li key={i} data-sk="recent-card" className="flex gap-4 rounded-[20px] bg-white p-3 shadow-light">
            <span className={`block h-[112px] w-[90px] shrink-0 rounded-2xl ${SHIMMER}`} />
            <span className="flex min-w-0 flex-1 flex-col justify-center gap-1">
              <span className="flex h-6 items-center"><Bar className="h-4 w-[75%]" /></span>
              <span className="flex h-5 items-center"><Bar className="h-3.5 w-16 opacity-70" /></span>
              <span className="flex h-5 items-center"><Bar className="h-3.5 w-32" /></span>
              <span className={`mt-0.5 block h-[22px] w-20 rounded-full ${SHIMMER}`} />
            </span>
          </li>
        ))}
      </ul>
    </Pulse>
  )
}

// ---- Revisamos tus fotos (FotosPage, «all good», the common result) ------------------------------------------------------------------
/** `checking`: the photo check is running (not drawn: a quiet line in the place of the result's strip, logged in missing-designs.md). */
export function FotosSkeleton({ photos = 7, checking = null }: { photos?: number; checking?: string | null }) {
  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      {checking && <p role="status" data-testid="checking" className="sr-only">{checking}</p>}
      <Pulse testId="fotos-skeleton">
      <Head />
      <section className="mt-5 rounded-[20px] bg-white p-4 shadow-light sm:p-5 lg:max-w-[780px]">
        {checking
          ? <span className="flex min-h-11 items-center gap-2.5 rounded-xl bg-green-soft px-4 py-3 font-sans text-[15px] leading-5 text-ink-secondary"><InlineSpinner size={20} className="shrink-0 text-secondary" />{checking}</span>
          : <span className="block h-11 rounded-xl bg-green-soft" />}
        <ul className="mt-4 flex flex-wrap gap-2.5">
          {Array.from({ length: photos }, (_, i) => <li key={i} data-sk="photo" className={`h-[70px] w-[92px] rounded-xl ${SHIMMER}`} />)}
        </ul>
        <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2">
          <span data-sk="button" className={`h-12 w-full rounded-full ${SHIMMER} sm:w-[184px]`} />
          <Bar className="h-3.5 w-44" />
        </div>
      </section>
      </Pulse>
    </div>
  )
}

// ---- Revisa tu video (OpcionesPage) ----------------------------------------------------------------------------------------------------
export function OpcionesSkeleton() {
  const row = (i: number) => <li key={i} className="flex items-start gap-2.5 border-b border-separator/50 py-2 last:border-b-0"><span className={`mt-0.5 size-6 shrink-0 rounded-[7px] ${SHIMMER}`} /><span className="flex h-7 flex-1 items-center"><Bar className="h-4 w-[70%]" /></span></li>
  return (
    <Pulse testId="opciones-skeleton" className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <Head />
      <div className="mt-4 flex flex-col gap-3" />
      <div className="mt-5 grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
        <section data-sk="options" className="rounded-[20px] bg-white p-4 shadow-light sm:p-5">
          <div className="hidden gap-4 sm:flex"><span className={`h-[180px] w-[101px] shrink-0 rounded-2xl ${SHIMMER}`} /><span className="flex flex-1 flex-col justify-around"><Bar className="h-4 w-full" /><Bar className="h-4 w-full" /><Bar className="h-4 w-full" /></span></div>
          <span className={`mt-4 hidden h-[84px] rounded-2xl ${SHIMMER} sm:block`} />
          <span className="mt-5 flex h-4 items-center"><Bar className="h-3 w-24" /></span>
          <ul className="mt-1">{[0, 1, 2, 3].map(row)}</ul>
          <span className="mt-5 flex h-[22px] items-center"><Bar className="h-4 w-36" /></span>
          <span className={`mt-2 block h-12 rounded-xl ${SHIMMER}`} />
          <span className="mt-1 block h-4" />
          <span className={`mt-4 block h-[124px] rounded-2xl ${SHIMMER} sm:hidden`} />
        </section>
        <aside data-sk="price" className="rounded-[20px] bg-white p-4 shadow-light sm:p-5">
          <span className="flex h-6 items-center"><Bar className="h-4 w-52" /></span>
          <span className={`mt-2 block h-[92px] rounded-xl ${SHIMMER}`} />
          <span className={`mt-3 block h-[52px] rounded-xl ${SHIMMER}`} />
          <span className={`mt-4 block h-[104px] rounded-2xl ${SHIMMER}`} />
          <span className={`mt-4 block h-[116px] rounded-xl ${SHIMMER}`} />
          <span className={`mt-4 block h-12 rounded-full ${SHIMMER}`} />
          <span className="mt-1 block h-11" />
        </aside>
      </div>
    </Pulse>
  )
}

// ---- Creando tu video (ProgresoPage) ---------------------------------------------------------------------------------------------------
export function ProgresoSkeleton() {
  return (
    <Pulse testId="progreso-skeleton" className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <Head subtitle={false} />
      <span className="mt-2 flex h-[26px] items-center gap-2"><span className="h-[22px] w-24 rounded-full bg-yellow-soft" /><Bar className="h-3.5 w-48" /></span>
      <span className="mt-4 block h-[68px] rounded-2xl bg-green-soft md:h-12" />
      <div className="mt-5 grid gap-4 md:grid-cols-[214px_minmax(0,1fr)] md:items-start">
        <span className="hidden aspect-[9/16] w-full rounded-3xl bg-green-soft md:block" />
        <ol className="rounded-[20px] bg-white p-5 shadow-light">
          {[0, 1, 2, 3, 4].map((i) => <li key={i} data-sk="step" className="flex items-center gap-3 py-2"><span className={`size-6 shrink-0 rounded-full ${SHIMMER}`} /><span className="flex h-6 items-center"><Bar className="h-4 w-44" /></span></li>)}
        </ol>
      </div>
    </Pulse>
  )
}

// ---- Mis proyectos (ProyectosPage) -----------------------------------------------------------------------------------------------------
export function ProyectosSkeleton() {
  return (
    <Pulse testId="proyectos-skeleton" className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <TabsRowShape />
      <div className="-mx-4 mt-4 flex gap-2 overflow-hidden px-4 py-1.5 sm:mx-0 sm:flex-wrap sm:px-0">
        {[64, 76, 92, 92, 104, 104].map((w, i) => <span key={i} data-sk="chip" style={{ width: w }} className="h-11 shrink-0 rounded-full bg-white shadow-light sm:h-9" />)}
      </div>
      <span data-sk="search" className="mt-3 block h-12 rounded-full border border-separator bg-white" />
      <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {[0, 1, 2].map((i) => (
          <li key={i} data-sk="card" className="rounded-[20px] bg-white p-3 shadow-light">
            <span className="block aspect-[16/9] rounded-[14px] bg-green-soft" />
            <span className="mt-3 block px-1">
              <span className="flex h-7 items-center"><Bar className="h-5 w-[70%]" /></span>
              <span className="flex h-5 items-center"><Bar className="h-3.5 w-16 opacity-70" /></span>
              <span className="mt-1.5 flex h-5 items-center"><Bar className="h-3.5 w-32" /></span>
              <span className={`mt-2 block h-[22px] w-20 rounded-full ${SHIMMER}`} />
            </span>
          </li>
        ))}
      </ul>
    </Pulse>
  )
}

// ---- A project (VideoPage, the finished video: the common state once a first video is made) -------------------------------------------
export function VideoSkeleton() {
  return (
    <Pulse testId="video-skeleton" className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <div className="grid grid-cols-[2fr_3fr] items-start gap-x-4 gap-y-5 lg:grid-cols-[300px_minmax(0,1fr)_380px] lg:grid-rows-[auto_auto_1fr] lg:gap-x-8">
        <div className="col-span-2 col-start-1 row-start-1 lg:col-span-2">
          <span className="flex h-6 items-center"><Bar className="h-4 w-28" /></span>
          <span className="mt-3 flex h-10 items-center sm:h-12"><Bar className="h-8 w-72 max-w-full sm:h-9" /></span>
          <span className="mt-2 flex h-6 items-center gap-3"><span className="h-6 w-16 rounded-full bg-green-soft" /><Bar className="h-4 w-48" /></span>
        </div>
        {/* Phone: the state is not known yet (delivered, failed, being made), so a neutral card; the computer keeps the video page's columns. */}
        <span data-sk="video" className={`col-span-2 row-start-2 block h-[360px] rounded-[20px] lg:col-span-1 lg:col-start-1 lg:row-span-2 lg:h-auto lg:aspect-[9/16] lg:w-full lg:rounded-3xl ${SHIMMER}`} />
        <div className="hidden lg:col-start-3 lg:row-start-1 lg:mt-9 lg:flex lg:flex-row lg:justify-end lg:gap-3">
          <span className={`h-12 w-40 rounded-full ${SHIMMER}`} /><span className="h-12 w-36 rounded-full bg-white shadow-light" />
        </div>
        <span className="hidden h-40 rounded-[20px] bg-white shadow-light lg:col-start-3 lg:row-start-2 lg:block" />
      </div>
    </Pulse>
  )
}

/** The skeleton of an Estudio address, or null (not an Estudio page with its own shape). */
export function estudioSkeletonFor(pathname: string): ReactElement | null {
  const p = pathname.replace(/\/+$/, '')
  if (p === '/app/estudio') return <CrearSkeleton />
  if (/^\/app\/estudio\/video\/[^/]+$/.test(p)) return <FotosSkeleton />
  if (/^\/app\/estudio\/video\/[^/]+\/opciones$/.test(p)) return <OpcionesSkeleton />
  if (/^\/app\/estudio\/creando\/[^/]+\/[^/]+$/.test(p)) return <ProgresoSkeleton />
  if (p === '/app/estudio/proyectos') return <ProyectosSkeleton />
  if (/^\/app\/estudio\/proyectos\/[^/]+$/.test(p)) return <VideoSkeleton />
  return null
}
