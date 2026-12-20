import { useCallback, useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { ChevronDown, ChevronUp, Mail, Phone, Building2, MapPin, Clock, Quote, BadgeCheck } from 'lucide-react'
import { toast } from 'sonner'
import { useAuthStore } from '@/stores/authStore'
import { firestoreService } from '@/services/firestoreService'
import type { RealtorApplication } from '@/types/realtorApplication'
import type { RealtorApplicationStatus } from '@/types/enums'
import { Card, Badge, Button, Spinner, Modal } from '@/app/components/ui'
import StaggerList, { staggerItemVariants } from '@/app/components/ui/StaggerList'
import DialogActions from '@/app/components/ui/DialogActions'
import { canAccess } from '@/app/features/access/people'
import { useCapabilitySwitchState } from '@/lib/capabilitySwitches'
import { OPS_SWITCH } from '@/app/features/equipoOqupa/opsSwitch'
import { useSoyAsesorState } from '@/app/features/realtor/soyAsesor'
import MvcsCheck from '@/app/features/equipoOqupa/mvcs/MvcsCheck'
import { mvcsCaseIdFor } from '@/app/features/equipoOqupa/mvcs/mvcsWords'
import { useNationalDistricts } from '@/lib/map/nationalDistricts'
import { isPeruDistrictCode } from '@/lib/map/peruDistrictCodes'

type FilterStatus = RealtorApplicationStatus | 'all'

const FILTER_OPTIONS: { value: FilterStatus; label: string }[] = [
  { value: 'all', label: 'Todas' },
  { value: 'pending', label: 'Pendientes' },
  { value: 'approved', label: 'Aprobadas' },
  { value: 'rejected', label: 'Rechazadas' },
]

const STATUS_BADGE: Record<RealtorApplicationStatus, { label: string; variant: 'warning' | 'success' | 'error' }> = {
  pending: { label: 'Pendiente', variant: 'warning' },
  approved: { label: 'Aprobada', variant: 'success' },
  rejected: { label: 'Rechazada', variant: 'error' },
}

function formatRelativeDate(date: Date): string {
  const now = new Date()
  const diffMs = now.getTime() - date.getTime()
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24))

  if (diffDays < 0) return 'Hoy' // Future date (clock skew or serverTimestamp pending)
  if (diffDays === 0) return 'Hoy'
  if (diffDays === 1) return 'Ayer'
  if (diffDays < 7) return `Hace ${diffDays} días`
  if (diffDays < 30) {
    const weeks = Math.floor(diffDays / 7)
    return `Hace ${weeks} ${weeks === 1 ? 'semana' : 'semanas'}`
  }
  return date.toLocaleDateString('es-PE', { day: 'numeric', month: 'short', year: 'numeric' })
}

// DISC-23: the range the asesor chose on "Soy asesor".
const RANGE_LABELS = { lt1: 'Menos de 1 año', '1to5': '1 a 5 años', gt5: 'Más de 5 años' } as const

function formatExperience(years: number): string {
  if (years === 0) return 'Sin experiencia'
  if (years === 1) return '1 año'
  return `${years} años`
}

