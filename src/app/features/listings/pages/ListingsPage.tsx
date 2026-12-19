/**
 * Mis Propiedades — where the agent/owner actually works.
 *
 * IA (2026-04-22): this page holds only properties the user is RESPONSIBLE
 * for today.
 *
 *   - Propias:     listings I posted as the owner.
 *   - Asignadas:   listings where the owner picked me AND I accepted. I am
 *                  the working agent here.
 *
 * Pre-commitment pipeline states — claims waiting for a decision, pending
 * invitations — live on Oportunidades (`/app/leads`). They belong to the
 * funnel, not the work surface. A card moves here the moment the agent
 * clicks "Aceptar" on an invitation.
 *
 * Legacy `?tab=reclamadas` links (older dashboards or bookmarks) redirect
 * to the Oportunidades → En espera tab.
 */
import { Suspense, lazy, useEffect, useMemo } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { Plus } from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'
import { useAuthStore } from '@/stores/authStore'
import { useUserListingsWithProperties } from '@/hooks/useListings'
import { useListingsApariciones } from '@/hooks/useListingApariciones'
import { useAgentAssignments } from '@/hooks/useRealtorLeads'
import { Button, Spinner, StaggerList, staggerItemVariants } from '@/app/components/ui'
import { useSetPageMeta } from '@/app/components/shell/pageMetaContext'
import ListingCard from '@/app/features/dashboard/components/ListingCard'
import type { Listing } from '@/types/listing'
import ListingCardSkeleton from '@/app/features/dashboard/components/ListingCardSkeleton'
import EmptyState from '@/app/features/dashboard/components/EmptyState'
import AgentAssignmentCard from '@/app/features/dashboard/components/AgentAssignmentCard'
import ActivityLink from '@/app/features/activity/components/ActivityLink'
import PapeleraLink from '@/app/features/papelera/components/PapeleraLink'
import { ToastProvider, useToast, useToastLift } from '@/app/components/ui/Toast'
import { useIsDesktop } from '@/hooks/useMediaQuery'
import { isValidTab, filterAsignadasAccepted, type Tab } from './listingsHelpers'
import OwnerAsesorArea from '@/app/features/asesores/components/OwnerAsesorArea'
import OwnerAskPrompt from '@/app/features/asesores/components/OwnerAskPrompt'
import { useCapabilitySwitch } from '@/lib/capabilitySwitches'
import { listingsNeedingOffers } from '@/app/features/asesores/hooks/useOwnerAsesorClaims'
import { ASESOR_COPY, noticeLine } from '@/app/features/asesores/lib/asesorChoice'
import { useMisPropiedadesTable } from '@/app/features/listings/myListings/useMisPropiedadesTable'
import OwnerTableSkeleton from '@/app/features/listings/myListings/OwnerTableSkeleton'

// PUB-14: loaded only where its switch is on (never on production today).
const PropiasTable = lazy(() => import('@/app/features/listings/myListings/PropiasTablePane'))

export type { Tab }

