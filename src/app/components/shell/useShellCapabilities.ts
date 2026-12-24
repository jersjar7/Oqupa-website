// What the /app side menu and phone tabs show for the signed-in person: her
// capabilities, view-as applied, and the server switches each tab follows.
// Moved out of DashboardShell (batch 4) so the phone list of her business pages
// (L78 m-w-negocio, /app/negocio) shows exactly the side menu's. Not a
// permission: every page and the server check again.
import { useAuthStore } from '@/stores/authStore'
import { useCapabilitySwitch } from '@/lib/capabilitySwitches'
import { ACTIVITY_SWITCH } from '@/app/features/activity/activitySwitch'
import { LEADS_SWITCH } from '@/app/features/contactos/leadsSwitch'
import { ASISTENTE_SWITCH } from '@/app/features/asistenteReportes/reportesWords'
import { useAccountContext } from '@/app/features/account/accountContext'
import { useNegocioPages } from '@/app/features/negocio/negocioSwitches'
import { showsPlan } from './showsPlan'
import { useNegocioPlan } from '@/app/features/negocio/useNegocioPlan'
import { useTuPaginaAccess } from '@/app/features/tuPagina/hooks/useTuPaginaAccess'
import { useMembershipJoinOn } from '@/app/features/inmobiliaria/inmobiliariaSwitches'
import { LIBRO_SWITCH } from '@/app/features/reclamos/libroSwitch'
import { OPS_SWITCH } from '@/app/features/equipoOqupa/opsSwitch'
import { useIndepNegocio } from '@/app/features/negocioFree/negocioFreeSwitch'
import { useInmobiliariaCreateOn } from '@/app/features/inmobiliaria/inmobiliariaSwitches'
import { useGratisInm } from '@/app/features/negocioFree/useGratisInm'
import { useAsesorProfileAccess } from '@/app/features/asesorProfile/asesorProfileSwitch'
import { useAsistenteAdminNav } from '@/app/features/plan/asistente/useAsistenteAdminNav'
import { capabilitiesFor, effectiveCapabilities, type Capabilities } from './capabilities'
import { useViewAs } from './viewAsContext'

export function useShellCapabilities(): Capabilities {
  const { user } = useAuthStore()
  const rawCaps = capabilitiesFor(user)
  const { viewAs } = useViewAs()
  // F-03b: the Actividad tab follows its website switch (off on production).
  const activityOn = useCapabilitySwitch(ACTIVITY_SWITCH)
  // LEAD-07: Visitas follows the `leads` server switch.
  const visitasOn = useCapabilitySwitch(LEADS_SWITCH)
  // ASI-04: Asistente (Reportes) follows the `asistente` server switch, for asesores.
  const asistenteOn = useCapabilitySwitch(ASISTENTE_SWITCH)
  // NEG-13 (ADR-086): who her Negocio is comes from membership; no switcher.
  const { ctx: account } = useAccountContext()
  // NEG-20: her business pages (Resumen, Propiedades), when their switches are on.
  const negocio = useNegocioPages()
  const adminGroups = negocio.status === 'on' && negocio.groups && negocio.role === 'admin'
  // H4 (batch 4): an admin's plan, read only while groups are on (the locks are theirs).
  const plan = useNegocioPlan(adminGroups && viewAs === 'self' ? negocio.inmId : null)
  // PLN-01: Plan for an admin whose inmobiliaria has Negocio, while negocioBilling is on (the plan is the one H4's locks read).
  const billingOn = useCapabilitySwitch('negocioBilling')
  const adminInmId = account?.kind === 'member' && account.role === 'admin' ? account.inmId : null
  const billingPlan = useNegocioPlan(billingOn && viewAs === 'self' ? adminInmId : null)
  // NEG-17: Equipo for an admin, while joining is on.
  const joinOn = useMembershipJoinOn()
  // PUB-05: Reclamos (the Libro's bandeja) for the Reclamos area, while the Libro is on.
  const libroOn = useCapabilitySwitch(LIBRO_SWITCH)
  // PUB-28: Equipo Oqupa (Hoy) for anyone with a team area, while the queues are on.
  const opsOn = useCapabilitySwitch(OPS_SWITCH)
  // NEG-22: Tu página y QR for an admin, while her page's switches are on.
  const tuPagina = useTuPaginaAccess()
  // PRO-14: an independent asesor's Negocio (switch webNegocioFree); «Unirme» needs the RUC search and joining on.
  const indep = useIndepNegocio()
  const createOn = useInmobiliariaCreateOn()
  // PRO-16: Tu perfil y QR for an independent asesor, while webAsesorProfile is on.
  const tuPerfil = useAsesorProfileAccess()
  // PRO-15: a Gratis inmobiliaria's administradora (switch webNegocioFree).
  const gratis = useGratisInm()
  // STU-WEB-REQ: Estudio IA (the automatic video) follows its two server switches.
  const estudioIaOn = useCapabilitySwitch('estudioIA')
  const estudioVideoOn = useCapabilitySwitch('estudioAutoVideo')
  const base = effectiveCapabilities(rawCaps, viewAs)
  // ASI-18 (J42): an admin who is not an asesor — Asistente, locked until her team has it.
  const asistenteAdmin = useAsistenteAdminNav(viewAs === 'self' && !base.isRealtor && billingPlan === 'negocio' ? adminInmId : null, asistenteOn)
  return {
    ...base, asistenteAdmin, showActivity: activityOn, showVisitas: visitasOn, showAsistente: asistenteOn && base.isRealtor,
    // View-as previews another kind of person: then she is not a member either.
    isMember: account?.kind === 'member' && viewAs === 'self',
    negocioPages: negocio.status === 'on' && viewAs === 'self'
      ? { resumen: negocio.resumen, groups: adminGroups, ...(adminGroups && plan === 'paused' ? { lapsed: true } : {}) }
      : null,
    showEquipo: joinOn && viewAs === 'self' && account?.kind === 'member' && account.role === 'admin',
    showReclamos: libroOn && base.hasReclamosArea === true,
    showEquipoOqupa: opsOn && base.hasTeamArea === true,
    showTuPagina: tuPagina.status === 'on' && viewAs === 'self',
    showPlan: showsPlan(billingOn, viewAs === 'self', billingPlan, gratis.status === 'on'),
    showEstudio: estudioIaOn && estudioVideoOn && viewAs === 'self' && (account?.kind === 'member' || base.isRealtor),
    gratisNegocio: gratis.status === 'on',
    showTuPerfil: tuPerfil === 'on' && base.isRealtor,
    indepNegocio: indep === 'on' && base.isRealtor ? { join: joinOn && createOn } : null,
  }
}