export default function AdminApplicationsPage() {
  const user = useAuthStore((s) => s.user)
  // PUB-31: the MVCS check, for the Verificar area, with both switches on.
  // The server checks the area again on every call and logs every look.
  const opsOn = useCapabilitySwitchState(OPS_SWITCH)
  const soyAsesorOn = useSoyAsesorState()
  const checksMvcs = canAccess(user?.email, 'verification') && opsOn === true && soyAsesorOn === true
  // Asked only on REVISAR EL NÚMERO, so expanding an application logs no look.
  const [mvcsOpen, setMvcsOpen] = useState<string | null>(null)

  const [applications, setApplications] = useState<RealtorApplication[]>([])
  const [filter, setFilter] = useState<FilterStatus>('all')
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [expandedId, setExpandedId] = useState<string | null>(null)

  // Confirmation modal state
  const [confirmAction, setConfirmAction] = useState<{
    type: 'approve' | 'reject'
    application: RealtorApplication
  } | null>(null)
  const [isProcessing, setIsProcessing] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)

  const loadApplications = useCallback(async () => {
    setIsLoading(true)
    setError(null)
    try {
      const statusFilter = filter === 'all' ? undefined : filter
      const results = await firestoreService.getAllRealtorApplications(statusFilter)
      setApplications(results)
    } catch (err) {
      console.error('[AdminApplicationsPage] Failed to load applications:', err)
      setError('Error al cargar las solicitudes. Intenta de nuevo.')
    } finally {
      setIsLoading(false)
    }
  }, [filter])

  useEffect(() => {
    loadApplications()
  }, [loadApplications])

  function toggleExpand(id: string) {
    setExpandedId((prev) => (prev === id ? null : id))
  }

  async function handleConfirmAction() {
    if (!confirmAction || !user) return

    setIsProcessing(true)
    setActionError(null)
    try {
      if (confirmAction.type === 'approve') {
        await firestoreService.approveRealtorApplication(
          confirmAction.application.userId,
          user.id
        )
      } else {
        await firestoreService.rejectRealtorApplication(
          confirmAction.application.userId,
          user.id
        )
      }

      // Update local state
      setApplications((prev) =>
        prev.map((app) =>
          app.userId === confirmAction.application.userId
            ? {
                ...app,
                status: confirmAction.type === 'approve' ? 'approved' as const : 'rejected' as const,
                reviewedAt: new Date(),
                reviewedBy: user.id,
              }
            : app
        )
      )

      setConfirmAction(null)
      toast.success(
        confirmAction.type === 'approve'
          ? 'Solicitud aprobada'
          : 'Solicitud rechazada'
      )
    } catch (err) {
      console.error('[AdminApplicationsPage] Action failed:', err)
      const errorMsg = confirmAction.type === 'approve'
        ? 'Error al aprobar la solicitud. Intenta de nuevo.'
        : 'Error al rechazar la solicitud. Intenta de nuevo.'
      setActionError(errorMsg)
      toast.error(errorMsg)
    } finally {
      setIsProcessing(false)
    }
  }

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Title lives in the Topbar via DashboardShell */}

      {/* Filter chips */}
      <div className="mt-4 flex flex-wrap gap-2">
        {FILTER_OPTIONS.map((option) => (
          <button
            key={option.value}
            onClick={() => setFilter(option.value)}
            className={`rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${
              filter === option.value
                ? 'bg-primary text-white'
                : 'bg-black/5 text-text-secondary hover:bg-black/10'
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>

      {/* Content */}
      <div className="mt-6 space-y-3">
        {isLoading ? (
          <div className="flex justify-center py-12">
            <Spinner size="lg" />
          </div>
        ) : error ? (
          <Card>
            <div className="text-center">
              <p className="text-error">{error}</p>
              <Button className="mt-4" onClick={loadApplications}>
                Reintentar
              </Button>
            </div>
          </Card>
        ) : applications.length === 0 ? (
          <Card>
            <p className="text-center text-text-secondary">
              {filter === 'all'
                ? 'No hay solicitudes aún.'
                : `No hay solicitudes con estado "${FILTER_OPTIONS.find((o) => o.value === filter)?.label}".`}
            </p>
          </Card>
        ) : (
          <StaggerList className="space-y-3">
            {applications.map((app) => {
              const isExpanded = expandedId === app.id
              const badge = STATUS_BADGE[app.status]

              return (
                <motion.div key={app.id} variants={staggerItemVariants}>
                  <Card padding="none">
                    {/* Collapsed header */}
                    <button
                      onClick={() => toggleExpand(app.id)}
                      className="flex w-full items-center justify-between px-5 py-4 text-left transition-colors hover:bg-black/[0.02]"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-3">
                        <div className="min-w-0 flex-1">
                          <span className="font-medium text-text-primary">
                            {app.fullName}
                          </span>
                          <span className="ml-2 text-sm text-text-tertiary">
                            {formatRelativeDate(app.submittedAt)}
                          </span>
                        </div>
                        <Badge variant={badge.variant}>{badge.label}</Badge>
                      </div>
                      {isExpanded ? (
                        <ChevronUp className="ml-3 h-5 w-5 flex-shrink-0 text-text-tertiary" />
                      ) : (
                        <ChevronDown className="ml-3 h-5 w-5 flex-shrink-0 text-text-tertiary" />
                      )}
                    </button>

                    {/* Expanded content */}
                    {isExpanded && (
                      <div className="border-t border-border px-5 pb-5 pt-4">
                        {/* Contact info */}
                        <div className="space-y-2">
                          <h3 className="text-sm font-medium uppercase text-text-secondary">
                            Contacto
                          </h3>
                          <div className="flex flex-col gap-1.5 text-sm text-text-primary">
                            <span className="flex items-center gap-2">
                              <Mail className="h-4 w-4 text-text-tertiary" />
                              {app.email}
                            </span>
                            <span className="flex items-center gap-2">
                              <Phone className="h-4 w-4 text-text-tertiary" />
                              {app.phone}
                            </span>
                          </div>
                        </div>

                        {/* Professional info */}
                        <div className="mt-4 space-y-2">
                          <h3 className="text-sm font-medium uppercase text-text-secondary">
                            Información profesional
                          </h3>
                          <div className="flex flex-col gap-1.5 text-sm text-text-primary">
                            {app.businessName && (
                              <span className="flex items-center gap-2">
                                <Building2 className="h-4 w-4 text-text-tertiary" />
                                {app.businessName}
                              </span>
                            )}
                            <span className="flex items-center gap-2">
                              <Clock className="h-4 w-4 text-text-tertiary" />
                              {app.experienceRange ? RANGE_LABELS[app.experienceRange] : formatExperience(app.yearsExperience)}
                            </span>
                            {app.worksWith && (
                              <span className="flex items-center gap-2">
                                <Building2 className="h-4 w-4 flex-shrink-0 text-text-tertiary" />
                                {app.worksWith === 'inmobiliaria'
                                  ? `Con una inmobiliaria${app.inmRuc ? ` · RUC ${app.inmRuc}` : ''}`
                                  : 'Independiente'}
                              </span>
                            )}
                            {app.mvcsNumber && (!checksMvcs || app.status === 'rejected') && (
                              <span className="flex items-center gap-2" data-testid="mvcs-number">
                                <BadgeCheck className="h-4 w-4 flex-shrink-0 text-text-tertiary" />
                                N.º de registro MVCS {app.mvcsNumber} · por confirmar en Verificar
                              </span>
                            )}
                            {app.serviceZones.length > 0 && (
                              <span className="flex items-center gap-2">
                                <MapPin className="h-4 w-4 flex-shrink-0 text-text-tertiary" />
                                <ZonesText zones={app.serviceZones} />
                              </span>
                            )}
                          </div>
                        </div>

                        {/* PUB-31: the number he typed beside what the registry says */}
                        {app.mvcsNumber && checksMvcs && app.status !== 'rejected' && (
                          <div className="mt-5" data-testid="mvcs-check">
                            {mvcsOpen === app.userId ? (
                              <MvcsCheck caseId={mvcsCaseIdFor(app.userId)} variant="inline" />
                            ) : (
                              <div className="flex flex-col gap-3 rounded-[14px] bg-surface-muted px-4 py-3 sm:flex-row sm:items-center">
                                <span className="min-w-0 flex-1 text-sm text-text-primary">
                                  <strong className="font-medium">N.º de registro MVCS {app.mvcsNumber}.</strong> Confírmalo en el registro del Ministerio de Vivienda.
                                </span>
                                <Button variant="outline" size="sm" className="self-start sm:self-auto" onClick={() => setMvcsOpen(app.userId)}>
                                  Revisar el número
                                </Button>
                              </div>
                            )}
                          </div>
                        )}

                        {/* Motivation */}
                        {app.motivation && (
                          <div className="mt-4 space-y-2">
                            <h3 className="text-sm font-medium uppercase text-text-secondary">
                              Motivación
                            </h3>
                            <blockquote className="flex gap-2 rounded-lg bg-black/[0.03] px-4 py-3 text-sm italic text-text-secondary">
                              <Quote className="mt-0.5 h-4 w-4 flex-shrink-0 text-text-tertiary" />
                              {app.motivation}
                            </blockquote>
                          </div>
                        )}

                        {/* Review info (for already reviewed) */}
                        {app.reviewedAt && (
                          <p className="mt-4 text-xs text-text-tertiary">
                            Revisada el {app.reviewedAt.toLocaleDateString('es-PE', { day: 'numeric', month: 'long', year: 'numeric' })}
                          </p>
                        )}

                        {/* Action buttons (only for pending) */}
                        {app.status === 'pending' && (
                          <div className="mt-5 flex gap-3">
                            <Button
                              onClick={() => setConfirmAction({ type: 'approve', application: app })}
                            >
                              Aprobar
                            </Button>
                            <Button
                              variant="danger"
                              onClick={() => setConfirmAction({ type: 'reject', application: app })}
                            >
                              Rechazar
                            </Button>
                          </div>
                        )}
                      </div>
                    )}
                  </Card>
                </motion.div>
              )
            })}
          </StaggerList>
        )}
      </div>

      {/* Confirmation modal */}
      <Modal
        isOpen={!!confirmAction}
        onClose={() => {
          if (!isProcessing) {
            setConfirmAction(null)
            setActionError(null)
          }
        }}
        title={confirmAction?.type === 'approve' ? 'Aprobar solicitud' : 'Rechazar solicitud'}
      >
        <p className="text-text-secondary">
          {confirmAction?.type === 'approve'
            ? `Vas a aprobar la solicitud de ${confirmAction.application.fullName}. Se le otorgará el rol de asesor inmobiliario aprobado.`
            : `Vas a rechazar la solicitud de ${confirmAction?.application.fullName}.`}
        </p>
        {actionError && (
          <p className="mt-3 text-sm text-error">{actionError}</p>
        )}
        <DialogActions>
          <Button
            variant="text"
            onClick={() => {
              setConfirmAction(null)
              setActionError(null)
            }}
            disabled={isProcessing}
          >
            Cancelar
          </Button>
          <Button
            variant={confirmAction?.type === 'approve' ? 'primary' : 'danger'}
            onClick={handleConfirmAction}
            isLoading={isProcessing}
          >
            {confirmAction?.type === 'approve' ? 'Aprobar' : 'Rechazar'}
          </Button>
        </DialogActions>
      </Modal>
    </div>
  )
}

/** PE-06: an application's districts — codes (any departamento) named with
 *  their departamento, the names old apps send as written. */
function ZonesText({ zones }: { zones: readonly string[] }) {
  const n = useNationalDistricts(zones.some(isPeruDistrictCode))
  return <>{zones.map((z) => (n && isPeruDistrictCode(z) ? n.teamLabel(z) : z)).join(', ')}</>
}