const TAB_SUBTITLES: Record<Tab, string> = {
  propias:   'Propiedades que publicaste. Gestiónalas, destácalas y compártelas.',
  asignadas: 'Propiedades donde aceptaste ser el asesor. Trabaja con el dueño para cerrar la venta o alquiler.',
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------
// Above the phone's bottom tabs (56 px + the home line), as on Actividad.
const TOAST_LIFT_PX = 64

/**
 * The page's toast (F-06: "Se quitó · Deshacer" outlives the card it came
 * from, so it lives here, not in the card).
 */
export default function ListingsPage() {
  return (
    <ToastProvider>
      <ListingsPageInner />
    </ToastProvider>
  )
}

/** Lifts the toast above the phone's bottom tabs (Quitar, and PUB-16's asesor notices). */
function ToastLiftForTabs() {
  useToastLift(useIsDesktop() ? 0 : TOAST_LIFT_PX)
  return null
}

function ListingsPageInner() {
  const { user } = useAuthStore()
  const isVerifiedRealtor = !!user?.isVerifiedRealtor
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()

  // Legacy `?tab=reclamadas` → Oportunidades → En espera. Run once on mount.
  useEffect(() => {
    if (searchParams.get('tab') === 'reclamadas') {
      navigate('/app/leads?tab=en-espera', { replace: true })
    }
  }, [searchParams, navigate])

  // PUB-16: back from "Asesores interesados" — say what happened, once.
  const location = useLocation()
  const toast = useToast()
  useEffect(() => {
    const line = noticeLine(location.state)
    if (!line) return
    toast.show({ kind: 'done', message: line })
    navigate(`${location.pathname}${location.search}`, { replace: true, state: null })
  }, [location.state, location.pathname, location.search, navigate, toast])
  // NEG-15c: her asesor joined an inmobiliaria — the question (E10 / L87),
  // and the email's buttons land here with ?tuAsesor=<listingId>.
  const webOwnerAsk = useCapabilitySwitch('webOwnerAsk')
  const ownerAskApp = useCapabilitySwitch('ownerAskApp')
  const gatewayOn = useCapabilitySwitch('commandGateway')
  const ownerAskOn = webOwnerAsk && ownerAskApp && gatewayOn
  const ownerAskLapse = useCapabilitySwitch('ownerAskLapse')
  const tuAsesor = searchParams.get('tuAsesor')
  const clearTuAsesor = () => {
    if (!searchParams.has('tuAsesor')) return
    const next = new URLSearchParams(searchParams)
    next.delete('tuAsesor')
    setSearchParams(next, { replace: true })
  }

  const showStopNotice = (outcome: 'stopped' | 'cancelled') => {
    toast.show({ kind: 'done', message: outcome === 'stopped' ? ASESOR_COPY.stopped : ASESOR_COPY.invitationCancelled })
  }

  useSetPageMeta({
    title: 'Mis propiedades',
    subtitle: isVerifiedRealtor
      ? 'Gestiona tus propias propiedades y las que administras como asesor.'
      : 'Gestiona tus propiedades publicadas.',
  })

  const { data: items, isLoading, error, refetch } = useUserListingsWithProperties(user?.id)
  const agentAssignments = useAgentAssignments(isVerifiedRealtor ? user?.id : undefined)

  const tab: Tab = (() => {
    if (!isVerifiedRealtor) return 'propias'
    const fromUrl = searchParams.get('tab')
    return isValidTab(fromUrl) ? fromUrl : 'propias'
  })()
  const setTab = (next: Tab) => {
    const nextParams = new URLSearchParams(searchParams)
    if (next === 'propias') nextParams.delete('tab')
    else nextParams.set('tab', next)
    setSearchParams(nextParams, { replace: true })
  }

  // Asignadas shows only ACCEPTED assignments. Pending invitations moved to
  // Oportunidades → Invitaciones so they don't get lost among active work.
  const asignadas = useMemo(
    () => filterAsignadasAccepted(agentAssignments.data ?? []),
    [agentAssignments.data],
  )

  const propiasCount = items?.length ?? 0
  const asignadasCount = asignadas.length

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <ToastLiftForTabs />
      <OwnerAskPrompt
        uid={user?.id ?? null}
        on={ownerAskOn}
        lapse={ownerAskLapse}
        openListingId={tuAsesor}
        onKept={(line) => { clearTuAsesor(); toast.show({ kind: 'done', message: line }); void refetch() }}
        onChooseOther={(id) => navigate(`/app/listings/${encodeURIComponent(id)}/agents`)}
        onAnswered={() => { clearTuAsesor(); void refetch() }}
        onClosed={clearTuAsesor}
      />
      {/* Tab bar + page action */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        {isVerifiedRealtor ? (
          <TabBar
            tab={tab}
            onChange={setTab}
            counts={{ propias: propiasCount, asignadas: asignadasCount }}
          />
        ) : <div />}
        <div className="flex flex-wrap-reverse items-center justify-end gap-2 self-end sm:ml-auto sm:self-auto">
          {/* F-03b: phones have no tab for Actividad; this is the way there. On a
              phone the links wrap under PUBLICAR (wrap-reverse), which stays on top. */}
          <ActivityLink />
          {propiasCount > 0 && (
            <Link to="/app/analitica">
              <Button variant="text" className="h-12 whitespace-nowrap px-3">Ver analítica</Button>
            </Link>
          )}
          <Link to="/app/listings/new">
            <Button>
              <Plus className="h-5 w-5" />
              Publicar
            </Button>
          </Link>
        </div>
      </div>

      {/* Educational subtitle — 1 line, changes with active tab */}
      {isVerifiedRealtor && (
        <p className="mt-3 text-sm text-text-secondary">
          {TAB_SUBTITLES[tab]}
        </p>
      )}

      {/* Panes */}
      {(!isVerifiedRealtor || tab === 'propias') && (
        <>
          <PropiasPane items={items} isLoading={isLoading} error={!!error} refetch={refetch} ownerId={user?.id} onStopNotice={showStopNotice} />
          {/* F-06: Papelera at the end of Mis propiedades (papelera switch). */}
          {!isLoading && <PapeleraLink className="mt-8 sm:max-w-xl" />}
        </>
      )}

      {isVerifiedRealtor && tab === 'asignadas' && (
        <AsignadasPane
          isLoading={agentAssignments.isLoading}
          data={asignadas}
        />
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Tab bar
// ---------------------------------------------------------------------------
function TabBar({
  tab, onChange, counts,
}: {
  tab: Tab
  onChange: (t: Tab) => void
  counts: { propias: number; asignadas: number }
}) {
  return (
    <div
      role="tablist"
      aria-label="Filtrar propiedades"
      className="flex items-center gap-1 border-b border-border overflow-x-auto"
    >
      <TabButton active={tab === 'propias'} onClick={() => onChange('propias')}>
        Propias <CountChip n={counts.propias} active={tab === 'propias'} />
      </TabButton>
      <TabButton active={tab === 'asignadas'} onClick={() => onChange('asignadas')}>
        Asignadas <CountChip n={counts.asignadas} active={tab === 'asignadas'} />
      </TabButton>
    </div>
  )
}

function TabButton({
  active, onClick, children,
}: {
  active: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      role="tab"
      aria-selected={active}
      type="button"
      onClick={onClick}
      className={[
        'relative shrink-0 px-4 py-3 font-sans text-sm font-bold uppercase tracking-[1px]',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary/40 rounded-sm',
        active ? 'text-secondary' : 'text-text-secondary hover:text-text-primary',
      ].join(' ')}
    >
      <span className="inline-flex items-center gap-2">{children}</span>
      {active && (
        <span className="absolute left-2 right-2 -bottom-px h-0.5 bg-secondary rounded-full" />
      )}
    </button>
  )
}

function CountChip({ n, active }: { n: number; active: boolean }) {
  return (
    <span
      className={[
        'inline-flex h-5 min-w-[20px] items-center justify-center rounded-full px-1.5',
        'text-[11px] font-bold tracking-normal',
        active ? 'bg-secondary/10 text-secondary' : 'bg-background-secondary text-text-tertiary',
      ].join(' ')}
    >
      {n}
    </span>
  )
}

// ---------------------------------------------------------------------------
// Panes
// ---------------------------------------------------------------------------
function PropiasPane({
  items, isLoading, error, refetch, ownerId, onStopNotice,
}: {
  items: ReturnType<typeof useUserListingsWithProperties>['data']
  isLoading: boolean
  error: boolean
  refetch: () => unknown
  ownerId?: string
  onStopNotice: (outcome: 'stopped' | 'cancelled') => void
}) {
  // PUB-14: the table, behind its server switch; off (production) the cards.
  const table = useMisPropiedadesTable()
  if (table === true || (table === 'loading' && isLoading)) {
    return (
      <Suspense fallback={<OwnerTableSkeleton />}>
        <PropiasTable items={items} isLoading={isLoading || table === 'loading'} error={error} refetch={refetch} ownerId={ownerId} onStopNotice={onStopNotice} />
      </Suspense>
    )
  }
  if (table === 'loading') return <OwnerTableSkeleton />
  return <PropiasCards items={items} isLoading={isLoading} error={error} refetch={refetch} ownerId={ownerId} onStopNotice={onStopNotice} />
}

export type PaneProps = {
  items: ReturnType<typeof useUserListingsWithProperties>['data']
  isLoading: boolean
  error: boolean
  refetch: () => unknown
  ownerId?: string
  onStopNotice: (outcome: 'stopped' | 'cancelled') => void
}

function PropiasCards({ items, isLoading, error, refetch, ownerId, onStopNotice }: PaneProps) {
  // ADR-051: each card shows its Apariciones beside its Vistas.
  const apariciones = useListingsApariciones((items ?? []).map(({ listing }) => listing.id), items?.[0]?.listing.ownerId)
  return (
    <AnimatePresence mode="wait">
      {isLoading ? (
        <motion.div
          key="skeleton"
          className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
        >
          {Array.from({ length: 3 }).map((_, i) => (
            <ListingCardSkeleton key={i} />
          ))}
        </motion.div>
      ) : error ? (
        <motion.div
          key="error"
          className="mt-8 text-center"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.3 }}
        >
          <p className="text-error-strong">No pudimos cargar tus publicaciones. Revisa tu internet y vuelve a intentarlo.</p>
          <button
            onClick={() => void refetch()}
            className="mt-3 min-h-11 rounded-full border-[1.5px] border-secondary px-6 font-sans text-sm font-bold uppercase tracking-[1px] text-secondary hover:text-secondary-hover"
          >
            Reintentar
          </button>
        </motion.div>
      ) : !items || items.length === 0 ? (
        <motion.div
          key="empty"
          className="mt-8"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.3 }}
        >
          <EmptyState />
        </motion.div>
      ) : (
        <div key="content">
          {(() => {
            const grid = (asesorNameOf?: (l: Listing) => string | undefined) => (
              <StaggerList className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {items.map(({ listing, property }) => (
                  <motion.div key={listing.id} variants={staggerItemVariants} className="h-full">
                    <ListingCard
                      listing={listing}
                      property={property}
                      apariciones={apariciones.byId[listing.id]}
                      chosenAsesorName={asesorNameOf?.(listing)}
                    />
                  </motion.div>
                ))}
              </StaggerList>
            )
            // PUB-16: the asesor banners and "Con Miguel Castro" read the
            // owner's offers — only when a listing needs them.
            return listingsNeedingOffers(items.map((i) => i.listing)).length > 0
              ? <OwnerAsesorArea ownerId={ownerId} items={items} onNotice={onStopNotice}>{grid}</OwnerAsesorArea>
              : grid()
          })()}
        </div>
      )}
    </AnimatePresence>
  )
}

type AssignmentsData = NonNullable<ReturnType<typeof useAgentAssignments>['data']>

function AsignadasPane({
  isLoading, data,
}: {
  isLoading: boolean
  data: AssignmentsData
}) {
  if (isLoading) {
    return (
      <div className="mt-12 flex justify-center py-4">
        <Spinner size="md" />
      </div>
    )
  }

  if (!data || data.length === 0) {
    return (
      <div className="mt-8 rounded-lg border border-dashed border-border bg-background-secondary/40 p-8 text-center">
        <p className="font-serif text-[22px] text-text-primary">Aún no gestionas propiedades como asesor</p>
        <p className="mx-auto mt-2 max-w-xl text-sm text-text-secondary">
          Las propiedades aparecen aquí cuando aceptas una invitación del dueño.
          Para recibir invitaciones, primero reclama una oportunidad en{' '}
          <Link to="/app/leads" className="font-medium text-secondary underline-offset-2 hover:underline">
            Oportunidades
          </Link>
          . Si el dueño te elige, verás la invitación en{' '}
          <Link to="/app/leads?tab=invitaciones" className="font-medium text-secondary underline-offset-2 hover:underline">
            Invitaciones
          </Link>
          {' '}y al aceptarla la propiedad se moverá aquí.
        </p>
        <Link
          to="/app/leads"
          className="mt-5 inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-4 font-sans text-sm font-bold uppercase tracking-[1px] text-white hover:bg-primary-hover"
        >
          Ver oportunidades
        </Link>
      </div>
    )
  }

  // AsignadasPane only renders ACCEPTED assignments — no accept/decline
  // actions here (those live on Oportunidades → Invitaciones).
  return (
    <StaggerList className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
      {data.map(({ listing, property }) => (
        <motion.div key={listing.id} variants={staggerItemVariants} className="h-full">
          <AgentAssignmentCard listing={listing} property={property} />
        </motion.div>
      ))}
    </StaggerList>
  )
}
